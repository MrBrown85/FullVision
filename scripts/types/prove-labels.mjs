#!/usr/bin/env node
// scripts/types/prove-labels.mjs: proves a labelling change changed no program.
//
//   node scripts/types/prove-labels.mjs [--base REF] [FILE]…
//
// For each app .js file that differs from REF (default origin/main), or each FILE named, the file at REF and the
// file now are parsed and compared with comments, positions and parentheses left out. Type labels live in JSDoc
// comments, and a JSDoc cast needs parentheses (`/** @type {X} */ (y)`), so a change that only adds labels and
// casts gives the same tree. Anything else (a renamed variable, a new check, a moved line) fails, naming the file.
// It also fails a file whose new labels say `any`, or that adds `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck`:
// those switch the checker off instead of labelling.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import * as acorn from 'acorn';

const args = process.argv.slice(2);
const baseAt = args.indexOf('--base');
const base = baseAt >= 0 ? args[baseAt + 1] : 'origin/main';
const named = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--base');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const files = named.length
  ? named
  : git('diff', '--name-only', base, '--', 'shared', 'teacher', 'teacher-mobile', 's')
      .split('\n')
      .filter(f => f.endsWith('.js') && fs.existsSync(f));

const parse = src => acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });
/** The tree as text, without positions, raw spellings or parenthesis marks. */
const shape = node =>
  JSON.stringify(node, (key, value) =>
    key === 'start' || key === 'end' || key === 'loc' || key === 'range' || key === 'raw' ? undefined : value,
  );
const SWITCH_OFF = /@ts-(ignore|expect-error|nocheck)\b/g;
const ANY_LABEL = /\{[^{}]*\bany\b[^{}]*\}/g;
const count = (re, text) => (text.match(re) || []).length;
const comments = src => {
  const out = [];
  acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true, onComment: out });
  return out.map(c => c.value).join('\n');
};

let failed = 0;
for (const file of files) {
  let before;
  try {
    before = git('show', `${base}:${file}`);
  } catch {
    continue; // a new file: nothing to compare
  }
  const after = fs.readFileSync(file, 'utf8');
  const why = [];
  if (shape(parse(before)) !== shape(parse(after))) why.push('the program changed, not only its comments');
  const [cb, ca] = [comments(before), comments(after)];
  if (count(SWITCH_OFF, ca) > count(SWITCH_OFF, cb)) why.push('a new @ts-ignore, @ts-expect-error or @ts-nocheck');
  if (count(ANY_LABEL, ca) > count(ANY_LABEL, cb)) why.push('a new label that says any');
  if (why.length) {
    failed++;
    console.log(`NOT PROVED ${file}: ${why.join('; ')}`);
  }
}
console.log(
  failed ? `${failed} of ${files.length} files failed` : `PROVED: ${files.length} files changed only in labels`,
);
process.exit(failed ? 1 : 0);
