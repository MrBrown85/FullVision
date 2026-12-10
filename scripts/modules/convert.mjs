#!/usr/bin/env node
// scripts/modules/convert.mjs: turns classic app files into modules, as the pilot (#2541) turned shared/html.js
// and teacher/dash-bulletins-strip.js (docs/plans/es-modules-plan.md, slice 3).
//
//   node scripts/modules/convert.mjs shared/a.js shared/b.js [--dry]
//   node scripts/modules/convert.mjs --prove origin/main shared/a.js shared/b.js
//
// For each file it:
//   1. exports every global the file offers (its top-level names, and `window.X = …` as `export const X = …`);
//   2. imports what it reads from files that are already modules (or become modules in the same run);
//   3. adds the bridge (`window.X = X`, or `Object.assign(window, { a, b })`) for the classic files;
//   4. points the file's types/globals/ declaration at the module's own types;
//   5. swaps `<script defer src>` for `<script type="module" src>` on every page, in place;
//   6. turns `load('file')` into `await loadModule('file')` in tests/setup.js and tests/setup-mobile.js.
// The body is never retyped. It refuses a file it cannot convert safely, and writes nothing when any file is
// refused: a name another file sets again (it needs a setter, The Bridge, rule 2), a name the file sets again that
// another file reads (it needs a getter), `this` at the top level, `this` or `arguments` in sloppy code, a tag that
// is not plain `defer`, a file another app file names (an on-demand loader), an import from a module that a page
// loads after the file. Then it lists the tests and tools that read the file some other way (readers.mjs).
//
// --prove REF: each file at REF was classic and is now a module whose statements are the old ones in order (with
// `export` added, `window.X = e` become `export const X = e`), plus import lines and bridge lines only; its exports
// are exactly its old globals (less what it still sets on window from inside a function); the bridge covers every
// name a classic file reads; each import is a module's bridged name the file read before; each page's tags are
// the same but for the swapped ones; the declaration file and tests/setup*.js follow.
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as walk from 'acorn-walk';
import { listsFile } from '../split/plain.mjs';
import { SETUPS, bridgeOf, diskRepo, dtsOf, gitRepo, importPath, isAppFile, overlay, study } from './repo.mjs';
import { readerReport, testWords } from './readers.mjs';
import { declarationText } from './declarations.mjs';
import { proveFiles } from './prove.mjs';

/* ── What one file offers ───────────────────────────────────── */

/** Exports, bridge and refusals for one classic file, from its own text and every other app file. */
function offerPlan(S, info, words) {
  const blockers = [];
  const notes = [];
  const others = [...S.files.values()].filter(f => f.rel !== info.rel);
  const asWindow = info.windowSets.filter(s => s.statement && !isOldBridge(info, s));
  for (const s of info.windowSets.filter(s => !s.statement)) {
    if (info.top.has(s.name) || asWindow.some(w => w.name === s.name))
      blockers.push(`sets window.${s.name} inside a function as well as at the top level`);
  }
  for (const s of asWindow) {
    if (info.top.has(s.name)) blockers.push(`declares ${s.name} and sets window.${s.name} to something else`);
    if (s.node.right.type === 'AssignmentExpression') blockers.push(`sets window.${s.name} in a chain`);
  }
  const exported = [...info.top.keys(), ...asWindow.map(s => s.name)];
  const bridge = [];
  for (const name of exported) {
    const setters = others.filter(f => f.writes.has(name) || f.windowSets.some(s => s.name === name));
    const declarers = others.filter(f => !f.module && f.top.has(name));
    if (setters.length)
      blockers.push(`${name} is set again by ${list(setters)}: it needs a setter (plan, The Bridge, rule 2)`);
    if (declarers.length) blockers.push(`${name} is also declared by ${list(declarers)}`);
    const readers = others.filter(f => f.reads.has(name) && !f.top.has(name));
    if (info.reassigned.has(name)) {
      if (readers.length || words.has(name))
        blockers.push(
          `${name} is set again by this file and read by ${list(readers) || 'a test'}: ` +
            'a copy on window would go stale; it needs a getter (plan, The Bridge, rule 2)',
        );
      else notes.push(`${name} is set again by this file and read nowhere else: exported, not on the bridge`);
      continue;
    }
    if (!isOldBridgeName(info, name)) bridge.push(name);
  }
  return { exported, bridge, asWindow, blockers, notes };
}

const list = files => files.map(f => f.rel).join(', ');

/* A `window.X = X;` line a classic file already has for its own top-level X (shared/constants.js): kept. */
const isOldBridge = (info, s) =>
  info.top.has(s.name) && s.node.right.type === 'Identifier' && s.node.right.name === s.name;
const isOldBridgeName = (info, name) => info.windowSets.some(s => s.name === name && isOldBridge(info, s));

/* ── What would break in a module ───────────────────────────── */

const FUNCTION = /^(FunctionDeclaration|FunctionExpression)$/;
const strictBody = body => body.some(st => st.directive === 'use strict');

/** `this` at the top level is undefined in a module; `this` and `arguments` change meaning in code that was sloppy. */
function strictProblems(info) {
  const out = new Set();
  const strictAt = anc =>
    strictBody(info.ast.body) ||
    anc.some(n => n.type === 'ClassBody' || (FUNCTION.test(n.type) && n.body.body && strictBody(n.body.body)));
  const look = (word, anc) => {
    const fn = [...anc].reverse().find(n => FUNCTION.test(n.type));
    if (!fn && word === 'this') out.add('uses this at the top level, which a module leaves undefined');
    else if (fn && !strictAt(anc)) out.add(`uses ${word} in code that is not strict; a module is`);
  };
  walk.ancestor(info.ast, {
    ThisExpression: (n, _s, anc) => look('this', anc),
    Identifier: (n, _s, anc) => n.name === 'arguments' && look('arguments', anc),
  });
  return [...out];
}

/** The pages that load a file by a tag, and why a tag cannot simply become a module tag. */
function tagPlan(S, rel) {
  const blockers = [];
  const pages = S.pages.filter(p => p.tags.some(t => t.path === rel));
  if (!pages.length) blockers.push('no page loads it by a tag');
  for (const p of pages)
    for (const t of p.tags.filter(t => t.path === rel)) {
      const attrs = Object.keys(t.attrs).sort().join(' ');
      if (attrs !== 'defer src' || t.content.trim())
        blockers.push(`${p.rel} loads it with ${attrs || 'no attributes'}, not plain defer`);
    }
  for (const f of S.files.values())
    if (f.rel !== rel && listsFile(f.rel, f.src, rel))
      blockers.push(`${f.rel} names it (it may load it on demand, which needs type=module there)`);
  return { pages, blockers };
}

/* ── Imports ─────────────────────────────────────────────────── */

/** name → the module that bridges it: the modules already in the repo, and the files this run converts. */
function providers(S, converting) {
  const out = new Map();
  for (const f of S.files.values()) if (f.module) for (const n of bridgeOf(f)) out.set(n, f.rel);
  for (const p of converting) for (const n of p.bridge) out.set(n, p.rel);
  return out;
}

function importPlan(S, info, pages, from) {
  const imports = new Map();
  const blockers = [];
  for (const name of [...info.bare].sort()) {
    const mod = from.get(name);
    if (!mod || mod === info.rel || info.top.has(name)) continue;
    if (info.writes.has(name)) blockers.push(`sets ${name}, which ${mod} owns: an import cannot be set`);
    for (const p of pages) {
      const at = file => p.tags.findIndex(t => t.path === file);
      if (at(mod) < 0 || at(mod) > at(info.rel))
        blockers.push(`reads ${name} from ${mod}, which ${p.rel} does not load before it`);
    }
    imports.set(mod, [...(imports.get(mod) || []), name]);
  }
  for (const name of info.writes) {
    const owner = [...S.files.values()].find(f => f.rel !== info.rel && f.offers.has(name));
    if (!owner && !from.has(name)) blockers.push(`sets ${name}, which no file declares: an error in a module`);
  }
  return { imports, blockers };
}

/* ── The new text ───────────────────────────────────────────── */

/** Splices: [{ at, end, text, rank }], applied in order of position, then rank. */
function splice(src, edits) {
  let out = '';
  let cursor = 0;
  for (const e of [...edits].sort((a, b) => a.at - b.at || (a.rank ?? 1) - (b.rank ?? 1))) {
    if (e.at < cursor) throw new Error('two edits overlap');
    out += src.slice(cursor, e.at) + e.text;
    cursor = e.end ?? e.at;
  }
  return out + src.slice(cursor);
}

const lineStart = (src, pos) => src.lastIndexOf('\n', pos - 1) + 1;
const lineEnd = (src, pos) => (src.indexOf('\n', pos) < 0 ? src.length : src.indexOf('\n', pos));

/** Where the import lines go: before the first statement, or before the doc comment right above it. */
function importAt(info) {
  const first = info.ast.body.find(st => !st.directive);
  const doc = info.comments.find(
    c =>
      c.type === 'Block' &&
      c.value.startsWith('*') &&
      c.end <= first.start &&
      !info.src.slice(c.end, first.start).trim(),
  );
  return lineStart(info.src, doc ? doc.start : first.start);
}

export function moduleText(info, plan) {
  const { src, ast } = info;
  const edits = [];
  for (const st of ast.body)
    if (/^(VariableDeclaration|FunctionDeclaration|ClassDeclaration)$/.test(st.type))
      edits.push({ at: st.start, text: 'export ', rank: 1 });
  for (const s of plan.asWindow) {
    const cast = /\/\*\*\s*@type\s*\{any\}\s*\*\/\s*$/.exec(src.slice(0, s.statement.start));
    edits.push({
      at: cast ? cast.index : s.statement.start,
      end: s.node.right.start,
      text: `export const ${s.name} = `,
    });
  }
  if (plan.imports.size) {
    const lines = [...plan.imports].map(
      ([mod, names]) => `import { ${names.join(', ')} } from '${importPath(info.rel, mod)}';`,
    );
    edits.push({ at: importAt(info), text: lines.join('\n') + '\n\n', rank: 0 });
  }
  if (plan.bridge.length) {
    const bridged = new Set(plan.bridge);
    const last = ast.body.filter(st => declaredBy(st).some(n => bridged.has(n))).pop();
    const single = plan.bridge.length === 1 && plan.asWindow.some(s => s.name === plan.bridge[0]);
    const text = single
      ? `\n\nwindow.${plan.bridge[0]} = ${plan.bridge[0]}; // bridge until the classic files that read it import it`
      : '\n\n// The bridge: the classic files read these as globals until each imports them.\n' +
        `Object.assign(window, { ${plan.bridge.join(', ')} });`;
    edits.push({ at: lineEnd(src, last.end), text });
  }
  return splice(src, edits);
}

function declaredBy(st) {
  if (st.type === 'FunctionDeclaration' || st.type === 'ClassDeclaration') return [st.id.name];
  if (st.type === 'VariableDeclaration') return st.declarations.flatMap(d => (d.id.name ? [d.id.name] : []));
  const e = st.type === 'ExpressionStatement' && st.expression;
  return e && e.type === 'AssignmentExpression' && e.left.property ? [e.left.property.name] : [];
}

/** The page with the file's tags swapped from defer to type="module", in place. */
export function pageText(page, rels) {
  const edits = page.tags
    .filter(t => rels.includes(t.path))
    .map(t => {
      const open = page.html.slice(t.start, page.html.indexOf('>', t.start) + 1);
      return { at: t.start, end: t.start + open.length, text: open.replace(/\sdefer(?=[\s>])/i, ' type="module"') };
    });
  return splice(page.html, edits);
}

export function setupText(text, rels) {
  let out = text;
  for (const rel of rels) out = out.split(`\nload('${rel}');`).join(`\nawait loadModule('${rel}');`);
  return out;
}

/* ── The run ────────────────────────────────────────────────── */

/** Plans every file and, when none is refused, the new text of every file it changes. */
export function convert(repo, rels) {
  const S = study(repo);
  const words = testWords(repo);
  const plans = rels.map(rel => {
    const info = S.files.get(rel);
    if (!info) return { rel, blockers: [isAppFile(rel) ? 'no such file' : 'not an app file'], bridge: [] };
    if (info.module) return { rel, blockers: ['is a module already'], bridge: [] };
    const offer = offerPlan(S, info, words);
    const tags = tagPlan(S, rel);
    const blockers = [...offer.blockers, ...strictProblems(info), ...tags.blockers];
    if (!offer.exported.length)
      blockers.push('exports nothing: it sets its globals from inside a function, so it would stay a classic script');
    return { rel, info, ...offer, pages: tags.pages, blockers };
  });
  /* Imports last. A file refused stays classic, so the files that would import from it read the global: go round
     until no more are refused. */
  for (let more = true; more;) {
    more = false;
    const from = providers(
      S,
      plans.filter(p => !p.blockers.length),
    );
    for (const p of plans.filter(p => !p.blockers.length)) {
      const imp = importPlan(S, p.info, p.pages, from);
      p.imports = imp.imports;
      p.blockers = imp.blockers;
      more ||= imp.blockers.length > 0;
    }
  }
  const ok = plans.every(p => !p.blockers.length);
  const edits = new Map();
  if (ok) {
    for (const p of plans) {
      edits.set(p.rel, moduleText(p.info, p));
      edits.set(dtsOf(p.rel), declarationText(p.rel, repo.read(dtsOf(p.rel)), p.bridge));
    }
    for (const page of S.pages.filter(pg => pg.tags.some(t => rels.includes(t.path))))
      edits.set(page.rel, pageText(page, rels));
    for (const s of SETUPS) {
      const text = repo.read(s);
      if (text !== null && setupText(text, rels) !== text) edits.set(s, setupText(text, rels));
    }
  }
  return { ok, plans, edits, readers: readerReport(repo, rels, [...edits.keys()]) };
}

/* ── Command line ───────────────────────────────────────────── */

function report(r) {
  const out = [];
  for (const p of r.plans) {
    out.push(p.blockers.length ? `REFUSED ${p.rel}:\n  ${p.blockers.join('\n  ')}` : `${p.rel}:`);
    if (p.blockers.length) continue;
    out.push(`  exports (${p.exported.length}): ${p.exported.join(', ')}`);
    out.push(`  on the bridge (${p.bridge.length}): ${p.bridge.join(', ') || 'nothing'}`);
    for (const [mod, names] of p.imports) out.push(`  imports from ${mod}: ${names.join(', ')}`);
    for (const n of p.notes) out.push(`  note: ${n}`);
    out.push(`  tags swapped on: ${p.pages.map(pg => pg.rel).join(', ')}`);
  }
  if (r.readers.length)
    out.push('\nNEEDS A LOOK: tests and tools that read these files another way:\n  ' + r.readers.join('\n  '));
  return out.join('\n');
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const args = process.argv.slice(2);
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const ref = args.includes('--prove') ? args[args.indexOf('--prove') + 1] : null;
  const rels = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--prove');
  if (!rels.length) {
    console.error('usage: node scripts/modules/convert.mjs FILE… [--dry] | --prove REF FILE…');
    process.exit(2);
  }
  if (ref) {
    const r = proveFiles(gitRepo(root, ref), diskRepo(root), rels);
    (r.ok ? console.log : console.error)(r.lines.join('\n'));
    process.exit(r.ok ? 0 : 1);
  }
  const repo = diskRepo(root);
  const r = convert(repo, rels);
  console.log(report(r));
  if (!r.ok) {
    console.error('\nNothing written: every file must convert, or none does.');
    process.exit(1);
  }
  const proof = proveFiles(repo, overlay(repo, r.edits), rels);
  console.log('\n' + proof.lines.join('\n'));
  if (!proof.ok) {
    console.error('\nNothing written: the result does not prove.');
    process.exit(1);
  }
  if (!args.includes('--dry')) {
    for (const [rel, text] of r.edits) fs.writeFileSync(path.join(root, rel), text);
    execFileSync('npx', ['prettier', '--write', '--log-level', 'warn', ...r.edits.keys()], {
      cwd: root,
      stdio: 'inherit',
    });
    console.log(`\nWritten (${r.edits.size} files) and formatted. Commit, then run --prove with the commit before it.`);
  }
}
