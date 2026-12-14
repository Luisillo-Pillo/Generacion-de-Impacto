// Después de `vite build`: escribe el HTML de cada página pública con su contenido ya puesto (ver prerender-lib.mjs).
// - dist/index.html → la página de inicio (Vercel sirve el archivo directo en `/`).
// - dist/_pre/<página>.html → propuestas, noticias, buzón, etc. `vercel.json` manda cada ruta a su archivo.
// - dist/app.html → el index.html vacío de siempre, para el resto de rutas (noticia individual, acceso, panel, 404).
// Si la API no responde, cada página queda con su texto fijo: el build nunca falla por esto.
import fs from 'node:fs';
import path from 'node:path';
import { apiBase } from '../api/_seo.js';
import { PUBLIC_PAGES, renderPage } from './prerender-lib.mjs';

const DIST = path.resolve(import.meta.dirname, '../dist');
const ORIGIN = (process.env.SITE_URL || 'https://generacion-de-impacto.vercel.app').replace(/\/$/, '');
const API = apiBase();

// La API de Render (plan gratuito) puede estar dormida: se reintenta hasta ~2 minutos mientras despierta
async function getJson(url) {
  for (let i = 0; i < 8; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json' } });
      if (res.ok) return await res.json();
    } catch {
      /* dormida o sin red: se vuelve a intentar */
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  console.warn(`prerender: no se pudo leer ${url}; la página queda con su texto fijo`);
  return [];
}

const arr = (v) => (Array.isArray(v) ? v : []);
const data = API
  ? { proposals: arr(await getJson(`${API}/api/proposals`)), news: arr(await getJson(`${API}/api/news`)), members: arr(await getJson(`${API}/api/members`)) }
  : {};

// Si se vuelve a correr sobre un dist ya prerenderizado, la plantilla vacía es app.html
const index = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const template = index.includes('<div id="root"></div>') ? index : fs.readFileSync(path.join(DIST, 'app.html'), 'utf8');
fs.writeFileSync(path.join(DIST, 'app.html'), template);
fs.mkdirSync(path.join(DIST, '_pre'), { recursive: true });
for (const page of PUBLIC_PAGES) {
  const file = page ? path.join(DIST, '_pre', `${page}.html`) : path.join(DIST, 'index.html');
  fs.writeFileSync(file, renderPage(template, { origin: ORIGIN, page, data }));
}
console.log(`prerender: ${PUBLIC_PAGES.length} páginas (${data.proposals?.length ?? 0} propuestas, ${data.news?.length ?? 0} noticias, ${data.members?.length ?? 0} integrantes)`);
