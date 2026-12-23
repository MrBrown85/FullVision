/**
 * The pages with one entry (the phone, the student page, the desktop, the sign-in and health pages) as they are
 * served: sent through the production edge function (netlify/edge-functions/inject-env.js), which stamps the
 * per-request nonce. One module tag, the entry, and it carries the nonce; the policy is the one every page gets. What
 * the build makes of each page is in tests/vite-build.test.js.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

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

async function check(source, path, entry, prefix) {
  const { html, csp } = await served(source, path);
  const nonce = /'nonce-([^']+)'/.exec(csp)[1];
  const modules = [...html.matchAll(/<script\b[^>]*\btype="module"[^>]*>/g)].map(m => m[0]);
  expect(modules).toEqual([`<script nonce="${nonce}" type="module" src="${prefix}${entry}" data-fv-entry>`]);
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map(m => m[0]);
  expect(scripts.filter(s => !s.includes(`nonce="${nonce}"`))).toEqual([]);
  // The policy does not depend on the page: each gets what an empty page at its address gets.
  const empty = await served('<html><head></head><body></body></html>', path);
  expect(csp.replace(nonce, 'N')).toBe(empty.csp.replace(/'nonce-[^']+'/, "'nonce-N'"));
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+';/);
}

const PAGES = [
  {
    name: 'the phone page',
    page: 'teacher-mobile/index.html',
    path: '/teacher-mobile/',
    entry: 'teacher-mobile/entry.js',
  },
  { name: 'the student page', page: 's/index.html', path: '/s/', entry: 's/entry.js' },
  {
    name: 'the desktop',
    page: 'teacher/app.html',
    path: '/gradebook',
    entry: 'teacher/entry.js',
    prefix: '/',
  },
  {
    name: 'the sign-in page',
    page: 'login.html',
    path: '/login.html',
    entry: 'shared/login-entry.ts',
    prefix: '',
  },
  {
    name: 'the health page',
    page: 'health.html',
    path: '/health',
    entry: 'shared/health-entry.ts',
    prefix: '/',
  },
];

for (const { name, page, path, entry, prefix = '../' } of PAGES)
  it(`${name} is served with one module tag, the entry, with the nonce, under the same policy`, () =>
    check(readRoot(page), path, entry, prefix));
