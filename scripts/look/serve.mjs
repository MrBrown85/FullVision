// Serves one built folder on this Mac alone: a file as it is, and every other address as the app's one page.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const KINDS = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

/** @returns {Promise<{ site: string, close: () => void }>} */
export async function serve(folder, onePage) {
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = pathname === '/login.html' ? null : join(folder, normalize(decodeURIComponent(pathname)));
    const body = file && (await readFile(file).catch(() => null));
    if (body) return void res.writeHead(200, { 'Content-Type': KINDS[extname(file)] ?? 'text/plain' }).end(body);
    if (extname(pathname) && pathname !== '/login.html') return void res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(await readFile(join(folder, onePage)));
  });
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  return {
    site: `http://localhost:${server.address().port}`,
    close: () => (server.closeAllConnections(), server.close()),
  };
}
