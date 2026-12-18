#!/usr/bin/env node
/**
 * Completes the service worker's precache list when the site is built (run by scripts/build-vite.sh before
 * scripts/sw-fingerprints.mjs; docs/plans/vite-plan.md).
 *
 * sw.js's PRECACHE_URLS names only what the app asks for by address: the pages and the app's routes, the workers and
 * libraries loaded when needed, fonts, icons, the Demo class's pictures. Added here are the files the sign-in page,
 * the desktop app and the phone app load by <script src> or <link href>, read from the built pages, then every file
 * Vite's manifest says those pages reach: static imports, stylesheets and import() chunks, so every screen opens
 * offline. No .map is among them.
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

/** Every file Vite's manifest says `pages` reach, as addresses: each chunk's file, its css and assets, and the same
    for what it imports, statically or by import(), at any depth. */
export function manifestFiles(manifest, pages = PAGES) {
  const files = new Set();
  const seen = new Set();
  const visit = key => {
    if (seen.has(key)) return;
    seen.add(key);
    const chunk = manifest[key];
    for (const file of [chunk.file, ...(chunk.css || []), ...(chunk.assets || [])]) files.add('/' + file);
    for (const next of [...(chunk.imports || []), ...(chunk.dynamicImports || [])]) visit(next);
  };
  pages.forEach(visit);
  return [...files];
}

/** sw.js's list, then every file the pages load that it does not already name, then the files Vite's `manifest` says
    they reach. readPage(path) returns the text of a built page. A name the build has no file for stays on the list, and
    scripts/sw-fingerprints.mjs then fails the build. */
export function fullUrls(swSource, readPage, manifest) {
  return [
    ...new Set([
      ...sourceUrls(swSource),
      ...PAGES.flatMap(page => pageAssets(readPage(page), page)),
      ...manifestFiles(manifest),
    ]),
  ];
}

/** `swSource` with its PRECACHE_URLS replaced by the full list. */
export function withPageFiles(swSource, readPage, manifest) {
  const urls = fullUrls(swSource, readPage, manifest);
  return swSource.replace(LIST, () => 'const PRECACHE_URLS = ' + JSON.stringify(urls, null, 2) + ';');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] || 'dist');
  const swPath = join(dist, 'sw.js');
  const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf-8'));
  const out = withPageFiles(readFileSync(swPath, 'utf-8'), page => readFileSync(join(dist, page), 'utf-8'), manifest);
  writeFileSync(swPath, out);
}
