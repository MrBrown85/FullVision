#!/usr/bin/env node
/**
 * Completes the service worker's precache list when the site is built (run
 * by scripts/build.sh before scripts/sw-fingerprints.mjs).
 *
 * sw.js's PRECACHE_URLS names only what no page loads by a tag: the pages
 * and the app's routes, files the app loads on demand, fonts, icons, the
 * Demo class's pictures. Every local file the sign-in page, the desktop app
 * and the phone app load by <script src> or <link href> is added here, from
 * the pages themselves, so a new script tag needs no edit to sw.js.
 *
 *   node scripts/sw-precache.mjs dist     rewrite dist/sw.js
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PAGES = ['login.html', 'teacher/app.html', 'teacher-mobile/index.html'];
const LIST = /const PRECACHE_URLS = (\[[\s\S]*?\n\]);/;

/** The local files `html` (the page at `page`) loads by a tag, as absolute addresses. */
export function pageAssets(html, page) {
  const dir = posix.dirname('/' + page);
  const refs = [];
  const re = /<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    // The Home Screen launch images are read by iOS when the icon is added, never by the page.
    if (/\brel="apple-touch-startup-image"/.test(m[0])) continue;
    const ref = m[1];
    if (/^(https?:)?\/\//.test(ref) || ref.startsWith('#') || ref.startsWith('data:')) continue;
    refs.push(ref.startsWith('/') ? ref : posix.normalize(posix.join(dir, ref)));
  }
  return refs;
}

/** The list as written in sw.js. */
export function sourceUrls(swSource) {
  const match = swSource.match(LIST);
  if (!match) throw new Error('sw.js: PRECACHE_URLS not found');
  return new Function('return ' + match[1])();
}

/** sw.js's list, then every file the pages load that it does not already name. readPage(page) returns the page's HTML. */
export function fullUrls(swSource, readPage) {
  const urls = sourceUrls(swSource);
  const seen = new Set(urls);
  for (const page of PAGES) {
    for (const url of pageAssets(readPage(page), page)) {
      if (!seen.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    }
  }
  return urls;
}

/** `swSource` with its PRECACHE_URLS replaced by the full list. */
export function withPageFiles(swSource, readPage) {
  const urls = fullUrls(swSource, readPage);
  return swSource.replace(LIST, () => 'const PRECACHE_URLS = ' + JSON.stringify(urls, null, 2) + ';');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] || 'dist');
  const swPath = join(dist, 'sw.js');
  const out = withPageFiles(readFileSync(swPath, 'utf-8'), page => readFileSync(join(dist, page), 'utf-8'));
  writeFileSync(swPath, out);
}
