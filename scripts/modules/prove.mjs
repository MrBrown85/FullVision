// scripts/modules/prove.mjs: convert.mjs --prove. Each file was classic at the old commit and is a module now, and
// the conversion changed nothing but what the bridge allows (docs/plans/es-modules-plan.md, "The Bridge"):
//   - the statements are the old ones, in order, the same program text, each one either as it was, with `export`
//     before it, `window.X = e` become `export const X = e`, or a closure rewritten by a rule in rules.mjs and
//     checked by that rule's own proof (rule 1: `(function () { …; window.X = e; })()` become
//     `export const X = (function () { …; return e; })()`); the only new statements are imports and bridges;
//   - its exports are its old globals: none lost, none added. A name it sets on window inside a function is not
//     exported and must still be set there;
//   - the bridge puts every exported name a classic app file or a test reads back on window;
//   - each import names something a module puts on its bridge, which the file read as a global before, from a
//     module every page that loads the file loads first (rule 3, LATE_READS_STAY_GLOBAL);
//   - each global it still reads that a module exports is on that module's bridge (rule 3);
//   - each name another file sets, or that the file sets again while another file or a test reads it, is on the
//     getter-and-setter bridge (SHARED_VARIABLES), whose every property gets and sets that name, a
//     top-level var or let; and no module imports such a name;
//   - each name a test sets on the global object (readers.mjs testSets) that is a top-level var, let or function is
//     on that bridge too, every name on it is set by another file or a test (or set again here while others read
//     it), a tested name of another shape is not read by its own file, and no module imports a tested name
//     (TEST_SEAMS);
//   - each app file that names it is an on-demand loader that fetches it as a module, its entry marked `true`, and
//     the loader is otherwise its old text (ON_DEMAND_MARKED);
//   - each page's script tags are the same, but the file's `defer` is `type="module"`;
//   - tests/setup*.js load it with loadModule() where they ran it with load(), and its declaration file
//     points each bridged name at the module's type, and no other declaration file declares one (rule 2).
import { listsFile, sameNode } from '../split/plain.mjs';
import { definedIn } from '../lint-globals.mjs';
import path from 'node:path';
import {
  ROUTER,
  ROUTER_IMPORTS,
  SETUPS,
  bridgeOf,
  dtsOf,
  importPath,
  isAppFile,
  isAssignBridge,
  readAppFile,
  readPages,
  sharedBridgeNames,
  sharedOf,
  windowName,
} from './repo.mjs';
import { testSets, testWords } from './readers.mjs';
import {
  closureExported,
  closureOf,
  isEmptyExport,
  lateOn,
  loaderEntries,
  loaderPages,
  readsOwn,
  topFunction,
  topVariable,
  withoutMarks,
} from './rules.mjs';
import { declaredNames } from './declarations.mjs';

const lineOf = (src, n) => src.slice(0, n.start).split('\n').length;

/** Matches the new statements against the old: what each became, and the imports and bridges added. */
function matchStatements(old, now) {
  const imports = [];
  const bridges = [];
  const exported = new Set();
  let empty = 0;
  let i = 0;
  for (const st of now.ast.body) {
    if (st.type === 'ImportDeclaration') {
      imports.push(st);
      continue;
    }
    if (isEmptyExport(st)) {
      empty++;
      continue;
    }
    const was = old.ast.body[i];
    const inner = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (st.type === 'ExportNamedDeclaration' && (!inner || st.source))
      throw new Error(`line ${lineOf(now.src, st)}: an export list; only declarations are exported`);
    const names = inner === st ? [] : declared(inner);
    if (was && (sameNode(was, inner) || asWindowConst(was, inner))) {
      names.forEach(n => exported.add(n));
      i++;
    } else if (was && inner !== st && closureExported(old, was, inner)) {
      exported.add(closureExported(old, was, inner));
      i++;
    } else if (inner === st && isBridge(st)) bridges.push(st);
    else if (was && closureOf(was))
      throw new Error(
        `line ${lineOf(now.src, st)} changes the closure at line ${lineOf(old.src, was)} other than rule 1 ` +
          '(rules.mjs, CLOSURE_RETURNS) allows: only its last statement, window.X = e, may become return e, ' +
          'and only when it never returns early, sets window.X nowhere else and never reads X bare',
      );
    else
      throw new Error(
        `line ${lineOf(now.src, st)} is neither the old statement at line ${was ? lineOf(old.src, was) : 'end'} nor an import or bridge`,
      );
  }
  if (i < old.ast.body.length) throw new Error(`the old statement at line ${lineOf(old.src, old.ast.body[i])} is gone`);
  if (empty && (exported.size || empty > 1))
    throw new Error(
      'has `export {};` beside other exports; rule OFFERS_NOTHING allows it only in a file that exports nothing',
    );
  return { imports, bridges, exported };
}

function declared(d) {
  if (d.type === 'VariableDeclaration') return d.declarations.map(x => x.id.name);
  return [d.id.name];
}

/* `window.X = e;` become `export const X = e;`. */
function asWindowConst(was, d) {
  const e = was.type === 'ExpressionStatement' && was.expression;
  const name = e && e.type === 'AssignmentExpression' && e.operator === '=' ? windowName(e.left) : null;
  return (
    name &&
    d.type === 'VariableDeclaration' &&
    d.kind === 'const' &&
    d.declarations.length === 1 &&
    d.declarations[0].id.name === name &&
    sameNode(e.right, d.declarations[0].init)
  );
}

export function isBridge(st) {
  const e = st.type === 'ExpressionStatement' && st.expression;
  if (!e) return false;
  if (isAssignBridge(e) || sharedBridgeNames(e)) return true;
  const name = e.type === 'AssignmentExpression' && e.operator === '=' ? windowName(e.left) : null;
  return !!name && e.right.type === 'Identifier' && e.right.name === name;
}

/* Rule LOAD_TIME_OWN_READ: a name the file set on window in place (`window.X = …`) and now sets only in the bridge at
   its end is not on window until the whole file has run. A read of window.X that runs while the file loads, after
   where the old set was (in a top-level statement, or a closure called at once), found it set before and finds
   nothing now. teacher/preview-send.ts's PreviewSend read window.StudentPage that way (Dec 12 2026). A read inside
   the name's own statement is fine. Every other function body is taken as called later, so the rule does NOT see a
   read at load through a helper called in the closure (`function g(){ return window.X } … g()`), a synchronous
   callback (`[1].map(function(){ return window.X })`), an alias (`var w = window; w.X`) or a computed key
   (`window['X']`). No converted file had one (review, Dec 12); check those shapes by eye when converting. */
const WINDOWS = new Set(['window', 'self', 'globalThis']);
function loadTimeWindowReads(ast, names) {
  const found = [];
  const visit = (node, parent) => {
    if (!node || typeof node.type !== 'string') return;
    const fn = /^(FunctionExpression|ArrowFunctionExpression|FunctionDeclaration)$/.test(node.type);
    // A function's body runs at load only when the function is called where it is written.
    if (fn && !(parent && parent.type === 'CallExpression' && parent.callee === node)) return;
    if (node.type === 'AssignmentExpression') {
      visit(node.right, node);
      if (node.left.type === 'MemberExpression') visit(node.left.object, node.left);
      return;
    }
    if (node.type === 'MemberExpression' && !node.computed) {
      let obj = node.object;
      while (obj.type === 'ParenthesizedExpression') obj = obj.expression;
      if (obj.type === 'Identifier' && WINDOWS.has(obj.name) && names.has(node.property.name)) found.push(node);
    }
    for (const key of Object.keys(node)) {
      if (key === 'type' || key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(c => c && typeof c.type === 'string' && visit(c, node));
      else if (v && typeof v.type === 'string') visit(v, node);
    }
  };
  /* A name counts only after its own statement: inside that statement the old file read window.X before its own
     `window.X =` had run too (a copy loaded before, as photo-queue.js's release of an old copy). */
  const declares = (st, n) => {
    const d = st.type === 'ExportNamedDeclaration' ? st.declaration : null;
    return !!d && (d.id ? d.id.name === n : (d.declarations || []).some(x => x.id && x.id.name === n));
  };
  const live = new Set();
  for (const st of ast.body) {
    if (isBridge(st)) break;
    if (live.size) {
      const before = found.length;
      visit(st.type === 'ExportNamedDeclaration' && st.declaration ? st.declaration : st, null);
      found.splice(before, found.length - before, ...found.slice(before).filter(m => live.has(m.property.name)));
    }
    for (const n of names) if (declares(st, n)) live.add(n);
  }
  return found;
}

const loads = text =>
  [...(text || '').matchAll(/^(?:await )?(load|loadModule)\('([^']+)'\);$/gm)].map(m => [m[1], m[2]]);

function proveOne(rel, oldRepo, newRepo, rest) {
  const oldSrc = oldRepo.read(rel);
  const newSrc = newRepo.read(rel);
  if (oldSrc === null || newSrc === null) throw new Error('is missing at one end');
  const old = readAppFile(rel, oldSrc);
  const now = readAppFile(rel, newSrc);
  if (old.module) throw new Error('was a module already');
  if (!now.module) throw new Error('is not a module');
  const { imports, exported } = matchStatements(old, now);

  const was = new Set(definedIn(old.ast));
  const onWindow = new Set(definedIn(now.ast));
  const bridge = bridgeOf(now);
  const set = s => [...s].sort().join(', ');
  const lost = [...was].filter(n => !exported.has(n) && !onWindow.has(n));
  const added = [...exported, ...onWindow].filter(n => !was.has(n));
  if (lost.length) throw new Error(`no longer offers ${lost.join(', ')}`);
  if (added.length) throw new Error(`offers ${added.join(', ')}, which it did not`);
  for (const n of onWindow)
    if (!bridge.has(n) && exported.has(n)) throw new Error(`exports ${n} and sets it on window outside the bridge`);
  /* Rule LOAD_TIME_OWN_READ (above): only names the old file set in place and the new one sets in its bridge. */
  const movedToBridge = new Set([...bridge].filter(n => was.has(n) && exported.has(n)));
  const early = loadTimeWindowReads(now.ast, movedToBridge);
  if (early.length)
    throw new Error(
      `reads window.${early[0].property.name} at line ${lineOf(newSrc, early[0])} while it loads, before its bridge sets it ` +
        '(LOAD_TIME_OWN_READ): keep that window set in place, or read the name itself',
    );
  for (const n of exported) {
    if (bridge.has(n) || !rest.reads(n)) continue;
    throw new Error(`${n} is read by ${rest.reads(n)} but is not on the bridge`);
  }
  /* SHARED_VARIABLES: a name set from two places is one variable behind a getter and setter, never a copy. */
  const shared = sharedOf(now);
  for (const n of shared) {
    if (!exported.has(n)) throw new Error(`shares ${n} through a getter and setter, which it does not export`);
    if (!topVariable(now.ast, n) && !(rest.seams.has(n) && topFunction(now.ast, n)))
      throw new Error(
        `shares ${n}, which is not a top-level var or let (SHARED_VARIABLES), or a function a test sets (TEST_SEAMS)`,
      );
    const stale = old.reassigned.has(n) && rest.readsAny(n, rel);
    if (!rest.sets(n, rel) && !stale && !rest.seams.has(n))
      throw new Error(`shares ${n}, which no other file or test sets and no other file reads while this file sets it`);
  }
  /* Rule TEST_SEAMS: a name a test sets is behind the getter and setter when it is a variable or function, so the
     stub reaches the module's own calls; any other shape the file may not read itself. */
  for (const n of exported) {
    if (!rest.seams.has(n) || shared.has(n)) continue;
    if (topVariable(now.ast, n) || topFunction(now.ast, n))
      throw new Error(
        `${n} is set by a test (${rest.seams.get(n).slice(0, 2).join(', ')}): it must be on the getter-and-setter bridge (TEST_SEAMS)`,
      );
    if (readsOwn(now, n))
      throw new Error(`${n} is set by a test and read by this file, which the stub would not reach (TEST_SEAMS)`);
  }
  for (const n of exported) {
    const setBy = rest.sets(n, rel);
    const readBy = now.reassigned.has(n) ? rest.readsAny(n, rel) : '';
    if ((setBy || readBy) && !shared.has(n))
      throw new Error(
        `${n} is set ${setBy ? 'again by ' + setBy : 'again by this file and read by ' + readBy}: ` +
          'a copy on window would go stale; it must be on the getter-and-setter bridge (SHARED_VARIABLES)',
      );
  }

  for (const imp of imports) {
    const mod = importTarget(rel, imp.source.value);
    const modSrc = newRepo.read(mod);
    const modInfo = modSrc === null ? null : readAppFile(mod, modSrc);
    const provided = modInfo ? bridgeOf(modInfo) : new Set();
    const sharedThere = modInfo ? sharedOf(modInfo) : new Set();
    for (const s of imp.specifiers) {
      const n = s.local.name;
      if (s.type !== 'ImportSpecifier' || s.imported.name !== n) throw new Error(`imports ${n} under another name`);
      if (!provided.has(n)) throw new Error(`imports ${n} from ${mod}, which does not put it on its bridge`);
      if (sharedThere.has(n))
        throw new Error(
          `imports ${n}, which ${mod} shares through a getter and setter: read it as a global (SHARED_VARIABLES)`,
        );
      if (rest.seams.has(n)) throw new Error(`imports ${n}, which a test sets: read it as a global (TEST_SEAMS)`);
      if (!old.bare.has(n)) throw new Error(`imports ${n}, which it did not read as a global`);
      if (now.writes.has(n)) throw new Error(`sets ${n}, which it imports`);
    }
    const after = lateOn([...rest.pages, ...loaderPages(rest.pages, f => newRepo.read(f), rel)], rel, mod);
    if (after.length)
      throw new Error(
        `imports from ${mod}, which ${after.join(', ')} loads after it: an import runs it first; ` +
          'read its names as globals (rule 3, LATE_READS_STAY_GLOBAL)',
      );
  }
  /* Rule 3: a global it still reads that another module exports is put back on window by that module. */
  for (const n of now.bare)
    for (const m of rest.modules.filter(m => m.rel !== rel && m.exports.has(n) && !m.bridge.has(n)))
      throw new Error(`reads ${n} as a global, which ${m.rel} exports but does not put on its bridge`);

  const dts = newRepo.read(dtsOf(rel)) || '';
  const from = importPath(dtsOf(rel), rel);
  for (const n of bridge)
    if (!dts.includes(`declare var ${n}: typeof import('${from}').${n};`))
      throw new Error(`${dtsOf(rel)} does not point ${n} at the module's type`);
  /* Rule 2 (rules.mjs, DECLARATION_MOVES): no other declaration file still declares a bridged name. */
  for (const file of newRepo.list().filter(f => /^types\/.*\.d\.ts$/.test(f) && f !== dtsOf(rel))) {
    const names = declaredNames(newRepo.read(file) || '');
    for (const n of bridge)
      if (names.has(n)) throw new Error(`${file} still declares ${n}, which the module types now`);
  }

  /* ON_DEMAND_MARKED: whatever fetches it on demand fetches it as a module, and changed for nothing else. */
  /* The router's lists are pages of their own (repo.mjs onDemandPages), proved as pages. */
  const routed = rest.pages.some(p => p.onDemand && p.tags.some(t => t.path === rel));
  const isRouter = f => routed && (f.rel === ROUTER || f.rel === ROUTER_IMPORTS);
  for (const f of rest.parsed.filter(f => f.rel !== rel && !isRouter(f) && listsFile(f.rel, f.src, rel))) {
    const { entries, stray, named } = loaderEntries(f.rel, f.ast, rel);
    if (!named) continue;
    if (!entries.length || stray)
      throw new Error(`${f.rel} names it other than as an entry of a list that fetches modules (ON_DEMAND_MARKED)`);
    if (entries.some(e => !e.marked)) throw new Error(`${f.rel} fetches it on demand as a classic script`);
    const oldText = oldRepo.read(f.rel);
    /* Every file of the batch the loader lists has its own mark: take each off before comparing with the old text. */
    let unmarked = withoutMarks(f.ast, f.rel, rel);
    for (const other of (rest.rels || []).filter(r => r !== rel && listsFile(f.rel, f.src, r)))
      unmarked = withoutMarks(unmarked, f.rel, other);
    if (oldText !== null && !sameNode(readAppFile(f.rel, oldText).ast, unmarked))
      throw new Error(`${f.rel} changed other than marking its entry for it as a module (ON_DEMAND_MARKED)`);
  }

  for (const s of SETUPS) {
    const ran = loads(oldRepo.read(s)).some(([how, f]) => how === 'load' && f === rel);
    const now = loads(newRepo.read(s)).filter(([, f]) => f === rel);
    if (ran && (now.length !== 1 || now[0][0] !== 'loadModule'))
      throw new Error(`${s} does not load it with loadModule() where it ran it with load()`);
  }
  return `PROVED ${rel}: exports ${exported.size} (${set(exported)}); bridge ${bridge.size}; imports ${imports.length}`;
}

const importTarget = (rel, spec) => path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));

/** Each page loads the same files in the same order; only the converted files' tags changed, defer to module. */
function provePages(oldRepo, newRepo, rels) {
  const before = new Map(readPages(oldRepo).map(p => [p.rel, p]));
  /* A file new since the old commit that a page loads as a module (new files start as modules; teacher/router-
     imports.js came with the router's import()) is no tag the converter changed: it is left out of the count. */
  const added = t =>
    t.path &&
    oldRepo.read(t.path) === null &&
    t.attrs.type === 'module' &&
    !rels.includes(t.path) &&
    readAppFile(t.path, newRepo.read(t.path)).module;
  for (const full of readPages(newRepo)) {
    const page = { ...full, tags: full.tags.filter(t => !added(t)) };
    const was = before.get(page.rel);
    const touches = page.tags.some(t => rels.includes(t.path));
    if (!was) {
      if (touches) throw new Error(`${page.rel} is new and loads a converted file`);
      continue;
    }
    if (was.tags.length !== page.tags.length) throw new Error(`${page.rel} has another number of script tags`);
    page.tags.forEach((t, k) => {
      const o = was.tags[k];
      const attrs = rels.includes(t.path) ? { ...o.attrs, type: 'module' } : o.attrs;
      if (rels.includes(t.path)) delete attrs.defer;
      if (t.path !== o.path || JSON.stringify(sorted(t.attrs)) !== JSON.stringify(sorted(attrs)))
        throw new Error(`${page.rel}: the tag for ${t.path || 'an inline script'} changed other than defer to module`);
    });
  }
}
const sorted = o => Object.entries(o).sort();

/** The names a module exports by declaration. */
function exportsOf(info) {
  const out = new Set();
  for (const st of info.ast.body)
    if (st.type === 'ExportNamedDeclaration' && st.declaration) declared(st.declaration).forEach(n => out.add(n));
  return out;
}

/** The proof for a set of files: `lines` says what was proved or why not. */
export function proveFiles(oldRepo, newRepo, rels) {
  const lines = [];
  let ok = true;
  const words = testWords(newRepo);
  const seams = testSets(newRepo);
  const parsed = newRepo
    .list()
    .filter(isAppFile)
    .map(f => readAppFile(f, newRepo.read(f)));
  const classic = parsed.filter(f => !rels.includes(f.rel) && !f.module);
  const modules = parsed.filter(f => f.module).map(f => ({ rel: f.rel, exports: exportsOf(f), bridge: bridgeOf(f) }));
  const pages = readPages(newRepo);
  const reads = n => {
    const by = classic.filter(f => f.reads.has(n) && !f.top.has(n)).map(f => f.rel);
    return by.length ? by.join(', ') : words.has(n) ? 'a test' : '';
  };
  /* SHARED_VARIABLES: the other app files, classic or module, that set a name, and those that read it, with the tests. */
  const others = (rel, has) =>
    parsed
      .filter(f => f.rel !== rel && has(f))
      .map(f => f.rel)
      .join(', ');
  const sets = (n, rel) => others(rel, f => f.writes.has(n) || f.windowSets.some(s => s.name === n));
  const readsAny = (n, rel) => others(rel, f => f.reads.has(n) && !f.top.has(n)) || (words.has(n) ? 'a test' : '');
  for (const rel of rels) {
    try {
      lines.push(proveOne(rel, oldRepo, newRepo, { reads, sets, readsAny, seams, modules, pages, parsed, rels }));
    } catch (e) {
      ok = false;
      lines.push(`NOT PROVED ${rel}: ${e.message}`);
    }
  }
  try {
    provePages(oldRepo, newRepo, rels);
    lines.push('PROVED: every page loads the same files in the same order; only these tags became modules');
  } catch (e) {
    ok = false;
    lines.push(`NOT PROVED: ${e.message}`);
  }
  return { ok, lines };
}
