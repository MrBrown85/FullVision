#!/usr/bin/env node
/**
 * Completes the service worker's precache list when the site is built (run
 * by scripts/build.sh before scripts/sw-fingerprints.mjs).
 *
 * sw.js's PRECACHE_URLS names only what no page loads by a tag: the pages
 * and the app's routes, files the app loads on demand, fonts, icons, the
 * Demo class's pictures. Every local file the sign-in page, the desktop app
 * and the phone app load by <script src> or <link href> is added here, from
 * the pages themselves, so a new script tag needs no edit to sw.js. So is every
 * file a module among them imports, at any depth (scripts/modulepreload.mjs walks
 * the same graph for the pages' preload lists): a module whose import was not
 * saved fails as a whole offline.
 *
 * The Vite build (scripts/build-vite.sh; docs/plans/vite-plan.md, slice 3) has no source graph to walk: its pages
 * name hashed files in bundle/. There the list is sw.js's own entries, less the app files that became part of a
 * chunk, then what the built pages load by a tag, then every file Vite's manifest says those pages reach: static
 * imports, stylesheets and import() chunks, so every screen opens offline. No .map is among them.
 *
 *   node scripts/sw-precache.mjs dist     rewrite dist/sw.js (as the Vite build when dist/.vite/manifest.json is there)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { moduleGraph } from './modulepreload.mjs';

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
  // The early list the guard starts with import() (scripts/modules/entry.mjs writes its data-fv-early).
  for (const e of html.matchAll(/<script\b[^>]*\sdata-fv-early="([^"]+)"/g))
    refs.push(e[1].startsWith('/') ? e[1] : posix.normalize(posix.join(dir, e[1])));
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

/** sw.js's list, then every file the pages load that it does not already name, then every file a script among
    those imports. readPage(path) returns the text of the file at `path` (a page, or a script without its leading /).
    With Vite's `manifest`, the last part is the manifest's files instead, and an app script or stylesheet sw.js names
    that the build does not have is left out: it is inside a chunk. (A file kept classic is copied, and
    tests/vite-build.test.js fails if one is not; anything else missing stays on the list and fails the build.) */
export function fullUrls(swSource, readPage, manifest) {
  let urls = sourceUrls(swSource);
  if (manifest)
    urls = urls.filter(
      url => !/^\/(shared|teacher|teacher-mobile|s)\/.*\.(js|ts|css)$/.test(url) || canRead(readPage, url.slice(1)),
    );
  const seen = new Set(urls);
  const add = url => {
    if (!seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  };
  for (const page of PAGES) for (const url of pageAssets(readPage(page), page)) add(url);
  if (manifest) {
    manifestFiles(manifest).forEach(add);
    return urls;
  }
  // A script sw.js names by hand (one loaded on demand) may not be in the checkout; its own test says so.
  const scripts = urls.filter(url => /\.(m?js|ts)$/.test(url) && canRead(readPage, url.slice(1)));
  for (const url of moduleGraph(scripts, u => readPage(u.slice(1)))) add(url);
  return urls;
}

function canRead(readPage, path) {
  try {
    readPage(path);
    return true;
  } catch {
    return false;
  }
}

/** `swSource` with its PRECACHE_URLS replaced by the full list. */
export function withPageFiles(swSource, readPage, manifest) {
  const urls = fullUrls(swSource, readPage, manifest);
  return swSource.replace(LIST, () => 'const PRECACHE_URLS = ' + JSON.stringify(urls, null, 2) + ';');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] || 'dist');
  const swPath = join(dist, 'sw.js');
  const manifestPath = join(dist, '.vite/manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf-8')) : undefined;
  const out = withPageFiles(readFileSync(swPath, 'utf-8'), page => readFileSync(join(dist, page), 'utf-8'), manifest);
  writeFileSync(swPath, out);
}
