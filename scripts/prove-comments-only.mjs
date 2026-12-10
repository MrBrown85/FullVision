// scripts/prove-comments-only.mjs: proves a change is comments only.
//
//   node scripts/prove-comments-only.mjs <git-ref> [files…]
//
// For each .js file changed since the ref (or each file listed), parses the old
// and new versions with espree, drops positions, and compares the trees.
// Exits 1 naming any file whose code changed.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSITIONS = new Set(['range', 'loc', 'start', 'end']);

export function codeOf(source) {
  const ast = espree.parse(source, { ecmaVersion: 'latest', sourceType: 'script', comment: false });
  return JSON.stringify(ast, (k, v) => (POSITIONS.has(k) ? undefined : v));
}

export function sameCode(oldSource, newSource) {
  return codeOf(oldSource) === codeOf(newSource);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [ref, ...listed] = process.argv.slice(2);
  if (!ref) {
    console.error('usage: node scripts/prove-comments-only.mjs <git-ref> [files…]');
    process.exit(2);
  }
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
  const files = (listed.length ? listed : git('diff', '--name-only', ref).split('\n'))
    .map(f => f.trim())
    .filter(f => f.endsWith('.js'));
  const bad = [];
  for (const f of files) {
    const rel = path.relative(ROOT, path.resolve(ROOT, f));
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    let old;
    try {
      old = git('show', `${ref}:${rel}`);
    } catch {
      continue; // a new file has no old version
    }
    if (!sameCode(old, fs.readFileSync(path.join(ROOT, rel), 'utf8'))) bad.push(rel);
    else console.log(`comments only: ${rel}`);
  }
  if (bad.length) {
    console.error(`CODE CHANGED in:\n  ${bad.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`checked ${files.length} file(s): no code changed`);
}
