// Piezas puras del prerenderizado (ver prerender.mjs). Van aparte para probarlas sin compilar ni tocar la red.
//
// Por qué existe: el sitio es una app de una sola página. Sin esto, cada dirección responde con un HTML que solo trae
// `<div id="root"></div>` y todo el contenido llega después por JavaScript desde la API de Render. Google sí ejecuta
// JavaScript, pero si la API está dormida (plan gratuito: tarda casi un minuto en despertar) solo ve «Cargando…» y marca
// la página como «Soft 404» (página vacía). Con esto, cada página pública ya trae en su HTML su título, su descripción
// y su contenido principal; al cargar, React reemplaza ese HTML por la app normal con los datos al día.
import { PAGES, SITE, DEFAULT_DESCRIPTION, escapeHtml, plainText } from '../api/_seo.js';

const esc = escapeHtml;

// Texto fijo de cada página pública (lo mismo que dicen las páginas de la app)
const INTRO = {
  '': ['Generación de Impacto', 'Nuestra voz, nuestras ideas, nuestro impacto. Somos la planilla Generación de Impacto del Consejo Estudiantil de la ENSFA.'],
  propuestas: ['Nuestras propuestas', 'Acciones concretas de la planilla Generación de Impacto para una ENSFA más unida, participativa y solidaria.'],
  noticias: ['Noticias', 'Las últimas noticias de la planilla Generación de Impacto del Consejo Estudiantil de la ENSFA.'],
  buzon: ['Buzón digital', 'Tu opinión cuenta. Cuéntanos tus quejas, propuestas, preguntas o problemas, de forma anónima o con tus datos.'],
  seguimiento: ['Seguimiento de tu mensaje', 'Escribe el código que recibiste al enviar tu mensaje en el buzón para consultar en qué va.'],
  equipo: ['Nuestro equipo', 'Conoce a las personas de la planilla Generación de Impacto y cómo contactarlas.'],
  privacidad: ['Aviso de privacidad', 'Cómo cuidamos los datos y mensajes que nos compartes en el buzón y en este sitio.'],
};

export const PUBLIC_PAGES = Object.keys(INTRO);

const NAV = [['/', 'Inicio'], ['/propuestas', 'Propuestas'], ['/noticias', 'Noticias'], ['/buzon', 'Buzón'], ['/seguimiento', 'Seguimiento'], ['/equipo', 'Equipo'], ['/privacidad', 'Privacidad']];

const list = (items, render) => (items.length ? `<ul>\n${items.map((i) => `<li>${render(i)}</li>`).join('\n')}\n</ul>` : '');

const proposalsHtml = (proposals = []) =>
  list(proposals, (p) => `<h3>${esc(p.title)}</h3><p>${esc(plainText(p.objective, 300))}</p>`);
const newsHtml = (news = []) =>
  list(news, (n) => `<h3><a href="/noticias/${encodeURIComponent(n.slug)}">${esc(n.title)}</a></h3><p>${esc(n.excerpt || plainText(n.body))}</p>`);
const membersHtml = (members = []) => list(members, (m) => `${esc(m.name)}${m.role ? ` · ${esc(m.role)}` : ''}`);

// Contenido que va dentro de <div id="root"> para una página
export function pageBody(page, data = {}) {
  const [h1, lead] = INTRO[page];
  const parts = [`<h1>${esc(h1)}</h1>`, `<p>${esc(lead)}</p>`];
  const { proposals = [], news = [], members = [] } = data;
  if (page === '') {
    if (news.length) parts.push('<h2>Últimas noticias</h2>', newsHtml(news.slice(0, 3)));
    if (proposals.length) parts.push('<h2>Nuestras propuestas</h2>', proposalsHtml(proposals));
  }
  if (page === 'propuestas') parts.push(proposalsHtml(proposals));
  if (page === 'noticias') parts.push(news.length ? newsHtml(news) : '<p>Aún no hay noticias publicadas.</p>');
  if (page === 'equipo') parts.push(membersHtml(members));
  const nav = `<nav aria-label="Secciones"><ul>${NAV.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join('')}</ul></nav>`;
  return `<main class="section paper page-min"><div class="container">\n${parts.filter(Boolean).join('\n')}\n</div></main>\n${nav}`;
}

const setTag = (html, re, tag) => (re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`));

// HTML completo de una página: el index.html compilado con su título, descripción, URL canónica y contenido
export function renderPage(template, { origin, page, data }) {
  const path = page ? `/${page}` : '/';
  const title = page ? `${PAGES[page][0]} · ${SITE}` : SITE;
  const desc = page ? PAGES[page][1] : DEFAULT_DESCRIPTION;
  const url = `${origin}${path}`;
  let html = template;
  html = setTag(html, /<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  html = setTag(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}" />`);
  html = setTag(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}" />`);
  html = setTag(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(desc)}" />`);
  html = setTag(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(url)}" />`);
  html = setTag(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(url)}" />`);
  return html.replace(/<div id="root"><\/div>/, `<div id="root">${pageBody(page, data)}</div>`);
}
