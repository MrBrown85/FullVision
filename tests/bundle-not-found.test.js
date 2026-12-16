/**
 * netlify/edge-functions/bundle-not-found.js: an error under /bundle/ is not
 * kept for a year; a 200 is untouched. Run through the same declaration
 * reader scripts/e2e-server.mjs uses, so the function runs where netlify.toml
 * says. (The local server applies no [[headers]] rules, so the year on a 200
 * is checked on the live site: scripts/check-live-caching.mjs.)
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { edgeDeclarations, edgeFunctionRuns } from '../scripts/edge-function-paths.mjs';
import handler from '../netlify/edge-functions/bundle-not-found.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const decls = edgeDeclarations(readFileSync(resolve(root, 'netlify.toml'), 'utf-8'));
const YEAR = 'public,max-age=31536000,immutable';
const run = origin => handler(new Request('http://x/bundle/a.js'), { next: async () => origin });

describe('bundle-not-found', () => {
  it('runs on /bundle/ files and nothing else', () => {
    for (const p of ['/bundle/app-C4OANh9S.js', '/bundle/none-00000000.js', '/bundle/app-1.css', '/bundle/a.js.map'])
      expect(edgeFunctionRuns(decls, 'bundle-not-found', p), p).toBe(true);
    for (const p of ['/sw.js', '/login.html', '/dashboard', '/shared/data.js', '/assets/fonts/a.woff2'])
      expect(edgeFunctionRuns(decls, 'bundle-not-found', p), p).toBe(false);
  });

  it('a 404 loses the year and is not stored', async () => {
    const r = await run(new Response('Not found', { status: 404, headers: { 'Cache-Control': YEAR } }));
    expect(r.status).toBe(404);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.text()).toBe('Not found');
  });

  it('a 200 and a 304 come back untouched', async () => {
    const ok = await run(new Response('x', { status: 200, headers: { 'Cache-Control': YEAR, ETag: '"a"' } }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get('cache-control')).toBe(YEAR);
    const nm = await run(new Response(null, { status: 304, headers: { 'Cache-Control': YEAR } }));
    expect(nm.headers.get('cache-control')).toBe(YEAR);
  });
});
