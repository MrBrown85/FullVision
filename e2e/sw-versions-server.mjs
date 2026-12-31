/**
 * A server for service-worker update tests: it serves the built dist/ the
 * way scripts/e2e-server.mjs does (through the production edge function, so
 * pages carry the live nonce CSP), on its own port so each test starts with
 * no worker, and lets a test point it at another build.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { distFolder } from '../scripts/e2e-build.mjs';

// Playwright runs from the repository root (playwright.config.js). The build under test, dist/
// (scripts/e2e-build.mjs).
const ROOT = resolve(process.cwd());
const DIST = join(ROOT, distFolder());

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};
// The old computer app's addresses, for a device that still holds it (e2e/old-app-saved.spec.js). A build's own
// _redirects come first.
const APP_ROUTES = [
  '/dashboard',
  '/assignments',
  '/student',
  '/gradebook',
  '/observations',
  '/observations/starters',
  '/reports',
];
const REWRITES = { '/': '/login.html', '/app.html': '/teacher/app.html' };
for (const route of APP_ROUTES) REWRITES[route] = '/teacher/app.html';

/** A build's own _redirects, which Netlify reads before the rules above: [from, to, status]. */
const redirectsOf = root =>
  existsSync(join(root, '_redirects'))
    ? readFileSync(join(root, '_redirects'), 'utf-8')
        .trim()
        .split('\n')
        .map(line => line.split(/\s+/))
    : [];

globalThis.Netlify = globalThis.Netlify || {
  env: {
    get: name => ({ SUPABASE_URL: 'https://e2e-test.supabase.co', SUPABASE_KEY: 'e2e-test-anon-key' })[name] || '',
  },
};
const edgeSource = readFileSync(join(ROOT, 'netlify/edge-functions/inject-env.js'), 'utf-8');
const injectEnvReady = import('data:text/javascript,' + encodeURIComponent(edgeSource)).then(m => m.default);

export async function startServer() {
  const injectEnv = await injectEnvReady;
  const state = {
    root: DIST, // the folder served: a test may point it at another build
    down: false, // true drops every new connection, as a device with no network sees
  };

  async function staticResponse(urlPath) {
    const bare = urlPath.length > 1 ? urlPath.replace(/\/$/, '') : urlPath;
    const [, to, status] = redirectsOf(state.root).find(([from]) => from === bare) ?? [];
    if (status === '302') return new Response(null, { status: 302, headers: { Location: to } });
    let path = to || REWRITES[bare] || urlPath;
    if (path.endsWith('/')) path += 'index.html';
    const type = MIME[extname(path).toLowerCase()] || 'application/octet-stream';
    const file = join(state.root, path);
    if (!file.startsWith(state.root)) return new Response('Forbidden', { status: 403 });
    try {
      return new Response(readFileSync(file), { headers: { 'Content-Type': type } });
    } catch {
      return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    }
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (state.down) return void req.socket.destroy();
      const response = await injectEnv(new Request(url), {
        next: () => staticResponse(decodeURIComponent(url.pathname)),
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise(r => server.listen(0, r));
  const origin = 'http://localhost:' + server.address().port;

  return {
    origin,
    state,
    close: () => new Promise(r => (server.close(r), server.closeAllConnections())), // a held request too
  };
}
