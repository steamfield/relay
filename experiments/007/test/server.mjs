// Tiny static server for the harness. Binds to an ephemeral loopback port.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { variants } from '../src/fixtures.mjs';

const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css' };

export function startServer() {
  const V = variants();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const doc = /^\/doc\/(.+)$/.exec(url.pathname);
    if (doc) {
      const v = V[decodeURIComponent(doc[1])];
      if (!v) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'no-store' }).end(v.markdown);
      return;
    }
    const m = /^\/(web|src)\/([\w.-]+)$/.exec(url.pathname);
    if (!m) { res.writeHead(404).end(); return; }
    const file = path.join(base, m[1], m[2]);
    if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'text/plain', 'cache-control': 'no-store' }).end(fs.readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}
