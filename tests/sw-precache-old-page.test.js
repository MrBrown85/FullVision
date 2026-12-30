/** Tests of the old computer app (teacher/), from tests/sw-precache.test.js. They go with it. */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { fullUrls, pageAssets, PAGES } from '../scripts/sw-precache.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf-8');
const swSource = read('sw.js');

describe('the worker keeps the desktop', () => {
  const urls = fullUrls(swSource, read, Object.fromEntries(PAGES.map(page => [page, { file: page }])));
  const origin = 'https://fullvision.ca';
  const pageKey = new Function('self', swSource + '\nreturn pageKey;')({ location: { origin }, addEventListener() {} });

  it('covers every local file teacher/app.html loads', () => {
    const page = 'teacher/app.html';
    expect(pageAssets(read(page), page).filter(ref => !urls.includes(ref))).toEqual([]);
  });

  it("keeps the desktop app's routes on app.html, which the precache holds", () => {
    for (const route of ['/dashboard', '/gradebook?course=sci8', '/reports/', '/observations/starters'])
      expect(pageKey(new URL(route, origin))).toBe('/teacher/app.html');
    expect(urls).toContain('/teacher/app.html');
  });

  it('covers every script and stylesheet its code loads by address', () => {
    const named = new Set();
    for (const file of readdirSync(new URL('../teacher', import.meta.url)).filter(f => /\.(js|ts)$/.test(f)))
      for (const m of read('teacher/' + file).matchAll(/'(\/[\w./-]+\.(?:js|css)(?:\?[^']*)?)'/g)) named.add(m[1]);
    const excused = ['/curriculum_data.js']; // read only when the precached /curriculum_by_course.json fails to load
    expect([...named].filter(url => !urls.includes(url) && !excused.includes(url))).toEqual([]);
  });
});
