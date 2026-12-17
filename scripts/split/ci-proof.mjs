#!/usr/bin/env node
// scripts/split/ci-proof.mjs — CI's check that every split of a plain script
// proves (scripts/split/plain.mjs).
//
// CI (.github/workflows/ci.yml, the checks job) runs it on the commit it
// checked out: on a pull request, GitHub's merge of the branch into main; on
// main, after the merge. The base is always that commit's first parent
// (HEAD^1), fixed here and never taken from the caller, so it covers exactly
// what the merge adds to main.
//
// It decides from the diff, not from what a commit message says. A split is
//   - a new .js file whose script tag sits next to the tag of a script that
//     existed at the base, on any page, when the new file declares a
//     top-level name that script declared at the base; or
//   - a top-level statement gone from a script the pages loaded at the base
//     that reappears, unchanged, in a new file.
// Every split found must prove. The `Split-proof: <main file> -> <new file>`
// lines in every commit of base..HEAD are a cross-check: a line for a split
// not found fails, a split found with no line fails, and a line that starts
// like one ("split-proof" in any case or spacing) but does not parse fails.
//
//   node scripts/split/ci-proof.mjs
import { execFileSync } from 'node:child_process';
import * as acorn from 'acorn';
import { sourceTypeOf } from '../source-type.mjs';
import { isCodeFile, codeOf } from '../source-code.mjs';
import { proofReport, proveFromGit, sameNode, scriptTags, srcPath, topNames } from './plain.mjs';

export const SPLIT_LINE = /^Split-proof: (\S+) -> (\S+)$/;
const LOOKS_LIKE = /^\W*split\W*proof/i;

/** The Split-proof lines in commit messages: { pairs: [[main, new]], bad: [line] }. */
export function splitLines(messages) {
  const pairs = [];
  const bad = [];
  for (const raw of String(messages).split('\n')) {
    const line = raw.replace(/\r$/, '');
    const m = SPLIT_LINE.exec(line);
    if (m) pairs.push([m[1], m[2]]);
    else if (LOOKS_LIKE.test(line)) bad.push(line.trim());
  }
  return { pairs, bad };
}

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
}

function statements(src) {
  try {
    return acorn.parse(src, { ecmaVersion: 'latest', sourceType: sourceTypeOf(src), allowHashBang: true }).body;
  } catch {
    return null;
  }
}

/** Every split in base..head, as [main file, new file] pairs. */
export function findSplits(cwd, base, head) {
  const show = (rev, file) => {
    try {
      return git(cwd, ['show', `${rev}:${file}`]);
    } catch {
      return null;
    }
  };
  const list = rev => git(cwd, ['ls-tree', '-r', '--name-only', '-z', rev]).split('\0').filter(Boolean);
  const status = new Map(
    git(cwd, ['diff', '--name-status', '--no-renames', '-z', base, head])
      .split('\0')
      .filter(Boolean)
      .reduce((out, x, i, a) => (i % 2 ? out : [...out, [a[i + 1], x]]), []),
  );
  const added = [...status].filter(([f, s]) => s === 'A' && isCodeFile(f)).map(([f]) => f);
  if (!added.length) return [];

  const tagsOf = rev =>
    list(rev)
      .filter(f => /\.html?$/i.test(f))
      .map(f => scriptTags(show(rev, f) || '').map(t => srcPath(f, t.attrs.src)));
  const headPages = tagsOf(head);
  const baseLoads = new Set(tagsOf(base).flat());
  const found = new Map();
  const add = (main, piece) => found.set(`${main} -> ${piece}`, [main, piece]);
  const text = new Map();
  const at = (rev, f) => {
    const k = `${rev}:${f}`;
    if (!text.has(k)) {
      const src = show(rev, f);
      text.set(k, src === null ? null : codeOf(f, src)); // a .ts file is read as the code left after its types
    }
    return text.get(k);
  };

  /* A new file next to an old one, sharing a top-level name with it. */
  for (const piece of added) {
    const names = topNames(at(head, piece) || '', piece);
    for (const tags of headPages) {
      tags.forEach((p, i) => {
        if (p !== piece) return;
        for (const main of [tags[i - 1], tags[i + 1]]) {
          if (!main || main === 'external' || added.includes(main)) continue;
          const old = at(base, main);
          if (old === null) continue;
          if ([...topNames(old, main).keys()].some(n => names.has(n))) add(main, piece);
        }
      });
    }
  }

  /* A statement gone from a loaded script that reappears in a new file. */
  const pieces = added.map(f => [f, statements(at(head, f) || '') || []]);
  for (const [main, s] of status) {
    if (s !== 'M' || !baseLoads.has(main)) continue;
    const before = statements(at(base, main) || '');
    const after = statements(at(head, main) || '');
    if (!before || !after) continue;
    const gone = before.filter(b => !after.some(a => sameNode(a, b)));
    for (const [piece, stmts] of pieces) if (gone.some(b => stmts.some(st => sameNode(st, b)))) add(main, piece);
  }
  return [...found.values()];
}

/** Find every split HEAD^1..HEAD makes, prove each, cross-check the lines. */
export function ciProof(cwd) {
  const head = git(cwd, ['rev-parse', 'HEAD']).trim();
  let base;
  try {
    base = git(cwd, ['rev-parse', '--verify', '-q', 'HEAD^1']).trim();
  } catch {
    return { ok: true, text: 'HEAD has no parent: nothing to compare.' };
  }
  const found = findSplits(cwd, base, head);
  const { pairs, bad } = splitLines(git(cwd, ['log', '--format=%B', `${base}..${head}`]));
  const named = new Map(pairs.map(p => [p.join(' -> '), p]));
  const problems = [];
  for (const line of bad)
    problems.push(
      `A commit line looks like a Split-proof line and does not parse: "${line}". Write it as \`Split-proof: <main file> -> <new file>\`.`,
    );
  for (const [key] of named)
    if (!found.some(p => p.join(' -> ') === key))
      problems.push(`A commit names the split ${key}, and the diff shows no such split.`);
  for (const p of found)
    if (!named.has(p.join(' -> ')))
      problems.push(`${p[1]} is split out of ${p[0]}, and no commit says \`Split-proof: ${p[0]} -> ${p[1]}\`.`);
  if (!found.length && !problems.length)
    return {
      ok: true,
      text: `Not a split: no new script moves code out of one the pages load (${base.slice(0, 8)}..${head.slice(0, 8)}).`,
    };
  const texts = [];
  let ok = !problems.length;
  for (const [main, piece] of found) {
    const out = proofReport(proveFromGit(cwd, base, main, piece), main, piece);
    ok = ok && out.ok;
    texts.push(out.text);
  }
  if (problems.length) texts.unshift('NOT PROVED:\n' + problems.map(p => '  ' + p).join('\n'));
  return { ok, text: texts.join('\n\n') };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cwd = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
  const out = ciProof(cwd);
  (out.ok ? console.log : console.error)(out.text);
  process.exit(out.ok ? 0 : 1);
}
