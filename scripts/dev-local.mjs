#!/usr/bin/env node
/**
 * Local dev server (npm run dev and npm run dev:local) — mirrors
 * netlify/edge-functions/inject-env.js so the app can run signed-in against
 * gradebook-prod without a Netlify deploy, and runs Demo Mode without keys.
 *
 * The source is served through Vite's dev server, so a .ts file runs as it
 * will in the build. Classic scripts,
 * workers and the service worker are sent as they are on disk, as the build
 * copies them. Pages get the keys and the per-request CSP nonce after Vite has
 * added its own client script, so that script carries the nonce too; its
 * live-reload socket is same-origin, which connect-src 'self' allows.
 *
 * Reads SUPABASE_URL + SUPABASE_KEY from `.env` at the repo root (or from real
 * env vars if already set), substitutes the `__SUPABASE_URL__` /
 * `__SUPABASE_KEY__` placeholders in every served .html file, and sets the
 * same CSP-with-nonce that the production edge function sets.
 *
 * Run with: npm run dev:local
 *
 * .env format (do NOT commit this file — .gitignore covers it):
 *   SUPABASE_URL=https://novsfeqjhbleyyaztmlh.supabase.co
 *   SUPABASE_KEY=sb_publishable_xxxxxxxxxxxx
 */

import { createServer } from 'node:http';
import { createServer as createViteServer } from 'vite';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { newDoor } from './new-door.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const PORT = Number(process.env.PORT) || 8347;

// npm run dev: Demo Mode only, no keys, as `serve` on the source was.
const DEMO_ONLY = process.argv.includes('--demo');

const envPath = join(ROOT, '.env');
if (!DEMO_ONLY && existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf-8').split('\n')) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
}

const SUPABASE_URL = (!DEMO_ONLY && process.env.SUPABASE_URL) || '';
const SUPABASE_KEY = (!DEMO_ONLY && process.env.SUPABASE_KEY) || '';

if (!DEMO_ONLY && (!SUPABASE_URL || !SUPABASE_KEY)) {
  console.error('SUPABASE_URL and/or SUPABASE_KEY not set. Signed-in mode will fail.');
  console.error('Create .env at repo root or export them before running.');
  console.error('Demo Mode will still work.');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.csv': 'text/csv; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

// The desktop app's pages, served as app.html like netlify.toml does.
const APP_ROUTES = [
  '/dashboard',
  '/assignments',
  '/student',
  '/gradebook',
  '/bulletins',
  '/observations',
  '/observations/starters',
  '/reports',
];

function resolvePath(urlPath) {
  if (urlPath === '/' || urlPath === '') return '/login.html';
  if (urlPath === '/app.html') return '/teacher/app.html';
  if (APP_ROUTES.includes(urlPath.replace(/\/$/, ''))) return '/teacher/app.html';
  // A folder's own page, as Netlify serves it: /s/ is the student page (its manifest's start_url).
  if (urlPath.endsWith('/')) return urlPath + 'index.html';
  return urlPath;
}

function processHtml(html) {
  const nonce = randomUUID();
  const processed = html
    .replaceAll('__SUPABASE_URL__', SUPABASE_URL)
    .replaceAll('__SUPABASE_KEY__', SUPABASE_KEY)
    .replace(/<(script|style)(?=[\s>])/gi, `<$1 nonce="${nonce}"`);
  return { html: processed, nonce };
}

// connect-src as inject-env.js builds it: this Supabase project's host only, none without SUPABASE_URL.
function supabaseSources(url) {
  try {
    const { protocol, host } = new URL(url);
    // Only a plain host name (letters, digits, dots, hyphens, optional port): a
    // wildcard or a ";" in the value would otherwise widen or cut off the policy.
    return protocol === 'https:' && /^[a-z0-9.-]+(:\d+)?$/.test(host) ? ` https://${host} wss://${host}` : '';
  } catch {
    return '';
  }
}

function cspHeader(nonce) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${supabaseSources(SUPABASE_URL)} https://o4511109636685824.ingest.de.sentry.io`,
    "worker-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/* A classic <script>, a worker or the service worker: the browser asks for it with no-cors or as a worker, and it
   runs as the file on disk (the build copies these unchanged). Vite would add an import to one, which a classic
   script cannot run. */
function isRawScript(req, path) {
  const dest = req.headers['sec-fetch-dest'];
  const mode = req.headers['sec-fetch-mode'];
  return (
    /\.m?js$/.test(path) &&
    ((dest === 'script' && mode === 'no-cors') ||
      dest === 'worker' ||
      dest === 'sharedworker' ||
      dest === 'serviceworker')
  );
}

const server = createServer();
const vite = await createViteServer({
  configFile: false,
  plugins: [newDoor], // with FV_LAYER=new the pages ask the new database
  root: ROOT,
  appType: 'custom',
  logLevel: 'warn',
  server: { middlewareMode: true, hmr: { server } },
});

async function sendFile(res, diskPath, resolved) {
  let body;
  try {
    body = await readFile(diskPath);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found: ' + resolved);
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[extname(diskPath).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  res.end(body);
}

server.on('request', async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const urlPath = decodeURIComponent(url.pathname);
    const resolved = resolvePath(urlPath);
    const diskPath = join(ROOT, resolved);

    if (!diskPath.startsWith(ROOT)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    // The sealed handout frame keeps its own policy, as inject-env.js gives it.
    if (resolved === '/shared/handout-frame.html') {
      let body;
      try {
        body = await readFile(diskPath);
      } catch {
        res.writeHead(404).end('Not found: ' + resolved);
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME['.html'],
        'Cache-Control': 'no-cache',
        'Content-Security-Policy': [
          "default-src 'none'",
          "script-src 'unsafe-inline' 'unsafe-eval' data: blob:",
          "style-src 'unsafe-inline' data: blob:",
          'img-src data: blob:',
          'font-src data: blob:',
          'media-src data: blob:',
          "connect-src 'none'",
          "frame-src 'none'",
          "form-action 'none'",
          "frame-ancestors 'self'",
          'sandbox allow-scripts allow-forms allow-modals',
        ].join('; '),
      });
      res.end(body);
      return;
    }

    if (extname(diskPath).toLowerCase() === '.html') {
      let source;
      try {
        source = await readFile(diskPath, 'utf-8');
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found: ' + resolved);
        return;
      }
      const { html, nonce } = processHtml(await vite.transformIndexHtml(resolved, source, req.originalUrl));
      res.writeHead(200, {
        'Content-Type': MIME['.html'],
        'Cache-Control': 'no-cache',
        'Content-Security-Policy': cspHeader(nonce),
      });
      res.end(html);
      return;
    }

    if (isRawScript(req, resolved)) {
      await sendFile(res, diskPath, resolved);
      return;
    }

    req.url = resolved + url.search;
    vite.middlewares(req, res, () => sendFile(res, diskPath, resolved));
  } catch (error) {
    console.error('500:', error);
    res.writeHead(500).end('Internal server error');
  }
});

server.listen(PORT, () => {
  console.log(`FullVision dev server listening on http://localhost:${PORT}`);
  if (!DEMO_ONLY) {
    console.log(`SUPABASE_URL=${SUPABASE_URL || '(not set — Demo Mode only)'}`);
    console.log(`SUPABASE_KEY=${SUPABASE_KEY ? SUPABASE_KEY.slice(0, 20) + '…' : '(not set)'}`);
  } else console.log('Demo Mode: open /login.html?demo=1');
});
