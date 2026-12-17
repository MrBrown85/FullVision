// scripts/types/prove-ts.mjs: proves a file renamed from .js to .ts runs the same code (docs/plans/ts-rename-plan.md).
//
//   node scripts/types/prove-ts.mjs [--base REF] [FILE.ts]…
//
// For each .ts app file whose .js twin exists at REF (default origin/main), or each one named: Node blanks the
// TypeScript (stripTypeScriptTypes, as scripts/source-code.mjs does), acorn parses what is left and the old .js,
// and the two must be the same program: comments, brackets and positions aside, and an import of `./x.ts` read as
// `./x.js` (the rename changes the name, not the code). A type that would run, like a class field written `x: T;`
// instead of `declare x: T;`, leaves code behind and fails here.
//
// As scripts/types/prove-labels.mjs does for labels: the file may hold no more `any`, `@ts-ignore`,
// `@ts-expect-error` or `@ts-nocheck` than the .js did, so a rename cannot quietly switch checking off.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import * as acorn from 'acorn';
import { codeOf } from '../source-code.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--base');
const base = at >= 0 ? args[at + 1] : 'origin/main';
const named = args.filter((a, i) => a !== '--base' && i !== at + 1);
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });

const DIRS = /^(shared|teacher|teacher-mobile|s)\//;
const files = named.length
  ? named
  : git('diff', '--name-only', '--diff-filter=AR', base, '--')
      .split('\n')
      .filter(f => DIRS.test(f) && f.endsWith('.ts') && !f.endsWith('.d.ts'));

const parse = text => {
  for (const sourceType of ['module', 'script'])
    try {
      return acorn.parse(text, { ecmaVersion: 'latest', sourceType, allowHashBang: true });
    } catch {
      /* try the other */
    }
  throw new Error('does not parse');
};
const shape = node =>
  JSON.stringify(node, (key, value) => {
    if (key === 'start' || key === 'end' || key === 'loc' || key === 'range' || key === 'raw') return undefined;
    // Node leaves a lone ';' where it blanked `export type X = …;`: an empty statement runs nothing
    if (Array.isArray(value)) return value.filter(v => !(v && v.type === 'EmptyStatement'));
    if ((key === 'source' || key === 'value') && typeof value === 'string' && /^\.\.?\/.*\.ts$/.test(value))
      return value.replace(/\.ts$/, '.js');
    return value;
  });
const SWITCH_OFF = /@ts-(ignore|expect-error|nocheck)\b/g;
const count = (text, re) => (text.match(re) || []).length;
const ANY = /\bany\b/g;
// the comments as the parser finds them (a string like 'image/*' is not one)
const commentsOf = code => {
  const found = [];
  for (const sourceType of ['module', 'script'])
    try {
      acorn.parse(code, { ecmaVersion: 'latest', sourceType, allowHashBang: true, onComment: found });
      return found.map(c => c.value).join(' ');
    } catch {
      found.length = 0;
    }
  return '';
};
const anyIn = (rel, text) => {
  // `any` in type positions: in the .ts, the text the strip blanked; in the .js, JSDoc comments ({*} and {?} too)
  if (rel.endsWith('.ts')) {
    const code = codeOf(rel, text);
    let n = 0;
    for (let i = 0; i < text.length;) {
      const j = text.indexOf('any', i);
      if (j < 0) break;
      if (code.slice(j, j + 3) !== 'any' && /\bany\b/.test(text.slice(Math.max(0, j - 1), j + 4))) n++;
      i = j + 3;
    }
    return n + count(commentsOf(code), ANY);
  }
  const docs = commentsOf(text);
  return count(docs, ANY) + count(docs, /\{[*?]\}/g);
};

let failed = 0;
for (const rel of files) {
  const was = rel.replace(/\.ts$/, '.js');
  let before;
  try {
    before = git('show', `${base}:${was}`);
  } catch {
    console.log(`NOT PROVED ${rel}: no ${was} at ${base}`);
    failed++;
    continue;
  }
  const after = fs.readFileSync(rel, 'utf8');
  let why = '';
  try {
    if (shape(parse(codeOf(rel, after))) !== shape(parse(before))) why = 'the code differs once the types are gone';
  } catch (e) {
    why = 'it ' + e.message;
  }
  if (!why && count(after, SWITCH_OFF) > count(before, SWITCH_OFF))
    why = 'a new @ts-ignore, @ts-expect-error or @ts-nocheck';
  if (!why && anyIn(rel, after) > anyIn(was, before)) why = 'more `any` than the .js had';
  if (why) {
    console.log(`NOT PROVED ${rel}: ${why}`);
    failed++;
  }
}
if (failed) {
  console.log(`${failed} of ${files.length} files failed`);
  process.exit(1);
}
console.log(`PROVED: ${files.length} files run the same code as their .js`);
