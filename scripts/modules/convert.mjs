#!/usr/bin/env node
// scripts/modules/convert.mjs: turns classic app files into modules, as the pilot (#2541) turned shared/html.ts
// and teacher/dash-bulletins-strip.ts (docs/plans/es-modules-plan.md, slice 3).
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
import { DIRS } from '../typecheck-ratchet.mjs';
import {
  ROUTER,
  ROUTER_IMPORTS,
  SETUPS,
  bridgeOf,
  diskRepo,
  dtsOf,
  gitRepo,
  importPath,
  isAppFile,
  overlay,
  sharedOf,
  study,
} from './repo.mjs';
import { readerReport, testSets, testWords } from './readers.mjs';
import { declarationText, declaredNames, withoutNames } from './declarations.mjs';
import { proveFiles } from './prove.mjs';
import {
  closureEdits,
  closureExports,
  lateOn,
  loaderEntries,
  loaderPages,
  markEdit,
  offersNothing,
  readsOwn,
  seamProblem,
  sharedProblem,
  sharedText,
  topFunction,
} from './rules.mjs';

/* ── Refusal codes ──────────────────────────────────────────── */

/** Every refusal has a stable code, so --survey can count them and the loop can see which blocks the most files. */
export const CODES = {
  GLOBAL_SET_IN_FUNCTION:
    'sets its globals inside a function and exports nothing (rule OFFERS_NOTHING now makes it a module)',
  WINDOW_SET_SHAPE: 'sets a window name twice, in a chain, or over a name it declares',
  NAME_REASSIGNED_ELSEWHERE: 'another file sets one of its names again: it needs a setter',
  NAME_DECLARED_ELSEWHERE: 'another classic file declares one of its names too',
  NAME_REASSIGNED_HERE: 'it sets one of its names again and another file reads it: it needs a getter',
  NOT_STRICT: 'uses this or arguments in a way a module changes',
  NO_TAG: 'no page loads it by a tag',
  TAG_NOT_DEFER: 'a page loads it with a tag that is not plain defer',
  ON_DEMAND: 'another app file names it, and may load it on demand',
  LOAD_ORDER: 'imports from a module a page loads after it (rule 3 reads such a name as a global instead)',
  SETS_IMPORT: 'sets a name another module owns',
  SETS_UNDECLARED: 'sets a name no file declares, an error in a module',
  DECLARED_ELSEWHERE: 'another declaration file declares one of its names in a way rule 2 cannot take out',
  TEST_SEAM: 'a test sets one of its names, which it reads itself in a shape no getter and setter can follow',
  CALLER_TYPES: 'its real types raise type errors (--types)',
  NOT_PROVED: 'the converter plans it but --prove does not pass on the result (survey.mjs)',
  LATER_SLICE: 'the plan converts it in a later slice (survey.mjs LATER_SLICES)',
  NOT_FOUND: 'no such app file',
  MODULE: 'is a module already',
};

const refuse = (code, text) => ({ code, text });

/* ── What one file offers ───────────────────────────────────── */

/** Exports, bridge and refusals for one classic file, from its own text and every other app file. */
function offerPlan(S, info, words) {
  const refusals = [];
  const notes = [];
  const others = [...S.files.values()].filter(f => f.rel !== info.rel);
  const asWindow = info.windowSets.filter(s => s.statement && !isOldBridge(info, s));
  const closures = closureExports(info);
  const closed = closures.taken;
  for (const s of info.windowSets.filter(s => !s.statement && !isGuardedBridge(info, s))) {
    if (info.top.has(s.name) || asWindow.some(w => w.name === s.name))
      refusals.push(refuse('WINDOW_SET_SHAPE', `sets window.${s.name} inside a function as well as at the top level`));
  }
  for (const s of asWindow) {
    if (info.top.has(s.name))
      refusals.push(refuse('WINDOW_SET_SHAPE', `declares ${s.name} and sets window.${s.name} to something else`));
    if (s.node.right.type === 'AssignmentExpression')
      refusals.push(refuse('WINDOW_SET_SHAPE', `sets window.${s.name} in a chain`));
  }
  const exported = [...info.top.keys(), ...asWindow.map(s => s.name), ...closed.map(t => t.name)];
  const bridge = [];
  const shared = [];
  const seams = [];
  const seamsPlain = [];
  for (const name of exported) {
    const setters = others.filter(f => f.writes.has(name) || f.windowSets.some(s => s.name === name));
    const declarers = others.filter(f => !f.module && f.top.has(name));
    if (declarers.length)
      refusals.push(refuse('NAME_DECLARED_ELSEWHERE', `${name} is also declared by ${list(declarers)}`));
    const readers = others.filter(f => f.reads.has(name) && !f.top.has(name));
    const stale = info.reassigned.has(name) && (readers.length > 0 || words.has(name));
    /* Rule TEST_SEAMS (rules.mjs): a test stubs the name on the global object. A variable or function gets rule
       5's getter and setter, so the stub reaches the module's own calls too; any other shape stays a plain bridge
       that no module imports, and the file may not read the name itself. */
    const tested = !setters.length && (S.seams || new Map()).get(name);
    if (tested && !stale) {
      if (!seamProblem(info, name)) {
        shared.push(name);
        seams.push(name);
        notes.push(`${name} is set by ${tested.slice(0, 2).join(', ')}: a getter and setter on window (TEST_SEAMS)`);
        continue;
      }
      if (readsOwn(info, name)) {
        refusals.push(
          refuse(
            'TEST_SEAM',
            `${name} is set by ${tested.slice(0, 2).join(', ')} and read by this file, which a stub could not reach (${seamProblem(info, name)})`,
          ),
        );
        continue;
      }
      seamsPlain.push(name);
    }
    if (setters.length || stale) {
      /* SHARED_VARIABLES (rules.mjs): a getter and setter on window, so every file has the one variable. */
      const problem = sharedProblem(info, name);
      if (!problem) {
        shared.push(name);
        notes.push(
          `${name} is set again by ${setters.length ? list(setters) : 'this file and read by ' + (list(readers) || 'a test')}: ` +
            'a getter and setter on window (SHARED_VARIABLES)',
        );
        continue;
      }
      if (setters.length)
        refusals.push(
          refuse(
            'NAME_REASSIGNED_ELSEWHERE',
            `${name} is set again by ${list(setters)}: it needs a setter, and SHARED_VARIABLES cannot give one (${problem})`,
          ),
        );
      if (stale)
        refusals.push(
          refuse(
            'NAME_REASSIGNED_HERE',
            `${name} is set again by this file and read by ${list(readers) || 'a test'}: ` +
              `a copy on window would go stale; it needs a getter, and SHARED_VARIABLES cannot give one (${problem})`,
          ),
        );
      continue;
    }
    if (info.reassigned.has(name)) {
      notes.push(`${name} is set again by this file and read nowhere else: exported, not on the bridge`);
      continue;
    }
    if (!isOldBridgeName(info, name)) bridge.push(name);
  }
  for (const t of closed) notes.push(`window.${t.name} becomes export const ${t.name} (rule 1, CLOSURE_RETURNS)`);
  /* What the declaration file points at the module: the bridge, and a bridge line the file had already
     (shared/quiz-picture-shrink.ts's `(window).QuizPictureShrink = QuizPictureShrink`), which the proof holds too. */
  const declared = exported.filter(n => bridge.includes(n) || shared.includes(n) || isOldBridgeName(info, n));
  return {
    exported,
    bridge,
    shared,
    seams,
    seamsPlain,
    declared,
    asWindow,
    closures: closed,
    closuresWhy: closures.why,
    refusals,
    notes,
  };
}

const list = files => files.map(f => f.rel).join(', ');

/* A `window.X = X;` line a classic file already has for its own top-level X (shared/constants.ts): kept. */
const isOldBridge = (info, s) =>
  info.top.has(s.name) && s.node.right.type === 'Identifier' && s.node.right.name === s.name;
const isOldBridgeName = (info, name) => info.windowSets.some(s => s.name === name && isOldBridge(info, s));
/* Rule 4, GUARDED_BRIDGE (rules.mjs): `if (typeof window !== 'undefined') window.X = X;` for its own top-level X, the
   only place the file sets window.X. Kept as it is: in the module it is the bridge. */
export const isGuardedBridge = (info, s) =>
  s.guarded && isOldBridge(info, s) && info.windowSets.filter(o => o.name === s.name).length === 1;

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
    /* In sloppy code a function declared in a block is also a var of the function around it; in a module it is
       the block's alone, so a call from outside the block would fail. */
    FunctionDeclaration: (n, _s, anc) => {
      const [outer, parent] = [anc[anc.length - 3], anc[anc.length - 2]];
      const inBlock =
        (parent.type === 'BlockStatement' && !/Function/.test(outer.type)) || parent.type === 'SwitchCase';
      if (inBlock && !strictAt(anc))
        out.add(
          `declares function ${n.id.name} in a block in code that is not strict; a module scopes it to the block`,
        );
    },
  });
  return [...out].map(t => refuse('NOT_STRICT', t));
}

/** The pages that load a file by a tag, and why a tag cannot simply become a module tag. */
function tagPlan(S, rel) {
  const blockers = [];
  const pages = S.pages.filter(p => p.tags.some(t => t.path === rel));
  if (!pages.length) blockers.push(refuse('NO_TAG', 'no page loads it by a tag'));
  for (const p of pages)
    for (const t of p.tags.filter(t => t.path === rel)) {
      const attrs = Object.keys(t.attrs).sort().join(' ');
      if (attrs !== 'defer src' || t.content.trim())
        blockers.push(refuse('TAG_NOT_DEFER', `${p.rel} loads it with ${attrs || 'no attributes'}, not plain defer`));
    }
  /* The router names a file it loads on demand; that list is a page of its own (repo.mjs onDemandPages). */
  const routed = pages.some(p => p.onDemand);
  const marks = [];
  for (const f of S.files.values()) {
    if (f.rel === rel || (routed && (f.rel === ROUTER || f.rel === ROUTER_IMPORTS)) || !listsFile(f.rel, f.src, rel))
      continue;
    /* ON_DEMAND_MARKED (rules.mjs): a loader that can fetch a module has the file's entry marked. */
    const { entries, stray } = loaderEntries(f.rel, f.ast, rel);
    if (entries.length && !stray) marks.push(...entries.filter(e => !e.marked).map(e => ({ file: f.rel, entry: e })));
    else
      blockers.push(refuse('ON_DEMAND', `${f.rel} names it (it may load it on demand, which needs type=module there)`));
  }
  return { pages, blockers, marks };
}

/* ── Imports ─────────────────────────────────────────────────── */

/** name → the module that bridges it: the modules already in the repo, and the files this run converts. `shared`
    holds the names a module shares through SHARED_VARIABLES's getter and setter, which are read and set as globals. */
function providers(S, converting) {
  const out = new Map();
  out.shared = new Set();
  for (const f of S.files.values())
    if (f.module) {
      for (const n of bridgeOf(f)) out.set(n, f.rel);
      for (const n of sharedOf(f)) out.shared.add(n);
    }
  for (const p of converting) for (const n of p.declared) out.set(n, p.rel); // its bridge, old and new, and shared
  for (const p of converting) for (const n of p.shared) out.shared.add(n);
  /* Rule TEST_SEAMS: a name a test stubs on the global object is read as a global, never imported, so the stub
     reaches this file as it reached it when the file was classic. */
  for (const n of out.keys()) if (S.seams && S.seams.has(n)) out.shared.add(n);
  return out;
}

function importPlan(S, info, pages, from) {
  const imports = new Map();
  const late = [];
  const blockers = [];
  for (const name of [...info.bare].sort()) {
    const mod = from.get(name);
    if (!mod || mod === info.rel || info.top.has(name)) continue;
    /* SHARED_VARIABLES: a name shared through a getter and setter is read and set as a global. */
    if (from.shared.has(name)) {
      late.push({ name, mod, shared: true });
      continue;
    }
    if (info.writes.has(name))
      blockers.push(refuse('SETS_IMPORT', `sets ${name}, which ${mod} owns: an import cannot be set`));
    /* Rule 3, LATE_READS_STAY_GLOBAL (rules.mjs): a module some page loads after this file, or not at all, is not
       imported (an import would run it first); the name stays a global read, which that module's bridge sets at
       the moment the classic file set it before. */
    /* A name the file checks for before it uses it (window.X, typeof X) stays a global: an import would stop the
       whole file, and every page part that needs it, when the optional file fails to load (#2648: a failed
       teacher/assign-audio.ts kept the Assignments page from drawing). */
    if (info.optional.has(name)) {
      late.push({ name, mod, optional: true });
      continue;
    }
    if (lateOn(pages, info.rel, mod).length) {
      late.push({ name, mod });
      continue;
    }
    imports.set(mod, [...(imports.get(mod) || []), name]);
  }
  for (const name of info.writes) {
    const owner = [...S.files.values()].find(f => f.rel !== info.rel && f.offers.has(name));
    if (!owner && !from.has(name))
      blockers.push(refuse('SETS_UNDECLARED', `sets ${name}, which no file declares: an error in a module`));
  }
  return { imports, late, blockers };
}

/* ── The new text ───────────────────────────────────────────── */

/** Splices: [{ at, end, text, rank }], applied in order of position, then rank. */
export function splice(src, edits) {
  let out = '';
  let cursor = 0;
  for (const e of [...edits].sort((a, b) => a.at - b.at || (a.rank ?? 1) - (b.rank ?? 1))) {
    if (e.at < cursor) throw new Error('two edits overlap');
    out += src.slice(cursor, e.at) + e.text;
    cursor = e.end ?? e.at;
  }
  return out + src.slice(cursor);
}

export const lineStart = (src, pos) => src.lastIndexOf('\n', pos - 1) + 1;
export const lineEnd = (src, pos) => (src.indexOf('\n', pos) < 0 ? src.length : src.indexOf('\n', pos));

/** Where the import lines go: before the first statement, or before the doc comment right above it. */
export function importAt(info) {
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
  for (const t of plan.closures) edits.push(...closureEdits(t));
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
  if (plan.empty && !plan.imports.size) edits.push(offersNothing(info));
  const shared = plan.shared || [];
  const after = new Set([...plan.bridge, ...shared]);
  const lastOf = ast.body.filter(st => declaredBy(st, plan).some(n => after.has(n))).pop();
  if (plan.bridge.length) {
    const last = lastOf;
    const single =
      plan.bridge.length === 1 && [...plan.asWindow, ...plan.closures].some(s => s.name === plan.bridge[0]);
    const text = single
      ? `\n\nwindow.${plan.bridge[0]} = ${plan.bridge[0]}; // bridge until the classic files that read it import it`
      : '\n\n// The bridge: the classic files read these as globals until each imports them.\n' +
        `Object.assign(window, { ${plan.bridge.join(', ')} });`;
    edits.push({ at: lineEnd(src, last.end), text });
  }
  if (shared.length)
    edits.push({
      at: lineEnd(src, lastOf.end),
      text: sharedText(
        shared,
        shared.filter(n => topFunction(ast, n)),
        plan.seams || [],
      ),
      rank: 2,
    });
  return splice(src, edits);
}

function declaredBy(st, plan) {
  const closure = plan.closures.find(t => t.statement === st);
  if (closure) return [closure.name];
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

/** The plan for every file: what it exports, bridges and imports, and its refusals, each with a code (CODES). */
export function planFiles(S, words, rels) {
  const plans = rels.map(rel => {
    const info = S.files.get(rel);
    if (!info) return { rel, refusals: [refuse('NOT_FOUND', isAppFile(rel) ? 'no such file' : 'not an app file')] };
    if (info.module) return { rel, module: true, refusals: [refuse('MODULE', 'is a module already')] };
    const offer = offerPlan(S, info, words);
    const tags = tagPlan(S, rel);
    const refusals = [...offer.refusals, ...strictProblems(info), ...tags.blockers];
    /* Rule OFFERS_NOTHING (rules.mjs): a file with nothing to export becomes a module by `export {};`, and sets
       on window from inside its functions whatever it set before, at the same moment. */
    const empty = !offer.exported.length;
    if (empty)
      offer.notes.push(
        'exports nothing: `export {};` makes it a module (rule OFFERS_NOTHING)' +
          (offer.closuresWhy.length ? `; it still sets from inside: ${offer.closuresWhy.join('; ')}` : ''),
      );
    const moved = declarationMoves(S, rel, offer.declared);
    refusals.push(...moved.refusals);
    return { rel, info, ...offer, empty, moves: moved.moves, pages: tags.pages, marks: tags.marks, refusals };
  });
  /* Imports last. A file refused stays classic, so the files that would import from it read the global: go round
     until no more are refused. */
  for (let more = true; more;) {
    more = false;
    const from = providers(
      S,
      plans.filter(p => !p.refusals.length),
    );
    for (const p of plans.filter(p => !p.refusals.length)) {
      /* ON_DEMAND_MARKED: a page that fetches it on demand counts too, so no import runs a file that page lacks. */
      const loaded = p.marks.length ? loaderPages(S.pages, f => S.repo.read(f), p.rel) : [];
      const imp = importPlan(S, p.info, [...p.pages, ...loaded], from);
      p.imports = imp.imports;
      p.late = imp.late;
      p.refusals = imp.blockers;
      more ||= imp.blockers.length > 0;
    }
  }
  for (const p of plans) p.blockers = p.refusals.map(r => r.text);
  return plans;
}

/** Rule 2 (rules.mjs, DECLARATION_MOVES): a name the file bridges that another declaration file declares. The
    other file loses what it says about the name and the file's own points it at the module. `moves` is
    Map(declaration file → [names]); a name the rewrite cannot take out (inside `declare global`, a namespace) is
    refused, DECLARED_ELSEWHERE. */
function declarationMoves(S, rel, declared) {
  const own = dtsOf(rel);
  const refusals = [];
  const moves = new Map();
  for (const [file, names] of S.declarations) {
    const here = declared.filter(n => names.has(n));
    if (file === own || !here.length) continue;
    const left = declaredNames(withoutNames(S.repo.read(file), new Set(here)));
    for (const n of here.filter(n => left.has(n)))
      refusals.push(
        refuse('DECLARED_ELSEWHERE', `${n} is declared in ${file} in a way rule 2 cannot take out (not in ${own})`),
      );
    if (!here.some(n => left.has(n))) moves.set(file, here);
  }
  return { refusals, moves };
}

/** The repository as the converter needs it (repo.mjs study), with the globals each declaration file declares. */
export function studyAll(repo) {
  const S = study(repo);
  S.seams = testSets(repo);
  S.declarations = new Map(
    repo
      .list()
      .filter(f => /^types\/.*\.d\.ts$/.test(f))
      .map(f => [f, declaredNames(repo.read(f))]),
  );
  return S;
}

/** The new text of every file a conversion changes, from plans none of which is refused. */
export function editsFor(repo, S, plans, rels) {
  const edits = new Map();
  for (const p of plans) {
    edits.set(p.rel, moduleText(p.info, p));
    if (!p.empty) edits.set(dtsOf(p.rel), declarationText(p.rel, repo.read(dtsOf(p.rel)), p.declared));
  }
  for (const p of plans)
    for (const [file, names] of p.moves)
      edits.set(file, withoutNames(edits.has(file) ? edits.get(file) : repo.read(file), new Set(names)));
  /* ON_DEMAND_MARKED: each on-demand loader's entry for a converted file gains `true`, its third field. */
  const marks = new Map();
  for (const p of plans) for (const m of p.marks) marks.set(m.file, [...(marks.get(m.file) || []), markEdit(m.entry)]);
  for (const [file, list] of marks) edits.set(file, splice(edits.has(file) ? edits.get(file) : repo.read(file), list));
  for (const page of S.pages.filter(pg => !pg.onDemand && pg.tags.some(t => rels.includes(t.path))))
    edits.set(page.rel, pageText(page, rels));
  /* A file the router loads on demand: its "tag swap" is its line in router-imports.js. */
  const routed = S.pages
    .filter(pg => pg.onDemand)
    .flatMap(pg => pg.tags.filter(t => t.onDemand && rels.includes(t.path)));
  if (routed.length) edits.set(ROUTER_IMPORTS, routerImportsText(repo.read(ROUTER_IMPORTS), S.pages, rels));
  for (const s of SETUPS) {
    const text = repo.read(s);
    if (text !== null && setupText(text, rels) !== text) edits.set(s, setupText(text, rels));
  }
  return edits;
}

/** teacher/router-imports.ts with a line for every file the router loads on demand that is a module, those of
    `rels` included, in the router's order: `'/teacher/x.js': () => import('./x.js'),`. Only the object's lines are
    written; the rest of the file stays as it is. */
export function routerImportsText(text, pages, rels) {
  const open = 'export const RouterImports = {';
  const at = text === null ? -1 : text.indexOf(open);
  const end = at < 0 ? -1 : text.indexOf('};', at + open.length);
  if (end < 0) throw new Error(`${ROUTER_IMPORTS} must exist and hold ${open.trim()} … };`);
  const files = [];
  for (const page of pages.filter(p => p.onDemand))
    for (const t of page.tags.filter(t => t.onDemand))
      if ((t.attrs.type === 'module' || rels.includes(t.path)) && !files.includes(t.path)) files.push(t.path);
  const lines = files.map(f => `  '/${f}': () => import('${importPath(ROUTER_IMPORTS, f)}'),`);
  return text.slice(0, at + open.length) + '\n' + lines.map(l => l + '\n').join('') + text.slice(end);
}

/** Plans every file and, when none is refused, the new text of every file it changes. */
export function convert(repo, rels) {
  const S = studyAll(repo);
  const plans = planFiles(S, testWords(repo), rels);
  const ok = plans.every(p => !p.refusals.length);
  const edits = ok ? editsFor(repo, S, plans, rels) : new Map();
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
    if (p.shared.length) out.push(`  getter and setter on window (${p.shared.length}): ${p.shared.join(', ')}`);
    for (const { name, mod, shared, optional } of p.late)
      out.push(
        shared
          ? `  reads and sets ${name} as a global: ${mod} shares it (SHARED_VARIABLES)`
          : optional
            ? `  reads ${name} as a global: it checks for it first, so ${mod} failing to load cannot stop this file`
            : `  reads ${name} as a global: ${mod} loads after it (rule 3, LATE_READS_STAY_GLOBAL)`,
      );
    for (const n of p.notes) out.push(`  note: ${n}`);
    out.push(`  tags swapped on: ${p.pages.map(pg => pg.rel).join(', ')}`);
    for (const m of p.marks) out.push(`  marked as a module in ${m.file}'s on-demand list (ON_DEMAND_MARKED)`);
  }
  if (r.readers.length)
    out.push('\nNEEDS A LOOK: tests and tools that read these files another way:\n  ' + r.readers.join('\n  '));
  return out.join('\n');
}

/* Run after this file has loaded: survey.mjs imports it, so a top-level await here would wait on itself. */
async function main() {
  const args = process.argv.slice(2);
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const ref = args.includes('--prove') ? args[args.indexOf('--prove') + 1] : null;
  const rels = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--prove');
  if (args.includes('--survey')) {
    const { runSurvey } = await import('./survey.mjs');
    const dirs = rels.length ? rels.map(d => d.replace(/\/+$/, '')) : DIRS;
    console.log(runSurvey(diskRepo(root), dirs, { types: args.includes('--types') }));
    process.exit(0);
  }
  if (!rels.length) {
    console.error(
      'usage: node scripts/modules/convert.mjs FILE… [--dry] | --prove REF FILE… | --survey [DIR…] [--types]',
    );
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

if (import.meta.url === 'file://' + process.argv[1]) main();
