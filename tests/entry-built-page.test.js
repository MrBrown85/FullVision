/**
 * The pages with one entry (the phone, the student page, the desktop, the sign-in and health pages) as they are served (docs/plans/es-modules-plan.md, "Slice 10, As It Runs"): built as
 * scripts/build.sh builds it (the modulepreload list, scripts/modulepreload.mjs) and sent through the production edge
 * function (netlify/edge-functions/inject-env.js), which stamps the per-request nonce. One module tag, the entry, and
 * it carries the nonce; the policy is the one every page gets; the preload list names the entry and every file it
 * reaches. When dist/ has been built (npm run build:e2e), the built file is read too.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { moduleGraph, withModulePreloads } from '../scripts/modulepreload.mjs';
import { entryFiles } from './helpers/entry-files.js';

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

async function check(built, path, entry, prefix) {
  const { html, csp } = await served(built, path);
  const nonce = /'nonce-([^']+)'/.exec(csp)[1];
  const modules = [...html.matchAll(/<script\b[^>]*\btype="module"[^>]*>/g)].map(m => m[0]);
  expect(modules).toEqual([`<script nonce="${nonce}" type="module" src="${prefix}${entry}" data-fv-entry>`]);
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map(m => m[0]);
  expect(scripts.filter(s => !s.includes(`nonce="${nonce}"`))).toEqual([]);
  // The policy does not depend on the page: each gets what an empty page at its address gets.
  const empty = await served('<html><head></head><body></body></html>', path);
  expect(csp.replace(nonce, 'N')).toBe(empty.csp.replace(/'nonce-[^']+'/, "'nonce-N'"));
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+';/);
  return html;
}

const PAGES = [
  {
    name: 'the phone page',
    page: 'teacher-mobile/index.html',
    path: '/teacher-mobile/',
    entry: 'teacher-mobile/entry.js',
    early: 'teacher-mobile/entry-early.js',
    moreThan: 190,
  },
  { name: 'the student page', page: 's/index.html', path: '/s/', entry: 's/entry.js', moreThan: 169 },
  {
    name: 'the desktop',
    page: 'teacher/app.html',
    path: '/gradebook',
    entry: 'teacher/entry.js',
    early: 'teacher/entry-early.js',
    prefix: '/',
    moreThan: 489,
  },
  {
    name: 'the sign-in page',
    page: 'login.html',
    path: '/login.html',
    entry: 'shared/login-entry.ts',
    prefix: '',
    moreThan: 5,
  },
  {
    name: 'the health page',
    page: 'health.html',
    path: '/health',
    entry: 'shared/health-entry.ts',
    prefix: '/',
    moreThan: 2,
  },
];

for (const { name, page: PAGE, path, entry, early, moreThan, prefix = '../' } of PAGES)
  describe(`${name}, built and served`, () => {
    it('has one module tag, the entry, with the nonce, under the same policy', async () => {
      const built = withModulePreloads(readRoot(PAGE), PAGE, url => readRoot(url.slice(1)));
      const html = await check(built, path, entry, prefix);
      const listed = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)" \/>/g)].map(m => m[1]);
      /* The early list first (the guard starts it: docs/plans/es-modules-plan.md, "Early files"), then the entry, then
         the early files, so they are asked for ahead of the rest. */
      const roots = early ? ['/' + early, '/' + entry] : ['/' + entry];
      expect(listed.slice(0, roots.length)).toEqual(roots);
      expect(listed).toEqual(moduleGraph(roots, url => readRoot(url.slice(1))));
      if (early) {
        const files = entryFiles(early).map(f => '/' + f);
        expect(listed.slice(2, 2 + files.length)).toEqual(files);
        expect(html).toContain(`data-fv-early="${prefix}${early}"`);
      } else expect(html).not.toContain('data-fv-early');
      // The entry and every file it reaches, each page its own floor: the phone's entry, its 189 files and 10 more
      // they import (200); the student page's entry and its 169 (170); the desktop's entry and its 488 and more.
      expect(listed.length).toBeGreaterThan(moreThan);
    });

    it.skipIf(!existsSync(new URL('../dist-old/' + PAGE, import.meta.url)))(
      'as written into dist-old/ by the old build',
      async () => {
        const js = entry.replace(/\.ts$/, '.js'); // scripts/source-as-js.mjs
        const html = await check(readRoot('dist-old/' + PAGE), path, js, prefix);
        expect(html).toContain(`<link rel="modulepreload" href="/${js}" />`);
        if (early) expect(html).toContain(`<link rel="modulepreload" href="/${early}" />`);
      },
    );
  });
