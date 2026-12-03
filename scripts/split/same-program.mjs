#!/usr/bin/env node
// scripts/split/same-program.mjs — proves a type-check pull request changed no
// running code (docs/plans/typecheck-rest-plan.md, "Rules for every pull
// request here", rule 1).
//
//   node scripts/split/same-program.mjs --prove origin/main     (--list names every file)
//   node scripts/split/same-program.mjs --compare before.js after.js
//
// --prove reads every file that differs between the ref (where this branch
// left it: `git merge-base <ref> HEAD`) and the working tree, untracked files
// included, and sorts each one:
//
//   JavaScript (.js, .mjs, .cjs)  Parsed before and after with acorn. The two
//                                 programs must be the same, node for node.
//                                 A new file must hold no running code (only
//                                 comments); a deleted one must have held none.
//   Declarations (.d.ts)          Allowed: they describe, and never run.
//   Lane lists                    Allowed: scripts/typecheck-ratchet/*.json.
//   Documents                     Allowed: docs/**/*.md.
//   Size limits                   Allowed: tests/size-baseline/**/*.json. A
//                                 comment makes a file longer, so its line
//                                 limit is raised by hand (scripts/size-limits.mjs);
//                                 a number in a test, never running code.
//   Anything else                 Named, and the proof fails. HTML, CSS, other
//                                 JSON, a test fixture: none of these is
//                                 proved, so a reviewer must read them.
//
// What "the same program" means. Both files are parsed into a syntax tree
// (acorn, the same parser the other split tools use), and the trees must match
// exactly once these are set aside:
//   - comments, which never reach the tree: `// @ts-check`, `@type`,
//     `@typedef`, `@param` and every other JSDoc;
//   - parentheses, which never reach the tree either. A parenthesis only ever
//     groups, and the tree already records the grouping: `(a + b) * c` and
//     `a + b * c` are different trees. So the parentheses of a cast,
//     `/** @type {X} */ (expr)`, pass, and parentheses that change what an
//     operator applies to fail. The cases the tree cannot hide are caught too:
//     `(a?.b).c` is not `a?.b.c`, and `('use strict')` is not a directive;
//   - where each node sits (start, end, line), and how a literal was spelled
//     when its value is the same (`'a'` and `"a"`). A template's raw text is
//     compared, since String.raw can read it.
// Everything else counts: every statement in order, every name, operator,
// literal value, `?.`, `async`, `let` against `var`, a directive.
// Automatic semicolons are the parser's, so a comment that holds a line break
// after `return` shows as the different program it is.
//
// What it cannot see: a program that reads its own source text
// (Function.prototype.toString) sees comments; and error line numbers move.
// Neither changes what the app does.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

const JS = /\.(?:m|c)?js$/;
const SKIP = new Set(['start', 'end', 'loc', 'range']);

/* ── Parsing ─────────────────────────────────────────────────── */

function parseAs(src, sourceType) {
  return acorn.parse(src, {
    ecmaVersion: 'latest',
    sourceType,
    locations: true,
    allowHashBang: true,
    preserveParens: false,
  });
}

/* A .mjs file is a module and a .cjs a script. A .js file is read as a script
   (the app's files are browser scripts) unless it only parses as a module;
   before and after are always read the same way. */
function parseBoth(before, after, file) {
  const kinds = /\.mjs$/.test(file) ? ['module'] : /\.cjs$/.test(file) ? ['script'] : ['script', 'module'];
  let lastError = null;
  for (const kind of kinds) {
    let a, b;
    try {
      a = parseAs(before, kind);
    } catch (e) {
      lastError = `the old file does not parse as a ${kind}: ${e.message}`;
      continue;
    }
    try {
      b = parseAs(after, kind);
    } catch (e) {
      lastError = `the new file does not parse as a ${kind}: ${e.message}`;
      continue;
    }
    return { a, b };
  }
  throw new Error(lastError);
}

/* ── The comparison ──────────────────────────────────────────── */

class Different extends Error {}

function where(a, b) {
  const la = a && a.loc ? a.loc.start.line : null;
  const lb = b && b.loc ? b.loc.start.line : null;
  if (la && lb) return `old line ${la}, new line ${lb}`;
  if (la) return `old line ${la}`;
  if (lb) return `new line ${lb}`;
  return 'the top of the file';
}

const show = v =>
  v === undefined
    ? 'nothing'
    : v && typeof v === 'object' && typeof v.type === 'string'
      ? `${/^[AEIOU]/.test(v.type) ? 'an' : 'a'} ${v.type}`
      : typeof v === 'bigint'
        ? `${v}n`
        : JSON.stringify(v);

/* Compare two values from the trees. `near` is the closest node on each side
   that has a line, for the message. */
function same(a, b, at, nearA, nearB) {
  if (a === b) return;
  const fail = what => {
    throw new Different(`${where(nearA, nearB)}: ${at}: ${what}`);
  };
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    if (typeof a === 'number' && typeof b === 'number' && Object.is(a, b)) return;
    fail(`${show(a)} became ${show(b)}`);
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) fail(`${show(a)} became ${show(b)}`);
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i++) {
      same(a[i], b[i], `${at}[${i}]`, a[i] && a[i].loc ? a[i] : nearA, b[i] && b[i].loc ? b[i] : nearB);
    }
    if (a.length !== b.length) throw new LengthDifferent(a, b, at, nearA, nearB);
    return;
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    // Only a regex literal's value is a RegExp, and that value is set aside
    // for its `regex` field. Anything else is compared as text, never skipped.
    if (String(a) !== String(b)) fail(`${String(a)} became ${String(b)}`);
    return;
  }
  const na = a.loc ? a : nearA;
  const nb = b.loc ? b : nearB;
  if (a.type !== b.type) fail(`${show(a)} became ${show(b)}`);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (SKIP.has(k)) continue;
    // A literal's spelling ('a' or "a", 1.0 or 1) is set aside when its value
    // is the same; regex and bigint literals are compared by their own fields.
    if (a.type === 'Literal' && k === 'raw') continue;
    if (a.type === 'Literal' && k === 'value' && (a.regex || b.regex || a.bigint || b.bigint)) continue;
    same(a[k], b[k], a.type ? `${a.type}.${k}` : `${at}.${k}`, na, nb);
  }
}

/* The message when one list is longer than the other: the first item one
   side has and the other does not. */
class LengthDifferent extends Different {
  constructor(a, b, at, nearA, nearB) {
    const n = Math.min(a.length, b.length);
    const side = a.length > b.length ? 'is gone' : 'is new';
    const extra = a.length > b.length ? a[n] : b[n];
    const node = extra && extra.loc ? extra : null;
    const loc =
      side === 'is gone'
        ? node
          ? `old line ${node.loc.start.line}`
          : where(nearA, null)
        : node
          ? `new line ${node.loc.start.line}`
          : where(null, nearB);
    super(`${loc}: ${at}: ${show(extra)} ${side} (${a.length} before, ${b.length} after)`);
  }
}

/**
 * Are `before` and `after` the same program? Returns null when they are, else
 * one sentence naming the first difference. `file` picks how they are parsed
 * (.mjs as a module).
 */
export function compare(before, after, file = 'x.js') {
  let trees;
  try {
    trees = parseBoth(before, after, file);
  } catch (e) {
    return String(e.message);
  }
  try {
    same(trees.a, trees.b, 'Program', trees.a, trees.b);
    return null;
  } catch (e) {
    if (e instanceof Different) return e.message;
    throw e;
  }
}

/** True when `src` has no running code: comments and blank lines only. */
export function noRunningCode(src, file = 'x.js') {
  return compare('', src, file) === null;
}

/* ── Sorting the changed files ───────────────────────────────── */

/** What kind of change a path is: 'js', 'declarations', 'list', 'document', 'size limit' or 'other'. */
export function kindOf(file) {
  const f = file.replace(/\\/g, '/');
  if (/\.d\.(?:m|c)?ts$/.test(f)) return 'declarations';
  if (JS.test(f)) return 'js';
  if (/^scripts\/typecheck-ratchet\/[^/]+\.json$/.test(f)) return 'list';
  if (/^docs\/.+\.md$/.test(f)) return 'document';
  if (/^tests\/size-baseline\/.+\.js\.json$/.test(f)) return 'size limit';
  return 'other';
}

/**
 * Proves a set of changes. `changes`: [{ file, status }] where status is 'A'
 * (added), 'D' (deleted) or 'M' (changed). `read(file, side)` gives the text
 * on 'before' or 'after'. Returns { ok, results: [{ file, kind, problem }] }.
 */
export function proveChanges(changes, read) {
  const results = [];
  for (const { file, status } of [...changes].sort((x, y) => (x.file < y.file ? -1 : 1))) {
    const kind = kindOf(file);
    let problem = null;
    if (kind === 'js') {
      const before = status === 'A' ? '' : read(file, 'before');
      const after = status === 'D' ? '' : read(file, 'after');
      const diff = compare(before, after, file);
      if (diff) {
        problem =
          status === 'A'
            ? `a new file with running code (${diff})`
            : status === 'D'
              ? `a deleted file that held running code (${diff})`
              : `not the same program: ${diff}`;
      }
    } else if (kind === 'other') {
      problem =
        'not JavaScript, a declaration file, a lane list, a document or a size limit, so the proof cannot cover it';
    }
    results.push({ file, status, kind, problem });
  }
  return { ok: results.every(r => !r.problem), results };
}

/* ── Git ─────────────────────────────────────────────────────── */

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
}

/** The changes between `ref` (where HEAD left it) and the working tree in `cwd`. */
export function changesSince(cwd, ref) {
  const base = git(cwd, ['merge-base', ref, 'HEAD']).trim();
  const changes = [];
  const out = git(cwd, ['diff', '--name-status', '--no-renames', '-z', base]).split('\0');
  for (let i = 0; i + 1 < out.length; i += 2) {
    const status = out[i].charAt(0);
    if (!status) break;
    changes.push({ file: out[i + 1], status: status === 'A' || status === 'D' ? status : 'M' });
  }
  for (const file of git(cwd, ['ls-files', '--others', '--exclude-standard', '-z']).split('\0')) {
    if (file) changes.push({ file, status: 'A' });
  }
  const read = (file, side) =>
    side === 'before' ? git(cwd, ['show', `${base}:${file}`]) : fs.readFileSync(path.join(cwd, file), 'utf8');
  return { base, changes, read };
}

export function prove(cwd, ref) {
  const { base, changes, read } = changesSince(cwd, ref);
  return { base, ...proveChanges(changes, read) };
}

/* ── Command line ───────────────────────────────────────────── */

const LABEL = {
  js: 'same program',
  declarations: 'declarations',
  list: 'lane list',
  document: 'document',
  'size limit': 'size limit',
};

function main(args) {
  if (args[0] === '--compare' && args.length === 3) {
    const diff = compare(fs.readFileSync(args[1], 'utf8'), fs.readFileSync(args[2], 'utf8'), args[2]);
    if (diff) {
      console.error(`NOT PROVED: ${diff}`);
      return 1;
    }
    console.log(`PROVED: ${args[2]} is the same program as ${args[1]}.`);
    return 0;
  }
  if (args[0] !== '--prove' || !args[1]) {
    console.error(
      'usage: node scripts/split/same-program.mjs --prove <git ref> [--list]\n' +
        '       node scripts/split/same-program.mjs --compare <before.js> <after.js>',
    );
    return 2;
  }
  const cwd = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
  const r = prove(cwd, args[1]);
  const short = r.base.slice(0, 8);
  if (!r.results.length) {
    console.log(`PROVED: nothing differs from ${args[1]} (${short}).`);
    return 0;
  }
  const all = args.includes('--list');
  for (const x of r.results) {
    if (x.problem) console.log(`  FAIL  ${x.file}: ${x.problem}`);
    else if (all || x.kind === 'js') {
      console.log(
        `  ok    ${x.file} (${x.status === 'A' && x.kind === 'js' ? 'new, no running code' : LABEL[x.kind]})`,
      );
    }
  }
  const bad = r.results.filter(x => x.problem).length;
  const js = r.results.filter(x => x.kind === 'js' && !x.problem).length;
  const count = kind => r.results.filter(x => x.kind === kind).length;
  console.log(
    `  (${count('declarations')} declaration files, ${count('list')} lane lists, ${count('document')} documents, ${count('size limit')} size limits` +
      (all ? ')' : '; --list names them)'),
  );
  if (bad) {
    console.error(`NOT PROVED: ${bad} of ${r.results.length} changed files against ${args[1]} (${short}).`);
    return 1;
  }
  console.log(
    `PROVED: ${r.results.length} changed files against ${args[1]} (${short}); ` +
      `${js} JavaScript files are the same program.`,
  );
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (e) {
    console.error('NOT PROVED / stopped: ' + (e && e.message ? e.message : e));
    process.exit(1);
  }
}
