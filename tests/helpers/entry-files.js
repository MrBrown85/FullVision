/**
 * The files a page's entry module imports, in order, as repo paths (docs/plans/es-modules-plan.md, slice 10):
 * teacher-mobile/entry.js for the phone. The unit tests never import an entry, since it starts the app; the setup
 * files load its files one by one instead, from this list (scripts/modules/entry-list.mjs reads it).
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entryImports } from '../../scripts/modules/entry-list.mjs';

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
    such as shared/offline-queue.js, which tests load themselves). */
export const phoneTestFiles = () =>
  phoneFiles().filter(f => f.startsWith('teacher-mobile/') && f !== 'teacher-mobile/shell.js');
