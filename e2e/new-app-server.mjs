// A server of its own for the new web app's built files, that can put out a new release, stop, or never answer. It sends
// the live site's headers, as `vite preview` does for the other new-app tests.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { headersAt, siteFrom } from '../scripts/new-app-site.mjs';

const SITE = siteFrom({ SUPABASE_URL: 'https://e2e-test.supabase.co', SUPABASE_KEY: 'k' });
const KINDS = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/** The JSON a request carries, {} for none. */
async function sentIn(req) {
  let body = '';
  for await (const part of req) body += part;
  try {
    return JSON.parse(body) ?? {};
  } catch {
    return {};
  }
}

export const makeSecondRelease = folder => execFileSync('node', ['e2e/new-app-second-release.mjs', folder]);

export async function newAppServer(secondRelease) {
  /** release: 1 or 2. is: 'up', 'down', 'silent' or 'broken'. supabase: what stands in for it, given a request's last
      part and what it sent: { status, json }, null to cut it off, or a promise that never comes. A real server, as
      in Playwright's Safari `route` hears nothing a page with a service worker asks for. */
  const state = { release: 1, is: 'up', supabase: null };
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (state.is === 'down') return void req.socket.destroy();
    if (state.is === 'silent') return;
    const send = (status, kind, body) => {
      res.writeHead(status, { ...headersAt(SITE, pathname), 'Content-Type': kind, 'Cache-Control': 'no-cache' });
      res.end(body);
    };
    if (state.supabase && /^\/(auth|rest)\/v1\//.test(pathname)) {
      const answer = await state.supabase(pathname.split('/').pop(), await sentIn(req));
      if (!answer) return void req.socket.destroy();
      return void send(answer.status ?? 200, 'application/json', JSON.stringify(answer.json));
    }
    if (state.is === 'broken') return void send(503, 'text/html', 'Site not available');
    const folder = state.release === 2 ? secondRelease : resolve('dist-app');
    const body = await readFile(join(folder, pathname)).catch(() => null);
    if (body) return void send(200, KINDS[extname(pathname)] ?? 'application/octet-stream', body);
    if (pathname.startsWith('/assets/')) return void send(404, 'text/html', 'gone');
    send(200, 'text/html', await readFile(join(folder, 'app/index.html')));
  });
  await new Promise(resolve => server.listen(0, resolve));
  return Object.assign(state, {
    site: `http://localhost:${server.address().port}`,
    close: () => (server.closeAllConnections(), server.close()),
  });
}
