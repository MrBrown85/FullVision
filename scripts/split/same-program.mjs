#!/usr/bin/env node
// scripts/split/same-program.mjs — proves a type-check pull request changed no
// running code (docs/plans/typecheck-rest-plan.md, "Rules for every pull
// request here", rules 1 and 4).
//
//   node scripts/split/same-program.mjs --prove origin/main [--head <commit>] [--list]
//   node scripts/split/same-program.mjs --compare before.js after.js
//
// --prove proves a commit: HEAD, or --head. Each file that differs between
// where the commit left the ref (`git merge-base <ref> <commit>`) and the
// commit is read from git, never from disk, so what it proves is exactly what
// the commit holds; anything not committed is not part of the proof (it says
// so in one line). Each file is sorted:
//
//   JavaScript (.js, .mjs, .cjs)  Parsed before and after with acorn. The two
//                                 programs must be the same, node for node.
//                                 A new file must hold no running code (only
//                                 comments); a deleted one must have held none.
//   Declarations (types/**/*.d.ts) Allowed: they describe, and never run.
//   Lane lists                    scripts/typecheck-ratchet/*.json. Allowed
//                                 when a list only loses entries. A new list,
//                                 or a deleted one that still named files, fails.
//   Documents                     Allowed: docs/**/*.md.
//   Size limits                   tests/size-baseline/**/*.js.json. Allowed
//                                 when its .js file is in the same change and
//                                 proved the same program, and each changed
//                                 number is what scripts/size-limits.mjs
//                                 measures for that file now (a new limit file:
//                                 all of it). A comment makes a file longer, so
//                                 its limit goes up by hand.
//   sw.js, shared/constants.js    Fail. The build reads them as text (below).
//   Symbolic links, submodules    Fail: git's mode 120000 or 160000.
//   Anything else                 Named, and the proof fails. HTML, CSS, other
//                                 JSON, a test fixture: none of these is
//                                 proved, so a reviewer must read them.
//
// And rule 4, no silencing, counted over the whole file so a line moved or
// reformatted does not count: in any changed .js or .d.ts file, more
// @ts-nocheck, @ts-ignore or @ts-expect-error (in any case) fails; in a .js
// file, more `@type {any}` (or `{*}`, `{?}`, `{Object}`, `{?any}`, `{(any)}`,
// `{any=}`) fails, more `@typedef` of any with no `@property` fails, and a
// `// @ts-check` first line taken away fails.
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
// Script or module. The trees are compared in every way the old file parses:
// a .js file that parses as a script must still parse as a script, with the
// same tree, and if it also parses as a module, as a module too. So `<!--`
// and `-->`, which are comments in a script and operators in a module, cannot
// slip a change past one reading. A .mjs file is read as a module and a .cjs as
// a script. A new .js file must parse both ways, with nothing in either.
//
// What it cannot see: a program that reads its own source text
// (Function.prototype.toString) sees comments; error line numbers move; and
// the build reads some files as text: scripts/build.sh rewrites sw.js with sed,
// scripts/sw-precache.mjs and scripts/sw-fingerprints.mjs list and hash the
// files the pages load (a comment changes a hash, so a file is fetched again;
// nothing runs differently), and scripts/build-help.mjs reads
// KEYBOARD_SHORTCUTS out of shared/constants.js. That is why a change to sw.js
// or shared/constants.js fails here.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import { FILE_LIMIT, lineCount, longFunctions } from '../size-limits.mjs';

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

const kindsFor = file => (/\.mjs$/.test(file) ? ['module'] : /\.cjs$/.test(file) ? ['script'] : ['script', 'module']);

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
 * one sentence naming the first difference. `file` picks how they are parsed:
 * every way the old file parses (see "Script or module" above).
 */
export function compare(before, after, file = 'x.js') {
  const kinds = kindsFor(file);
  const old = {};
  const why = [];
  for (const kind of kinds) {
    try {
      old[kind] = parseAs(before, kind);
    } catch (e) {
      why.push(`as a ${kind}: ${e.message}`);
    }
  }
  const modes = kinds.filter(k => old[k]);
  if (!modes.length) return `the old file does not parse (${why.join('; ')})`;
  for (const kind of modes) {
    let now;
    try {
      now = parseAs(after, kind);
    } catch (e) {
      return `the new file does not parse as a ${kind}, as the old one did: ${e.message}`;
    }
    try {
      same(old[kind], now, 'Program', old[kind], now);
    } catch (e) {
      if (!(e instanceof Different)) throw e;
      return modes.length > 1 ? `read as a ${kind}, ${e.message}` : e.message;
    }
  }
  return null;
}

/** True when `src` has no running code: comments and blank lines only. */
export function noRunningCode(src, file = 'x.js') {
  return compare('', src, file) === null;
}

/* ── Rule 4: no silencing ────────────────────────────────────── */

/* Each silencing form, counted in the whole file. The proof fails when a
   count goes up, so a line moved or reformatted is not "added", and one taken
   away elsewhere cannot pay for one put in. */
// @ts-nocheck, @ts-ignore, @ts-expect-error, in any case (TypeScript reads them so).
const SILENCE = /@ts-(?:nocheck|ignore|expect-error)\b/gi;
// A type JSDoc reads as any: any, *, ?, Object (capital O; `object` is a real
// type), with or without ?, = or brackets: {any}, { any }, {?any}, {(any)}, {any=}.
const ANY = String.raw`\{\s*\(?\s*\??\s*(?:any|\*|\?|Object)\s*=?\s*\)?\s*\}`;
const ANY_TYPE = new RegExp(String.raw`@type\s*` + ANY, 'g');
const ANY_TYPEDEF = new RegExp(String.raw`@typedef\s*` + ANY);
const firstLine = src => (src || '').split('\n', 1)[0].replace(/^﻿/, '').trim();
const countOf = (re, src) => ((src || '').match(re) || []).length;
// A typedef of any with no @property under it: a name for any. One with
// @property lines (`@typedef {Object} Thing` and its fields) is a real type.
const bareTypedefs = src =>
  ((src || '').match(/\/\*\*[\s\S]*?\*\//g) || []).filter(
    block => ANY_TYPEDEF.test(block) && !/@prop(?:erty)?\b/.test(block),
  ).length;

/** Rule 4's problems with one changed .js or .d.ts file, or null. */
export function silencing(file, before, after) {
  const was = countOf(SILENCE, before);
  const now = countOf(SILENCE, after);
  if (now > was) return `@ts-nocheck, @ts-ignore or @ts-expect-error goes from ${was} to ${now} (rule 4: no silencing)`;
  if (!JS.test(file)) return null;
  if (before && firstLine(before) === '// @ts-check' && firstLine(after) !== '// @ts-check')
    return 'takes away its // @ts-check line';
  const anyWas = countOf(ANY_TYPE, before);
  const anyNow = countOf(ANY_TYPE, after);
  if (anyNow > anyWas) return `casts or types of any go from ${anyWas} to ${anyNow} (rule 4: no silencing)`;
  const defWas = bareTypedefs(before);
  const defNow = bareTypedefs(after);
  if (defNow > defWas)
    return `@typedef of any with no @property goes from ${defWas} to ${defNow} (rule 4: no silencing)`;
  return null;
}

/* ── Lane lists and size limits ──────────────────────────────── */

function entriesOf(text) {
  if (text === null) return null;
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const list = parsed && parsed.notYetChecked;
  return Array.isArray(list) && list.every(x => typeof x === 'string') ? list : undefined;
}

/** A lane list may only lose entries. Returns the problem, or null. */
export function listProblem(before, after) {
  const was = entriesOf(before);
  const now = entriesOf(after);
  if (was === undefined || now === undefined) return 'not a list: it must hold "notYetChecked", a list of paths';
  if (was === null) return 'a new lane list (the lists only shrink)';
  if (now === null) return was.length ? `a deleted lane list that still named ${was.length} files` : null;
  const gained = now.filter(f => !was.includes(f));
  return gained.length ? `gains ${gained.join(', ')} (the lists only shrink)` : null;
}

/* What scripts/size-limits.mjs measures for one file: its line count when over
   the limit, and each function over the limit, as a baseline file holds them. */
function measured(source) {
  const one = {};
  const lines = lineCount(source);
  if (lines > FILE_LIMIT) one.lines = lines;
  const long = longFunctions(source);
  const names = Object.keys(long).sort();
  if (names.length) one.functions = Object.fromEntries(names.map(n => [n, long[n].lines]));
  return one;
}

const sortedJson = o =>
  JSON.stringify(o, (k, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v,
  );

/**
 * A size limit may change only to what its file measures now, and only when
 * that file is proved the same program in this change. `source` is the .js
 * file's text after, or null when it is not a proved part of this change. A
 * new limit (a function past its limit for the first time, because of the
 * comments added) must hold exactly what the file measures.
 */
export function sizeProblem(file, before, after, source) {
  const src = file.replace(/^tests\/size-baseline\//, '').replace(/\.json$/, '');
  if (after === null) return 'a size limit taken away';
  if (source === null) return `${src} is not in this change, proved the same program`;
  if (before === null) {
    let now;
    try {
      now = JSON.parse(after);
    } catch {
      return 'not JSON';
    }
    const want = measured(source);
    return sortedJson(now) === sortedJson(want)
      ? null
      : `a new size limit must hold what ${src} measures now, ${JSON.stringify(want)}`;
  }
  let was, now;
  try {
    was = JSON.parse(before);
    now = JSON.parse(after);
  } catch {
    return 'not JSON';
  }
  const keys = o => Object.keys(o || {}).filter(k => k !== 'lines' && k !== 'functions');
  if (JSON.stringify(keys(was)) !== JSON.stringify(keys(now)) || keys(now).some(k => was[k] !== now[k]))
    return 'changes more than "lines" and "functions"';
  if (was.lines !== now.lines && now.lines !== lineCount(source))
    return `"lines" is ${now.lines}, but ${src} has ${lineCount(source)}`;
  const long = longFunctions(source);
  const wasFns = was.functions || {};
  const nowFns = now.functions || {};
  for (const name of new Set([...Object.keys(wasFns), ...Object.keys(nowFns)])) {
    if (wasFns[name] === nowFns[name]) continue;
    const measured = long[name] ? long[name].lines : undefined;
    if (nowFns[name] !== measured)
      return `"${name}" is ${nowFns[name] === undefined ? 'gone' : nowFns[name]}, but measures ${measured === undefined ? 'within the limit' : measured}`;
  }
  return null;
}

/* ── Sorting the changed files ───────────────────────────────── */

const PROTECTED = {
  'sw.js': 'the build rewrites sw.js as text (scripts/build.sh, scripts/sw-precache.mjs, scripts/sw-fingerprints.mjs)',
  'shared/constants.js': 'scripts/build-help.mjs reads KEYBOARD_SHORTCUTS out of shared/constants.js as text',
};

/** What kind of change a path is: 'js', 'declarations', 'list', 'document', 'size limit', 'protected' or 'other'. */
export function kindOf(file) {
  const f = file.replace(/\\/g, '/');
  if (PROTECTED[f]) return 'protected';
  if (/^types\/.+\.d\.ts$/.test(f)) return 'declarations';
  if (/\.d\.(?:m|c)?ts$/.test(f)) return 'other';
  if (JS.test(f)) return 'js';
  if (/^scripts\/typecheck-ratchet\/[^/]+\.json$/.test(f)) return 'list';
  if (/^docs\/.+\.md$/.test(f)) return 'document';
  if (/^tests\/size-baseline\/.+\.js\.json$/.test(f)) return 'size limit';
  return 'other';
}

/**
 * Proves a set of changes. `changes`: [{ file, status, special? }] where
 * status is 'A' (added), 'D' (deleted) or 'M' (changed), and `special` names a
 * symbolic link or submodule. `read(file, side)` gives the text on 'before' or
 * 'after'. Returns { ok, results: [{ file, status, kind, problem }] }.
 */
export function proveChanges(changes, read) {
  const sorted = [...changes].sort((x, y) => (x.file < y.file ? -1 : 1));
  const text = (c, side) => (c.status === (side === 'before' ? 'A' : 'D') ? null : read(c.file, side));
  const results = sorted.map(c => {
    const kind = kindOf(c.file);
    let problem = null;
    if (c.special) problem = `${c.special}, which the proof does not read`;
    else if (kind === 'protected') problem = `changed, and ${PROTECTED[c.file]}: a comment there can change the build`;
    else if (kind === 'js') {
      const before = text(c, 'before');
      const after = text(c, 'after');
      const diff = compare(before ?? '', after ?? '', c.file);
      if (diff) {
        problem =
          c.status === 'A'
            ? `a new file with running code (${diff})`
            : c.status === 'D'
              ? `a deleted file that held running code (${diff})`
              : `not the same program: ${diff}`;
      } else problem = silencing(c.file, before, after);
    } else if (kind === 'declarations') problem = silencing(c.file, text(c, 'before'), text(c, 'after'));
    else if (kind === 'list') problem = listProblem(text(c, 'before'), text(c, 'after'));
    else if (kind === 'other')
      problem =
        'not JavaScript, a declaration file under types/, a lane list, a document or a size limit, so the proof cannot cover it';
    return { file: c.file, status: c.status, kind, problem };
  });
  // Size limits last: each follows a .js file proved above.
  for (const r of results) {
    if (r.kind !== 'size limit') continue;
    const c = sorted.find(x => x.file === r.file);
    if (c.special) {
      r.problem = `${c.special}, which the proof does not read`;
      continue;
    }
    const src = r.file.replace(/^tests\/size-baseline\//, '').replace(/\.json$/, '');
    const proved = results.find(x => x.file === src && x.kind === 'js' && !x.problem && x.status !== 'D');
    r.problem = sizeProblem(r.file, text(c, 'before'), text(c, 'after'), proved ? read(src, 'after') : null);
  }
  return { ok: results.every(r => !r.problem), results };
}

/* ── Git ─────────────────────────────────────────────────────── */

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
}

const SPECIAL = { 120000: 'a symbolic link', 160000: 'a submodule' };

/**
 * The changes between where `head` left `ref` and `head`, read from git. The
 * working tree is never read, so what is not committed is not proved; `dirty`
 * says whether there is any.
 */
export function changesSince(cwd, ref, head = 'HEAD') {
  const dirty = git(cwd, ['status', '--porcelain']).trim() !== '';
  const tip = git(cwd, ['rev-parse', '--verify', head + '^{commit}']).trim();
  const base = git(cwd, ['merge-base', ref, tip]).trim();
  const changes = [];
  const out = git(cwd, ['diff', '--raw', '--no-renames', '-z', base, tip]).split('\0');
  for (let i = 0; i + 1 < out.length; i += 2) {
    const meta = out[i].replace(/^:/, '').split(' ');
    if (meta.length < 5) break;
    const status = meta[4].charAt(0);
    const special = SPECIAL[meta[0]] || SPECIAL[meta[1]] || null;
    changes.push({ file: out[i + 1], status: status === 'A' || status === 'D' ? status : 'M', special });
  }
  const read = (file, side) => git(cwd, ['show', `${side === 'before' ? base : tip}:${file}`]);
  return { base, tip, dirty, changes, read };
}

export function prove(cwd, ref, head = 'HEAD') {
  const { base, tip, dirty, changes, read } = changesSince(cwd, ref, head);
  return { base, tip, dirty, ...proveChanges(changes, read) };
}

/* ── Command line ───────────────────────────────────────────── */

const LABEL = {
  js: 'same program',
  declarations: 'declarations',
  list: 'lane list, only shrinks',
  document: 'document',
  'size limit': 'size limit, as measured',
};

function main(args) {
  if (args[0] === '--compare' && args.length === 3) {
    const read = f => fs.readFileSync(f, 'utf8');
    const diff = compare(read(args[1]), read(args[2]), args[2]);
    if (diff) {
      console.error(`NOT PROVED: ${diff}`);
      return 1;
    }
    console.log(`PROVED: ${args[2]} is the same program as ${args[1]}.`);
    return 0;
  }
  const opt = flag => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
  if (args[0] !== '--prove' || !args[1] || (args.includes('--head') && !opt('--head'))) {
    console.error(
      'usage: node scripts/split/same-program.mjs --prove <git ref> [--head <commit>] [--list]\n' +
        '       node scripts/split/same-program.mjs --compare <before.js> <after.js>',
    );
    return 2;
  }
  const cwd = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
  const r = prove(cwd, args[1], opt('--head') || 'HEAD');
  const at = `${args[1]} (${r.base.slice(0, 8)}) and ${r.tip.slice(0, 8)}`;
  if (r.dirty) console.log(`  (The working tree has changes not committed; they are not part of this proof.)`);
  if (!r.results.length) {
    console.log(`PROVED: nothing differs between ${at}.`);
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
    `  (${count('declarations')} declaration files, ${count('list')} lane lists, ${count('document')} documents, ` +
      `${count('size limit')} size limits` +
      (all ? ')' : '; --list names them)'),
  );
  if (bad) {
    console.error(`NOT PROVED: ${bad} of ${r.results.length} changed files between ${at}.`);
    return 1;
  }
  console.log(`PROVED: ${r.results.length} changed files between ${at}; ${js} JavaScript files are the same program.`);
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
