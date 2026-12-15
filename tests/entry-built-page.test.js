/**
 * The phone's page as it is served (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"): built as
 * scripts/build.sh builds it (the modulepreload list, scripts/modulepreload.mjs) and sent through the production edge
 * function (netlify/edge-functions/inject-env.js), which stamps the per-request nonce. One module tag, the entry, and
 * it carries the nonce; the policy is the one every page gets; the preload list names the entry and every file it
 * reaches. When dist/ has been built (npm run build:e2e), the built file is read too.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { moduleGraph, withModulePreloads } from '../scripts/modulepreload.mjs';

const PAGE = 'teacher-mobile/index.html';
const readRoot = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf-8');

async function served(html, path = '/teacher-mobile/') {
  globalThis.Netlify = {
    env: { get: name => ({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' })[name] || '' },
  };
  const src = readRoot('netlify/edge-functions/inject-env.js');
  const mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const res = await mod.default(new Request('https://fullvision.ca' + path), {
    next: async () => new Response(html, { headers: { 'content-type': 'text/html' } }),
  });
  return { html: await res.text(), csp: res.headers.get('Content-Security-Policy') };
}

async function check(built) {
  const { html, csp } = await served(built);
  const nonce = /'nonce-([^']+)'/.exec(csp)[1];
  const modules = [...html.matchAll(/<script\b[^>]*\btype="module"[^>]*>/g)].map(m => m[0]);
  expect(modules).toEqual([`<script nonce="${nonce}" type="module" src="../teacher-mobile/entry.js" data-fv-entry>`]);
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map(m => m[0]);
  expect(scripts.filter(s => !s.includes(`nonce="${nonce}"`))).toEqual([]);
  // The policy does not depend on the page: the phone gets what an empty page at its address gets.
  const empty = await served('<html><head></head><body></body></html>');
  expect(csp.replace(nonce, 'N')).toBe(empty.csp.replace(/'nonce-[^']+'/, "'nonce-N'"));
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+';/);
  return html;
}

describe('the phone page, built and served', () => {
  it('has one module tag, the entry, with the nonce, under the same policy', async () => {
    const built = withModulePreloads(readRoot(PAGE), PAGE, url => readRoot(url.slice(1)));
    const html = await check(built);
    const listed = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)" \/>/g)].map(m => m[1]);
    expect(listed[0]).toBe('/teacher-mobile/entry.js');
    expect(listed).toEqual(moduleGraph(['/teacher-mobile/entry.js'], url => readRoot(url.slice(1))));
    expect(listed.length).toBeGreaterThan(190);
  });

  it.skipIf(!existsSync(new URL('../dist/' + PAGE, import.meta.url)))(
    'as written into dist/ by the build',
    async () => {
      const html = await check(readRoot('dist/' + PAGE));
      expect(html).toContain('<link rel="modulepreload" href="/teacher-mobile/entry.js" />');
    },
  );
});
