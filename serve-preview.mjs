// Local preview of this site: node serve-preview.mjs [port]
// Listens on 127.0.0.1 only, reads files only, and follows the redirects in vercel.json.
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json',
};

export function createPreview() {
  const { redirects, headers } = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
  const common = Object.fromEntries(headers.find((h) => h.source === '/(.*)').headers.map((h) => [h.key, h.value]));
  return createServer((req, res) => {
    const send = (status, extra = {}, body = '') => { res.writeHead(status, { ...common, 'Cache-Control': 'no-store', ...extra }); res.end(req.method === 'HEAD' ? '' : body); };
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { Allow: 'GET, HEAD' });
    let path;
    try { path = decodeURIComponent(req.url.split('?')[0]); } catch { return send(400); }
    const moved = redirects.find((r) => r.source === path);
    if (moved) return send(308, { Location: moved.destination });
    let file = join(ROOT, path);
    const inside = file.startsWith(ROOT + sep) && !path.includes('\0') && !path.split(/[\\/]/).some((part) => part.startsWith('.'));
    try {
      if (inside && statSync(file).isDirectory()) file = join(file, 'index.html');
      if (inside && TYPES[extname(file)]) return send(200, { 'Content-Type': TYPES[extname(file)] }, readFileSync(file));
    } catch { /* not found */ }
    return send(404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Not found\n');
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2] ?? 4173);
  const server = createPreview();
  server.on('error', (error) => {
    if (error.code !== 'EADDRINUSE') throw error;
    server.listen(0, '127.0.0.1');
  });
  server.on('listening', () => console.log(`Playground  http://127.0.0.1:${server.address().port}/eval/playground/\nStop with Ctrl-C.`));
  server.listen(port, '127.0.0.1');
}
