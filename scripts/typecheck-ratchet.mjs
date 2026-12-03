// scripts/typecheck-ratchet.mjs: type checking only gets wider (incremental type checks).
//
// tsconfig.json reads every .js file under shared/, teacher/, teacher-mobile/
// and s/ (folder globs, no file list), and TypeScript checks the ones whose
// first line is `// @ts-check`. So a new file needs no list: it starts with
// `// @ts-check` and is checked. This guard holds the rest:
//   - every file starts with `// @ts-check`, except those on a "notYetChecked"
//     list in scripts/typecheck-ratchet/. A checked file never loses its line.
//   - the lists only shrink: an entry must exist, and an entry that now
//     starts with `// @ts-check` comes off its list.
//   - a file is on one list at most.
//   - tsconfig.json reads the folders and leaves out exactly the exempt files.
//
// One list per lane of docs/plans/typecheck-rest-plan.md (the small files,
// the pilot, one per area), so pull requests in different lanes never edit
// the same list. An empty list means its lane is done.
//
// Exempt (never checked): curriculum and comment banks, the demo class and
// minified files. They are data, so types add nothing. Same list as
// tests/file-size.test.js.
//
//   node scripts/typecheck-ratchet.mjs        check; exit 1 with a message per problem
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DIRS = ['shared', 'teacher', 'teacher-mobile', 's'];
export const EXEMPT = [
  /^shared\/bank-[^/]*\.js$/,
  /^shared\/comment-bank\.js$/,
  /^shared\/seed-data\.js$/,
  /\.min\.js$/,
];
// tsconfig.json's "include" and "exclude", the same folders and exempt files as above.
export const TSCONFIG_INCLUDE = ['types/**/*.d.ts', ...DIRS.map(d => d + '/**/*.js')];
export const TSCONFIG_EXCLUDE = ['shared/bank-*.js', 'shared/comment-bank.js', 'shared/seed-data.js', '**/*.min.js'];
// The lists of files not yet checked, one JSON file per lane.
export const LISTS_DIR = 'scripts/typecheck-ratchet';

const hasTsCheck = firstLine => firstLine.replace(/^﻿/, '').trim() === '// @ts-check';

// lists: { [list file name]: its "notYetChecked" paths }, one entry per file
// in LISTS_DIR. files: [{ path, firstLine }] for every .js file on disk under
// DIRS. tsconfig: tsconfig.json, parsed.
// Returns an array of plain-language problems; empty means clean.
export function findProblems({ lists, files, tsconfig }) {
  const problems = [];
  const onDisk = new Map(files.filter(f => !EXEMPT.some(re => re.test(f.path))).map(f => [f.path, f.firstLine]));
  const listOf = new Map();
  for (const [list, entries] of Object.entries(lists)) {
    if (!Array.isArray(entries) || entries.some(e => typeof e !== 'string')) {
      problems.push(`${LISTS_DIR}/${list} must hold "notYetChecked": a list of file paths.`);
      continue;
    }
    for (const file of entries) {
      if (listOf.has(file)) {
        problems.push(
          `${file} is on two lists, ${LISTS_DIR}/${listOf.get(file)} and ${LISTS_DIR}/${list}. Keep it on one.`,
        );
      } else listOf.set(file, list);
    }
  }
  const same = (a, b) => JSON.stringify(a || []) === JSON.stringify(b);

  if (!same(tsconfig.include, TSCONFIG_INCLUDE) || !same(tsconfig.exclude, TSCONFIG_EXCLUDE) || tsconfig.files) {
    problems.push(
      `tsconfig.json must read the folders, not a list of files: "include" ${JSON.stringify(TSCONFIG_INCLUDE)}, ` +
        `"exclude" ${JSON.stringify(TSCONFIG_EXCLUDE)}, and no "files". A file is checked when it starts with // @ts-check.`,
    );
  }

  for (const [file, list] of listOf) {
    if (!onDisk.has(file)) {
      problems.push(
        `${file} is on the not-yet-checked list but no longer exists. Remove it from ${LISTS_DIR}/${list}.`,
      );
    } else if (hasTsCheck(onDisk.get(file))) {
      problems.push(`${file} is now type-checked. Take it off "notYetChecked" in ${LISTS_DIR}/${list}.`);
    }
  }

  for (const [file, firstLine] of onDisk) {
    if (listOf.has(file) || hasTsCheck(firstLine)) continue;
    problems.push(
      `${file} does not start with // @ts-check. Put // @ts-check on its first line: every file is type-checked except the ones on a "notYetChecked" list in ${LISTS_DIR}/, and those lists only shrink.`,
    );
  }
  return problems;
}

function walk(root, dir, out) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = dir + '/' + entry.name;
    if (entry.isDirectory()) walk(root, rel, out);
    else if (entry.name.endsWith('.js')) {
      const text = fs.readFileSync(path.join(root, rel), 'utf-8');
      out.push({ path: rel, firstLine: text.split('\n', 1)[0].replace(/\r$/, '') });
    }
  }
}

// Every list in LISTS_DIR: { [file name]: its "notYetChecked" paths }.
export function readLists(root) {
  const dir = path.join(root, LISTS_DIR);
  const lists = {};
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.endsWith('.json')) continue;
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'));
    lists[name] = parsed && parsed.notYetChecked;
  }
  return lists;
}

export function run(root) {
  const tsconfig = JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf-8'));
  const files = [];
  for (const dir of DIRS) walk(root, dir, files);
  return findProblems({ lists: readLists(root), files, tsconfig });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const problems = run(root);
  if (problems.length) {
    for (const p of problems) console.error(p);
    process.exit(1);
  }
  console.log('Type-check ratchet: ok.');
}
