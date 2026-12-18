// scripts/prove-comments-only.mjs: proves a change is comments only.
//
//   node scripts/prove-comments-only.mjs <git-ref> [files…]
//
// Compares HEAD with the merge base of the ref and HEAD, so changes that landed
// on the ref since the branch was cut do not count. For each .js file changed
// (or each file listed), parses the old and new versions with espree, drops
// positions, and compares the trees. Exits 1 naming any file whose code
// changed, and any app file (shared, teacher, teacher-mobile, s) that was
// added or deleted: that is a code change. A new .js file elsewhere (a test, a
// script) is allowed but reported as not checked.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';
import { isCodeFile, codeOf as strippedOf } from './source-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSITIONS = new Set(['range', 'loc', 'start', 'end']);

export function codeOf(source) {
  const parse = sourceType => espree.parse(source, { ecmaVersion: 'latest', sourceType, comment: false });
  let ast;
  try {
    ast = parse('script');
  } catch {
    ast = parse('module'); // tests and scripts use import and export
  }
  return JSON.stringify(ast, (k, v) => (POSITIONS.has(k) ? undefined : v));
}

const APP_DIRS = ['shared', 'teacher', 'teacher-mobile', 's']; // scripts/typecheck-ratchet.mjs DIRS

export const isAppFile = rel => APP_DIRS.some(d => rel.startsWith(d + '/'));

// What to do with a changed file: 'compare' when it exists before and after,
// 'fail-added' / 'fail-deleted' for an app file that was added or deleted,
// 'skip-added' / 'skip-deleted' for any other file.
export function classify(rel, existedBefore, existsNow) {
  if (existedBefore && existsNow) return 'compare';
  const kind = existsNow ? 'added' : 'deleted';
  return (isAppFile(rel) ? 'fail-' : 'skip-') + kind;
}

// The type syntax of a .ts file: the characters stripping its types blanked, less comments. Types are code too, so a
// .ts file is comments-only only when its types are the same as well as the code left after stripping them.
function typesOf(source) {
  const stripped = strippedOf('x.ts', source);
  let residue = '';
  for (let i = 0; i < source.length; i++) if (source[i] !== stripped[i]) residue += source[i];
  return residue
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*/g, '')
    .replace(/\s+/g, ' ');
}

export function sameCode(oldSource, newSource, rel = 'x.js') {
  if (rel.endsWith('.ts') && typesOf(oldSource) !== typesOf(newSource)) return false;
  return codeOf(strippedOf(rel, oldSource)) === codeOf(strippedOf(rel, newSource));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [ref, ...listed] = process.argv.slice(2);
  if (!ref) {
    console.error('usage: node scripts/prove-comments-only.mjs <git-ref> [files…]');
    process.exit(2);
  }
  const git = (...a) =>
    execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  const base = git('merge-base', ref, 'HEAD').trim();
  const files = (listed.length ? listed : git('diff', '--name-only', base, 'HEAD').split('\n'))
    .map(f => f.trim())
    .filter(f => isCodeFile(f));
  const bad = [];
  const unchecked = [];
  for (const f of files) {
    const rel = path.relative(ROOT, path.resolve(ROOT, f)).split(path.sep).join('/');
    let old = null;
    try {
      old = git('show', `${base}:${rel}`);
    } catch {}
    let now = null;
    try {
      now = git('show', `HEAD:${rel}`);
    } catch {}
    const what = classify(rel, old !== null, now !== null);
    if (what === 'compare') {
      if (sameCode(old, now, rel)) console.log(`comments only: ${rel}`);
      else bad.push(`${rel} (code changed)`);
    } else if (what.startsWith('fail-')) bad.push(`${rel} (${what.slice(5)}: a code change)`);
    else unchecked.push(`${rel} (${what.slice(5)})`);
  }
  if (unchecked.length) console.log(`NOT checked (not app code):\n  ${unchecked.join('\n  ')}`);
  if (bad.length) {
    console.error(`NOT comments only:\n  ${bad.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`checked ${files.length - unchecked.length} file(s): no code changed`);
}
