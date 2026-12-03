#!/usr/bin/env node
// scripts/split/ci-proof.mjs — CI's re-run of a plain-script split proof.
//
// A pull request that cuts a plain script (scripts/split/plain.mjs) says so
// with a line in its head commit's message:
//
//   Split-proof: shared/data.js -> shared/data-report-notes.js
//
// CI (.github/workflows/ci.yml, the checks job) runs this on the commit it
// checked out: on a pull request, GitHub's merge of the branch into main; on
// main, after the merge. The base is always that commit's first parent
// (HEAD^1), fixed here and never taken from the caller, so the proof covers
// exactly what the merge adds to main. A pull request with no such line is
// not a split and the step says so and passes.
//
//   node scripts/split/ci-proof.mjs <commit whose message to read> [...]
import { execFileSync } from 'node:child_process';
import { proofReport, proveFromGit } from './plain.mjs';

export const SPLIT_LINE = /^Split-proof:\s*(\S+)\s*->\s*(\S+)\s*$/gm;

/** The `Split-proof:` lines in a commit message, as [main file, new file] pairs. */
export function splitLines(message) {
  return [...String(message).matchAll(SPLIT_LINE)].map(m => [m[1], m[2]]);
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

/** Every proof the given commits' messages ask for, run against HEAD^1. */
export function ciProof(cwd, commits) {
  const pairs = new Map();
  for (const c of commits) {
    for (const [main, piece] of splitLines(git(cwd, 'log', '-1', '--format=%B', c)))
      pairs.set(`${main} -> ${piece}`, [main, piece]);
  }
  if (!pairs.size)
    return { ok: true, text: 'No Split-proof line in the commit message: not a split, nothing to prove.' };
  let parents;
  try {
    parents = git(cwd, 'rev-list', '--parents', '-n', '1', 'HEAD').split(' ').slice(1);
  } catch {
    parents = [];
  }
  if (!parents.length) return { ok: false, text: 'NOT PROVED: HEAD has no parent to prove against.' };
  const texts = [];
  let ok = true;
  for (const [main, piece] of pairs.values()) {
    const out = proofReport(proveFromGit(cwd, 'HEAD^1', main, piece), main, piece);
    ok = ok && out.ok;
    texts.push(out.text);
  }
  return { ok, text: texts.join('\n\n') };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const commits = process.argv.slice(2).filter(Boolean);
  const cwd = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const out = ciProof(cwd, commits.length ? commits : ['HEAD']);
  (out.ok ? console.log : console.error)(out.text);
  process.exit(out.ok ? 0 : 1);
}
