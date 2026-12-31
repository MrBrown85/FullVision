#!/usr/bin/env node
/**
 * Serves dist/ for the Playwright suite through the production edge function
 * (netlify/edge-functions/inject-env.js), so pages get the same per-request
 * nonce CSP the live site sends. A script or inline handler the CSP blocks in
 * production is blocked in the tests too.
 *
 * Any report-uri or report-to in the CSP is removed, so test runs never post
 * violations anywhere. Enforcement is unchanged.
 *
 * Run by playwright.config.js after scripts/build-e2e.sh.
 */

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { edgeDeclarations, edgeFunctionRuns } from './edge-function-paths.mjs';
import { distFolder } from './e2e-build.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
// dist/, the build Netlify deploys (scripts/build-e2e.sh). FV_DIST names any other folder.
const DIST = join(ROOT, distFolder());
const PORT = Number(process.env.PORT) || 8347;

// The edge function reads its credentials from Netlify.env.
globalThis.Netlify = {
  env: {
    get: name => ({ SUPABASE_URL: 'https://e2e-test.supabase.co', SUPABASE_KEY: 'e2e-test-anon-key' })[name] || '',
  },
};

// The repo isn't an ES-module package, so load the function's source as one.
const edgeSource = await readFile(join(ROOT, 'netlify/edge-functions/inject-env.js'), 'utf-8');
const { default: bundleNotFound } = await import('../netlify/edge-functions/bundle-not-found.js');
const { default: injectEnv } = await import('data:text/javascript,' + encodeURIComponent(edgeSource));

// Run it only where netlify.toml's [[edge_functions]] entry would on Netlify.
const edgeDecls = edgeDeclarations(await readFile(join(ROOT, 'netlify.toml'), 'utf-8'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.csv': 'text/csv; charset=utf-8',
  '.woff2': 'font/woff2',
};

// netlify.toml's rewrites the tests use, and the build's own (_redirects, scripts/new-app-site.mjs): [to, status] by address.
const REWRITES = new Map([
  ['/', ['/login.html', '200']],
  ['/health', ['/health.html', '200']],
]);
for (const line of (await readFile(join(DIST, '_redirects'), 'utf-8')).split('\n')) {
  const [from, to, status] = line.trim().split(/\s+/);
  if (from) REWRITES.set(from, [to, status]);
}

async function staticResponse(urlPath) {
  const bare = urlPath.length > 1 ? urlPath.replace(/\/$/, '') : urlPath;
  let path = urlPath;
  for (let rule = REWRITES.get(bare); rule; rule = REWRITES.get(path)) {
    path = rule[0];
    if (rule[1] === '302') return new Response(null, { status: 302, headers: { Location: path } });
  }
  if (path.endsWith('/')) path += 'index.html';
  const file = join(DIST, path);
  if (!file.startsWith(DIST)) return new Response('Forbidden', { status: 403 });
  try {
    if ((await stat(file)).isDirectory()) return Response.redirect('http://localhost:' + PORT + path + '/', 301);
    const body = await readFile(file);
    return new Response(body, {
      headers: { 'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream' },
    });
  } catch {
    return new Response('Not found: ' + path, { status: 404, headers: { 'Content-Type': 'text/plain' } });
  }
}

function withoutReporting(csp) {
  return csp
    .split(';')
    .map(d => d.trim())
    .filter(d => d && !/^report-(uri|to)\b/.test(d))
    .join('; ');
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost:' + PORT);
    const request = new Request(url);
    const next = () => staticResponse(decodeURIComponent(url.pathname));
    const response = edgeFunctionRuns(edgeDecls, 'inject-env', url.pathname)
      ? await injectEnv(request, { next })
      : edgeFunctionRuns(edgeDecls, 'bundle-not-found', url.pathname)
        ? await bundleNotFound(request, { next })
        : await next();
    const headers = Object.fromEntries(response.headers);
    if (headers['content-security-policy']) {
      headers['content-security-policy'] = withoutReporting(headers['content-security-policy']);
    }
    delete headers['reporting-endpoints'];
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error('500:', error);
    res.writeHead(500).end('Internal server error');
  }
}).listen(PORT, () => {
  console.log('E2E server on http://localhost:' + PORT + ' with the production CSP');
});
