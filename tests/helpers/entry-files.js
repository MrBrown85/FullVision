/**
 * The files a page's entry module imports, in order, as repo paths (docs/plans/es-modules-plan.md, slice 10):
 * teacher-mobile/entry.js for the phone, teacher/entry.js for the desktop. The unit tests never import an entry, since
 * it starts the app; the setup files load its files one by one instead, from this list (scripts/modules/entry-list.mjs
 * reads it).
 */
import { readFileSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entryImports } from '../../scripts/modules/entry-list.mjs';
import { moduleGraph, staticImports } from '../../scripts/modules/import-graph.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** @param {string} entryRel e.g. 'teacher-mobile/entry.js' */
export function entryFiles(entryRel) {
  return entryImports(readFileSync(resolve(root, entryRel), 'utf-8'), entryRel);
}

/** The phone's entry, teacher-mobile/entry.js: the files teacher-mobile/index.html runs, in order. */
export const PHONE_ENTRY = 'teacher-mobile/entry.js';
export const phoneFiles = () => entryFiles(PHONE_ENTRY);
/** What tests/setup-mobile.js loads: the phone's own files (teacher-mobile/) in the entry's order, but shell.js,
    which boots the app. The shared files the phone runs are tests/setup.js's to load (it leaves some out on purpose,
    such as shared/offline-queue.ts, which tests load themselves). */
export const phoneTestFiles = () =>
  phoneFiles().filter(f => f.startsWith('teacher-mobile/') && f !== 'teacher-mobile/shell.ts');

/** Every file `page` runs, as repo paths: its classic tags' files in page order, then for its module tag (the entry)
    the entry and every file it imports, at any depth. A check of what a page loads (a worker, the updater, Sentry, a
    file from another site) reads this, not the page's tags alone: since slice 10 a page names one module. `outside`
    lists the srcs and imports that point at another site. `read` gives a repo file's text. */
export function pageFiles(page, read = rel => readFileSync(resolve(root, rel), 'utf-8')) {
  const html = read(page);
  const files = [];
  const outside = [];
  const dir = posix.dirname('/' + page);
  for (const m of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)) {
    if (/^(https?:)?\/\//.test(m[1])) {
      outside.push(m[1]);
      continue;
    }
    const url = posix.normalize(m[1].startsWith('/') ? m[1] : posix.join(dir, m[1])).split(/[?#]/)[0];
    if (!/\btype=["']?module\b/i.test(m[0])) {
      files.push(url.slice(1));
      continue;
    }
    for (const u of moduleGraph([url], v => read(v.slice(1)))) {
      files.push(u.slice(1));
      outside.push(...staticImports(read(u.slice(1))).filter(spec => /^(https?:)?\/\//.test(spec)));
    }
  }
  return Object.assign(files, { outside });
}
