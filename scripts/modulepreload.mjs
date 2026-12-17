#!/usr/bin/env node
/**
 * Gives each built page a <link rel="modulepreload"> for every module it runs: its own module tags and every file
 * they import, at any depth (docs/plans/es-modules-plan.md, slice 10). A module's imports are found only after the
 * module is read, so a chain of imports would otherwise be fetched one level at a time; with the list in <head> the
 * browser fetches the whole graph at once, as it does a page's tags.
 *
 * The list is read from the import graph when the site is built and written into dist/ only (scripts/build.sh), so
 * no list is kept in the source for two pull requests to edit. scripts/sw-precache.mjs walks the same graph, so the
 * service worker saves every module a page reaches.
 *
 * No npm package: the build runs before anything else is needed. The import scanner reads only declarations at the
 * start of a line (`import … from '…'`, `import '…'`, `export … from '…'`), which is how every app module writes
 * them; tests/modulepreload.test.js checks it against a real parser for every app file.
 *
 *   node scripts/modulepreload.mjs dist     rewrite each page in dist/ that has a module tag
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// A type-only `import type { T } from '…'` is erased when the file is built, so it is no import here.
// `import x from '…'`, `import { a, b as c } from '…'`, `import * as x from '…'`, `import '…'`. The bindings hold
// only names, braces, commas, `*` and spaces, so `import(…)` and `import.meta` never match.
const IMPORT = /^[ \t]*import(?!\s+type\s*[{*])\s*(?:[\w$*{}\s,]+?\s*from\s*)?(['"])([^'"\n]+)\1/gm;
// `export * from '…'`, `export * as x from '…'`, `export { a, b as c } from '…'`.
const EXPORT_FROM =
  /^[ \t]*export(?!\s+type\s*[{*])\s*(?:\*(?:\s*as\s+[\w$]+)?|\{[\w$\s,]*\})\s*from\s*(['"])([^'"\n]+)\1/gm;
const MODULE_TAG = /<script\b[^>]*>/gi;
const MARK = '<!-- modulepreload: written by scripts/modulepreload.mjs when the site is built -->';

/** The specifiers `source` imports statically, in the order written. */
export function staticImports(source) {
  const found = [];
  for (const re of [IMPORT, EXPORT_FROM]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(source))) found.push({ at: m.index, spec: m[2] });
  }
  return found.sort((a, b) => a.at - b.at).map(f => f.spec);
}

/** `spec`, imported by the file at `from` (an absolute address), as an absolute address; null for another site. */
export function resolveImport(spec, from) {
  if (/^(https?:)?\/\//.test(spec)) return null;
  if (spec.startsWith('/')) return posix.normalize(spec);
  if (spec.startsWith('./') || spec.startsWith('../')) return posix.normalize(posix.join(posix.dirname(from), spec));
  throw new Error(`${from} imports "${spec}": a module imports by a path starting ./, ../ or /`);
}

/** The local files `html` (the page at `page`) loads as modules, as absolute addresses, in page order: each module
    tag's, and the early list a classic tag starts with import() (shared/entry-guard.js's data-fv-early, which
    scripts/modules/entry.mjs writes). */
export function moduleTags(html, page) {
  const dir = posix.dirname('/' + page);
  const out = [];
  for (const [tag] of html.matchAll(MODULE_TAG)) {
    const early = tag.match(/\sdata-fv-early=["']([^"']+)["']/i);
    if (early)
      out.push(early[1].startsWith('/') ? posix.normalize(early[1]) : posix.normalize(posix.join(dir, early[1])));
    if (!/\btype=["']?module\b/i.test(tag)) continue;
    const src = tag.match(/\bsrc=["']([^"']+)["']/i);
    if (!src || /^(https?:)?\/\//.test(src[1]) || src[1].startsWith('data:')) continue;
    out.push(src[1].startsWith('/') ? posix.normalize(src[1]) : posix.normalize(posix.join(dir, src[1])));
  }
  return out;
}

/** `entries` and every file they import, at any depth, each once: the entries in order, then what they reach, level
    by level. `read(address)` returns a file's text; an import of a file that is not there throws. */
export function moduleGraph(entries, read) {
  const seen = new Set();
  const order = [];
  let level = entries.slice();
  while (level.length) {
    const next = [];
    for (const url of level) {
      if (seen.has(url)) continue;
      seen.add(url);
      order.push(url);
      let text;
      try {
        text = read(url);
      } catch (e) {
        throw new Error(`${url}: cannot read it (${e.code || e.message})`, { cause: e });
      }
      for (const spec of staticImports(text)) {
        const dep = resolveImport(spec, url);
        if (dep && !seen.has(dep)) next.push(dep);
      }
    }
    level = next;
  }
  return order;
}

/** `html` with a modulepreload link before </head> for every module the page reaches; unchanged when it has none. */
export function withModulePreloads(html, page, read) {
  const tags = moduleTags(html, page);
  if (!tags.length) return html;
  if (html.includes(MARK)) throw new Error(`${page}: already has its modulepreload list`);
  const end = html.search(/<\/head>/i);
  if (end < 0) throw new Error(`${page}: no </head> to put the modulepreload list before`);
  const indent = (html.slice(0, end).match(/\n([ \t]*)$/) || ['', ''])[1];
  const links = moduleGraph(tags, read).map(url => `${indent}  <link rel="modulepreload" href="${url}" />\n`);
  return html.slice(0, end) + `  ${MARK}\n` + links.join('') + indent + html.slice(end);
}

/** Every .html file under `dir`, as paths relative to it. */
function htmlFiles(dir, rel = '') {
  const out = [];
  for (const name of readdirSync(join(dir, rel))) {
    const path = rel ? rel + '/' + name : name;
    if (statSync(join(dir, path)).isDirectory()) out.push(...htmlFiles(dir, path));
    else if (name.endsWith('.html')) out.push(path);
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve(process.argv[2] || 'dist');
  if (!existsSync(dist)) throw new Error(dist + ' does not exist: build the site first');
  const read = url => readFileSync(join(dist, url), 'utf-8');
  let pages = 0;
  for (const page of htmlFiles(dist)) {
    const html = readFileSync(join(dist, page), 'utf-8');
    const out = withModulePreloads(html, page, read);
    if (out === html) continue;
    writeFileSync(join(dist, page), out);
    pages++;
  }
  console.log(`modulepreload: ${pages} page(s) given their module list`);
}
