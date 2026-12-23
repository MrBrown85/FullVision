// scripts/typecheck-ratchet.mjs: every app file is type-checked (Phase 1 of
// docs/status/type-check-the-rest.md is done).
//
// tsconfig.json reads every .js file under shared/, teacher/, teacher-mobile/
// and s/ (folder globs, no file list), and TypeScript checks the ones whose
// first line is `// @ts-check`. This guard holds the rule:
//   - every file starts with `// @ts-check`, with no list of exceptions. A new
//     file starts with it; a checked file never loses it.
//   - tsconfig.json reads the folders and leaves out exactly the exempt files.
//
// Exempt (never checked): curriculum and comment banks, the demo class and
// minified files. They are data, so types add nothing. Same list as
// tests/file-size.test.js.
//
//   node scripts/typecheck-ratchet.mjs        check; exit 1 with a message per problem
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCodeFile } from './source-code.mjs';

export const DIRS = ['shared', 'teacher', 'teacher-mobile', 's'];
export const EXEMPT = [
  /^shared\/bank-[^/]*\.js$/,
  /^shared\/comment-bank\.js$/,
  /^shared\/seed-data\.js$/,
  /\.min\.js$/,
];
// tsconfig.json's "include" and "exclude", the same folders and exempt files as above.
export const TSCONFIG_INCLUDE = ['types/**/*.d.ts', ...DIRS.map(d => d + '/**/*.js'), ...DIRS.map(d => d + '/**/*.ts')];
export const TSCONFIG_EXCLUDE = ['shared/bank-*.js', 'shared/comment-bank.js', 'shared/seed-data.js', '**/*.min.js'];

const hasTsCheck = firstLine => firstLine.replace(/^﻿/, '').trim() === '// @ts-check';

// files: [{ path, firstLine }] for every .js file on disk under DIRS.
// tsconfig: tsconfig.json, parsed.
// Returns an array of plain-language problems; empty means clean.
export function findProblems({ files, tsconfig }) {
  const problems = [];
  const same = (a, b) => JSON.stringify(a || []) === JSON.stringify(b);

  if (!same(tsconfig.include, TSCONFIG_INCLUDE) || !same(tsconfig.exclude, TSCONFIG_EXCLUDE) || tsconfig.files) {
    problems.push(
      `tsconfig.json must read the folders, not a list of files: "include" ${JSON.stringify(TSCONFIG_INCLUDE)}, ` +
        `"exclude" ${JSON.stringify(TSCONFIG_EXCLUDE)}, and no "files". A file is checked when it starts with // @ts-check.`,
    );
  }

  for (const { path: file, firstLine } of files) {
    // A .ts file is checked by its extension; the first-line comment is for .js files.
    if (file.endsWith('.ts') || EXEMPT.some(re => re.test(file)) || hasTsCheck(firstLine)) continue;
    problems.push(
      `${file} does not start with // @ts-check. Put // @ts-check on its first line: every app file is type-checked.`,
    );
  }
  return problems;
}

function walk(root, dir, out) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = dir + '/' + entry.name;
    if (entry.isDirectory()) walk(root, rel, out);
    else if (isCodeFile(entry.name)) {
      const text = fs.readFileSync(path.join(root, rel), 'utf-8');
      out.push({ path: rel, firstLine: text.split('\n', 1)[0].replace(/\r$/, '') });
    }
  }
}

export function run(root) {
  const tsconfig = JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf-8'));
  const files = [];
  for (const dir of DIRS) walk(root, dir, files);
  return findProblems({ files, tsconfig });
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
