import { sanitizeMessage } from './monitoring.js';

// Aviso por correo de mensajes nuevos del buzón, para enterarse aunque el panel esté cerrado.
//
// - Se manda por la API HTTPS de Resend (Render gratis bloquea SMTP) con `fetch`: sin dependencias nuevas.
// - Sin RESEND_API_KEY y NOTIFY_EMAIL_TO no hace nada (y las pruebas nunca tocan un servicio real: reemplazan `mail.send`).
// - El mensaje YA está guardado cuando se llama aquí: un fallo del correo solo se anota en el registro del servidor y nunca le
//   afecta a quien escribió ni al panel.
// - CONTENIDO: por decisión del cliente (el correo es personal suyo) el aviso lleva el mensaje COMPLETO: tipo, urgencia, fecha,
//   asunto, texto y, si el mensaje no es anónimo, los datos que quien escribió dejó (nombre, teléfono, licenciatura, semestre y
//   grupo). De las imágenes solo dice cuántas hay (se ven en el panel). Nunca lleva el código de seguimiento (ni siquiera se
//   guarda en claro). Los anónimos no traen ningún dato personal que pudiera salir. Las líneas de registro de errores siguen sin
//   incluir contenido ni correos.
// - Ráfagas: el primer mensaje avisa al instante; los que lleguen en los 5 minutos siguientes se juntan en un solo correo de
//   resumen (solo agrupa lo que se te manda; el buzón no limita los envíos de nadie). Es en memoria: un reinicio del servidor
//   durante esos minutos pierde el resumen pendiente, no los mensajes.

const WINDOW_DEFAULT_MS = 5 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TYPE = { queja: ['queja', 'quejas'], propuesta: ['propuesta', 'propuestas'], pregunta: ['pregunta', 'preguntas'], problema: ['problema', 'problemas'] };
const URGENCY = { baja: 'baja', media: 'media', alta: 'alta', urgente: 'urgente' };
const NL = String.fromCharCode(10);
const MAX_FULL_IN_DIGEST = 20; // un resumen enumera hasta 20 mensajes completos; el resto se ve en el panel
const when = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' });

function config() {
  const key = process.env.RESEND_API_KEY?.trim();
  const to = (process.env.NOTIFY_EMAIL_TO || '').split(',').map((e) => e.trim()).filter((e) => EMAIL.test(e));
  if (!key || !to.length) return null;
  const site = (process.env.SITE_URL || (process.env.CORS_ORIGIN || '').split(',')[0] || '').trim().replace(/\/$/, '');
  const windowMs = process.env.NOTIFY_WINDOW_MS !== undefined && Number.isFinite(Number(process.env.NOTIFY_WINDOW_MS)) ? Number(process.env.NOTIFY_WINDOW_MS) : WINDOW_DEFAULT_MS;
  return {
    key,
    to,
    // Sin dominio propio, Resend solo permite este remitente de pruebas y solo entrega a la cuenta de Resend (ver README)
    from: process.env.MAIL_FROM?.trim() || 'Buzón Generación de Impacto <onboarding@resend.dev>',
    link: site ? `${site}/admin/mensajes` : '',
    windowMs,
  };
}

async function sendWithResend({ key, from, to, subject, text }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, text }),
    signal: AbortSignal.timeout(10 * 1000),
  });
  if (!res.ok) {
    const detail = await res.json().then((d) => d?.message).catch(() => '');
    throw new Error(`Resend respondió ${res.status}${detail ? `: ${detail}` : ''}`);
  }
}

// Las pruebas reemplazan `mail.send` por un registro en memoria
export const mail = { send: sendWithResend };

const count = (items, pick) => {
  const totals = new Map();
  for (const item of items) totals.set(pick(item), (totals.get(pick(item)) ?? 0) + 1);
  return totals;
};

// Lo que se guarda del mensaje para el correo (el mensaje completo, salvo el código de seguimiento y las imágenes en sí)
const snapshot = (msg) => ({
  type: msg.type,
  urgency: msg.urgency || 'media',
  anonymous: msg.anonymous !== false,
  name: msg.name,
  phone: msg.phone,
  degree: msg.degree,
  semester: msg.semester,
  group: msg.group,
  images: msg.images?.length ?? 0,
  subject: msg.subject,
  body: msg.body,
  at: msg.createdAt ?? new Date(),
});

// Un mensaje completo, en texto plano
function describe(m) {
  const lines = [
    `Tipo: ${TYPE[m.type]?.[0] ?? 'mensaje'}`,
    `Urgencia: ${URGENCY[m.urgency] ?? 'media'}`,
    `Recibido: ${when.format(new Date(m.at))} (hora de la Ciudad de México)`,
  ];
  if (m.anonymous) {
    lines.push('Enviado de forma anónima (no hay datos de quien lo escribió).');
  } else {
    lines.push(`Nombre: ${m.name || '—'}`, `Teléfono: ${m.phone || '—'}`, `Licenciatura: ${m.degree || '—'}`);
    lines.push(`Semestre: ${m.semester || '—'}`);
    if (m.group) lines.push(`Grupo: ${m.group}`);
  }
  if (m.images) lines.push(`Imágenes adjuntas: ${m.images} (ábrelas en el panel)`);
  return [...lines, '', `Asunto: ${m.subject}`, '', 'Mensaje:', m.body].join(NL);
}

// Arma el asunto y el texto del correo con el mensaje completo (uno solo) o con los de una ráfaga
export function compose(batch, link) {
  const open = link ? `Ábrelo en el panel: ${link}` : 'Ábrelo en el panel de administración (Mensajes).';
  if (batch.length === 1) {
    const [m] = batch;
    return {
      subject: `Nuevo mensaje en el buzón · ${TYPE[m.type]?.[0] ?? 'mensaje'} · urgencia ${URGENCY[m.urgency] ?? 'media'}`,
      text: ['Llegó un mensaje nuevo al buzón de Generación de Impacto.', '', describe(m), '', open, ''].join(NL),
    };
  }
  const byType = [...count(batch, (m) => m.type)].map(([t, n]) => `${n} ${TYPE[t]?.[n === 1 ? 0 : 1] ?? 'mensajes'}`).join(', ');
  const byUrgency = [...count(batch, (m) => m.urgency)].map(([u, n]) => `${n} ${URGENCY[u] ?? 'media'}`).join(', ');
  const shown = batch.slice(0, MAX_FULL_IN_DIGEST);
  const rest = batch.length - shown.length;
  const blocks = shown.flatMap((m, i) => [`──── Mensaje ${i + 1} de ${batch.length} ────`, describe(m), '']);
  return {
    subject: `${batch.length} mensajes nuevos en el buzón`,
    text: [
      `Llegaron ${batch.length} mensajes nuevos al buzón de Generación de Impacto.`, '',
      `Por tipo: ${byType}`, `Por urgencia: ${byUrgency}`, '',
      ...blocks,
      ...(rest > 0 ? [`Y ${rest} más: míralos en el panel.`, ''] : []),
      open, '',
    ].join(NL),
  };
}

let pending = [];
let timer = null;
let lastSentAt = 0;

async function deliver(batch, cfg) {
  try {
    await mail.send({ ...cfg, ...compose(batch, cfg.link) });
  } catch (err) {
    // Solo el tipo de fallo (sin correos ni valores): quien escribió no se entera y el mensaje ya está guardado
    console.error(JSON.stringify({ level: 'warn', time: new Date().toISOString(), event: 'aviso-correo', message: sanitizeMessage(err?.message) }));
  }
}

function flush(cfg) {
  const batch = pending;
  pending = [];
  timer = null;
  lastSentAt = Date.now();
  if (batch.length) deliver(batch, cfg); // sin await: nunca retrasa ninguna petición
}

// Se llama con el mensaje ya guardado. Nunca lanza ni espera al correo.
export function notifyNewMessage(msg) {
  try {
    const cfg = config();
    if (!cfg) return;
    pending.push(snapshot(msg));
    if (timer) return; // ya hay un resumen programado: este se suma
    const wait = Math.max(0, lastSentAt + cfg.windowMs - Date.now());
    if (wait === 0) {
      flush(cfg);
    } else {
      timer = setTimeout(() => flush(cfg), wait);
      timer.unref();
    }
  } catch (err) {
    console.error(JSON.stringify({ level: 'warn', time: new Date().toISOString(), event: 'aviso-correo', message: sanitizeMessage(err?.message) }));
  }
}

// Solo para pruebas: deja el estado como recién arrancado
export function resetNotifications() {
  clearTimeout(timer);
  pending = [];
  timer = null;
  lastSentAt = 0;
}
