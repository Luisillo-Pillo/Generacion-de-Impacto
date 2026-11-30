# Generación de Impacto — guía para Claude

Sitio web de la planilla Generación de Impacto (Consejo Estudiantil ENSFA). Monorepo con `frontend/` (React + Vite, Vercel) y `backend/` (Express + MongoDB Atlas, Render).

## Regla de documentación (obligatoria)

Cada vez que hagas una **actualización importante** (nueva funcionalidad, cambio de arquitectura, modelos de datos, endpoints, variables de entorno, despliegue, decisiones de diseño o de producto), actualiza la documentación **en el mismo cambio, sin que el usuario lo pida**:

1. `README.md` (es el archivo de documentación del proyecto): ajusta la sección afectada y agrega una entrada al **Registro de cambios** (fecha, qué cambió y por qué).
2. `docs/Prompt Inicial.md`: si el cambio altera los requisitos base (stack, modelos, endpoints, páginas, diseño, reglas de negocio), actualiza el prompt para que siga permitiendo regenerar el sitio desde cero tal como está hoy.

## Reglas del proyecto

- Idioma de la interfaz, textos y mensajes de error: español (México).
- No usar `alert()`, `confirm()` ni `prompt()`: las confirmaciones y avisos van en el diálogo propio del sitio (`useDialog()` en `frontend/src/components/Dialog.jsx`).
- Nunca escribir credenciales en archivos versionados. Los secretos van en `backend/.env` (ignorado por git) y en las variables de entorno de Render/Vercel. Los `.env.example` llevan solo marcadores.
- No hay registro público. Las cuentas nacen al dar de alta a un integrante de la planilla (correo + contraseña obligatorios) y cada integrante tiene uno de dos roles: **Miembro** (lee, responde y actualiza mensajes y los exporta a CSV, publica noticias y propuestas y cambia su estado, ve correos, nombres y roles del equipo —nunca contraseñas— y edita solo su propia información; es el rol por defecto) o **Moderador** (puede todo; se guarda como `admin`). La tabla de permisos vive en `backend/src/auth.js` y toda ruta o pantalla nueva debe respetarla. El primer Moderador se crea con `npm run create-admin`. Nadie puede eliminar su propia ficha, así que siempre queda un Moderador.
- **Nunca limitar ni bloquear por IP**: la comunidad estudiantil trabaja en la misma red y comparte IP, así que un límite por IP bloquearía a todos por culpa de uno. El único freno es por cuenta (login: 5 fallos por correo). El buzón **no lleva ningún tope de envíos** (ni por IP ni global; decisión del cliente); sus protecciones son invisibles (campo trampa, tiempo mínimo, tope de bytes).
- Tiempo real: el panel recibe avisos por `GET /api/events` (SSE, `backend/src/events.js`); **el aviso lleva solo el tema, nunca contenido ni ids**, y la pantalla vuelve a pedir su lista con sus permisos de siempre. Toda ruta que cambie mensajes, noticias, propuestas o equipo llama a `publish(tema)`. El sitio público no abre el canal: se refresca con `useFeed` (cada ~60 s, sin insertar lo nuevo solo).
- Contraseñas nuevas: mínimo 10 caracteres y fuera de la lista de comunes (`backend/src/passwords.js`). La bitácora (`audit.js`) guarda solo ids y tipo de acción, nunca el contenido de mensajes, contraseñas ni IPs. Eliminar un mensaje lo manda a la papelera (30 días).
- Mensajes anónimos del buzón: nunca guardar datos personales (la API descarta nombre, teléfono, licenciatura, semestre y grupo). Las imágenes adjuntas se validan por tipo y firma real, máximo 3 de 5 MB.
- Aviso por correo de mensajes nuevos (`backend/src/notify.js`, Resend por API HTTPS): por decisión del cliente (es su correo personal) el correo lleva el **mensaje completo** (tipo, urgencia, fecha, asunto, texto y, si no es anónimo, los datos que dejó quien escribió; de las imágenes solo el número), con asunto de correo genérico, **nunca el código de seguimiento ni la clave** y un registro de errores sin contenido ni correos; se manda con el mensaje ya guardado y un fallo nunca afecta a quien escribe; agrupa ráfagas sin limitar el buzón. Las pruebas nunca mandan correo real (reemplazan `mail.send`).
- Las pruebas se hacen contra una base aparte, nunca la real: `npm test` usa una MongoDB en memoria y su ayudante (`backend/test/helpers.js`) se niega a correr si la base no es local y llamada `gi_test` (alternativa: `TEST_MONGODB_URI` con una base `gi_test`, que se elimina al terminar). Nunca crear usuarios ni mensajes de prueba en la base real. Toda funcionalidad o corrección de la API lleva su prueba en `backend/test`.
- Al detener servidores de desarrollo, cerrar el árbol completo: `node --watch` revive el proceso hijo.
- Las imágenes se guardan en MongoDB (GridFS) y se sirven desde `/api/files/:id`. No se aceptan SVG.
- CSS: un archivo por componente. Cada `.jsx` con estilos importa su `.css` del mismo nombre (junto a él); `frontend/src/index.css` solo lleva lo global/compartido y se importa primero en `main.jsx`. No volver a centralizar todo en una sola hoja.
- Estilo visual: papel rasgado crema (`#f1e8db`), rojo (`#d4141c`) y negro (`#121212`); tipografías Anton, Poppins y Permanent Marker.

## Comandos

- `npm install` (raíz) · `npm run dev` (backend en :4000 y frontend en :5173) · `npm run build` · `npm run seed` · `npm run create-admin` · `npm run lint` · `npm test` (API) · `npm run e2e` (humo en el navegador) · `npm run check` (lint + build + test, antes de subir cambios).
