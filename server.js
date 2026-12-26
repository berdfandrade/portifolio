// Servidor local que imita a produção: entrega o site gerado em dist/ e as rotas /api/top-tracks e
// /api/letterboxd. Em produção o site roda na Vercel (vercel.json e as funções em api/); os dois usam lib/feeds.js.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LETTERBOXD_USER, errorBody, recentFilms, topTracks } from './lib/feeds.js';

const DIST = fileURLToPath(new URL('./dist/', import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

// ---------- Arquivos estáticos ----------
async function sendFile(res, path, status = 200) {
  const body = await readFile(path);
  const immutable = path.includes(`${sep}assets${sep}index-`);
  res.writeHead(status, {
    'Content-Type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
  });
  res.end(body);
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  try {
    if (url.pathname === '/api/top-tracks') {
      const tracks = await topTracks();
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=600' });
      return res.end(JSON.stringify({ tracks }));
    }
    if (url.pathname === '/api/letterboxd') {
      const films = await recentFilms();
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=600' });
      return res.end(JSON.stringify({ profile: `https://letterboxd.com/${LETTERBOXD_USER}/`, films }));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      return res.end();
    }
    // Caminho dentro de dist/, sem deixar sair da pasta.
    const path = normalize(join(DIST, decodeURIComponent(url.pathname)));
    if (path.startsWith(DIST)) {
      const info = await stat(path).catch(() => null);
      if (info?.isFile()) return await sendFile(res, path);
    }
    // Rotas do React (como /sobre ou /en/books) recebem o index.html; arquivos que não existem, 404.
    if (extname(url.pathname)) {
      // Sem cache: um 404 de passagem (por exemplo, durante um deploy) não fica guardado no navegador.
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end('Não encontrado');
    }
    return await sendFile(res, join(DIST, 'index.html'));
  } catch (err) {
    const { status, body } = errorBody(err);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  }
}).listen(PORT, () => console.log(`Servidor em http://localhost:${PORT}`));
