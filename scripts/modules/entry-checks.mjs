// scripts/modules/entry-checks.mjs: what the entry generator (entry.mjs) refuses, because the rewrite could change
// what runs when. A page's module tags become one entry that imports the same files in the same order, which by
// itself moves nothing (entry-page.mjs). Two things around it can move:
//
//   CLASSIC_READS_AT_LOAD  A classic `defer` tag between two module tags ran in the same queue, after the modules
//                          above it. Its tag stays ahead of the entry, so it now runs before every module. If it
//                          reads, as it loads, a name one of the modules above it set, it would find it unset.
//   CLASSIC_SETS_EARLY     The other way round: it sets a name that a module above it reads as that module loads.
//                          That module used to find it unset, and would now find it set.
//   IMPORT_CYCLE_AT_LOAD   Two or more modules import each other, and one of them uses, as it loads, a name it
//                          imports from another in the cycle. Which of them runs first then decides whether the name
//                          is there yet; a cycle whose files only call each other later is fine.
//
// "As it loads" is the file's top-level code and every function that code runs then: a function called at once
// ((function () { … })()), one passed to a call made then (a forEach's callback), and one declared in the file and
// named by that code. That counts some functions that run later (a listener added then), never misses one that runs
// then, so a refusal can be wrong in the safe direction only.
import { analyze as scopes } from 'eslint-scope';
import { parse } from '../split/analyze.mjs';
import { definedIn } from '../lint-globals.mjs';
import { staticImports, resolveImport } from '../modulepreload.mjs';
import { windowName } from './repo.mjs';

const FUNCTION = /^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/;

/* Each node's parent. */
function parents(ast) {
  const map = new Map();
  (function visit(node, parent) {
    if (!node || typeof node.type !== 'string') return;
    map.set(node, parent);
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range') continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(x => visit(x, node));
      else if (v && typeof v.type === 'string') visit(v, node);
    }
  })(ast, null);
  return map;
}

/* The function a node is in (null at the top level). */
function enclosing(node, up) {
  for (let n = up.get(node); n; n = up.get(n)) if (FUNCTION.test(n.type)) return n;
  return null;
}

/* Calls that keep the function they are handed for later: a listener, a timer, a promise. */
const LATER =
  /^(addEventListener|setTimeout|setInterval|then|catch|finally|requestAnimationFrame|requestIdleCallback)$/;

/** What a file does as it loads: `{ reads, imported, dynamic }`. `reads` holds the globals it reads then (a bare name
    with no binding in the file, `window.X`, `typeof X`); `imported` the local names of its imports it uses then;
    `dynamic` whether it calls import() then.

    `{ called: true }` is the narrower reading unbridge.mjs --load-time adds imports by: a function the file declares
    (`function f` or `var f = function`) counts only when load-time code calls it, not when it merely names it (a
    closure's `return { html: html }` names every function of the file), and a function handed to a listener, a timer
    or a promise does not count. It can miss a function reached some other way (a method called through an object),
    so it says what to import, never what is safe: the refusals below keep the wide reading. */
export function loadTimeUse(src, { called = false } = {}) {
  const { ast } = parse(src);
  const up = parents(ast);
  const manager = scopes(ast, { ecmaVersion: 2026, sourceType: ast.sourceType, range: true });
  const declaredAt = new Map(); // a function declared at a name → its node
  for (const scope of manager.scopes)
    for (const v of scope.variables)
      for (const d of v.defs)
        if (d.type === 'FunctionName' && d.node.type === 'FunctionDeclaration') declaredAt.set(v, d.node);
        else if (called && d.type === 'Variable' && d.node.init && FUNCTION.test(d.node.init.type))
          declaredAt.set(v, d.node.init);

  const atLoad = new Set([null]); // functions that run as the file loads; null is the top level
  const runs = node => atLoad.has(enclosing(node, up));
  let grew = true;
  while (grew) {
    grew = false;
    const add = fn => {
      if (fn && !atLoad.has(fn)) {
        atLoad.add(fn);
        grew = true;
      }
    };
    for (const scope of manager.scopes) {
      const fn = scope.block;
      if (!FUNCTION.test(fn.type) || atLoad.has(fn)) continue;
      const parent = up.get(fn);
      const callee = parent && parent.type === 'CallExpression' && parent.callee === fn;
      const viaCall =
        parent &&
        parent.type === 'MemberExpression' &&
        parent.object === fn &&
        up.get(parent)?.type === 'CallExpression' &&
        up.get(parent).callee === parent;
      const argument = parent && parent.type === 'CallExpression' && parent.arguments.includes(fn);
      const to = argument && parent.callee;
      const kept = called && to && LATER.test(to.type === 'MemberExpression' ? to.property.name : to.name);
      if ((callee || viaCall || (argument && !kept)) && runs(parent)) add(fn);
    }
    const uses = r =>
      runs(r.identifier) &&
      (!called || (up.get(r.identifier).type === 'CallExpression' && up.get(r.identifier).callee === r.identifier));
    for (const [v, fn] of declaredAt) if (!atLoad.has(fn) && v.references.some(uses)) add(fn);
  }

  const reads = new Set();
  const imported = new Set();
  let dynamic = false;
  const global = manager.globalScope;
  for (const r of global.through) if (r.isRead() && runs(r.identifier)) reads.add(r.identifier.name);
  const mod = manager.acquire(ast, ast.sourceType === 'module');
  if (mod && mod.type === 'module')
    for (const v of mod.variables)
      if (v.defs.some(d => d.type === 'ImportBinding') && v.references.some(r => r.isRead() && runs(r.identifier)))
        imported.add(v.name);
  (function visit(node) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'ImportExpression' && runs(node)) dynamic = true;
    const name = node.type === 'MemberExpression' ? windowName(node) : null;
    const parent = up.get(node);
    if (name && !(parent && parent.type === 'AssignmentExpression' && parent.left === node) && runs(node))
      reads.add(name);
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range') continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v.type === 'string') visit(v);
    }
  })(ast);
  return { reads, imported, dynamic };
}

/** The names a file puts on the page: a classic file's top-level names and `window.X = …`, a module's bridge. */
export const offeredBy = src => new Set(definedIn(parse(src).ast));

/** The names a classic file may put on the page, counted wide: what offeredBy finds, and every property it sets
    anywhere by name (`root.AudioSqueezePcm = …` through a parameter, `(w || self).X = …`). A name counted that is
    not a global only refuses more often, never less. */
export function setsWide(src) {
  const { ast } = parse(src);
  const names = new Set(definedIn(ast));
  (function visit(node) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression' && !node.left.computed)
      names.add(node.left.property.name);
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range') continue;
      const v = node[key];
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v.type === 'string') visit(v);
    }
  })(ast);
  return names;
}

/** Each module the files in `roots` reach, in the order they run (the browser's order: a file's imports first, in
    the order written, then the file), each once. `read(rel)` returns a file's text. */
export function runOrder(roots, read) {
  const done = new Set();
  const order = [];
  const visit = rel => {
    if (done.has(rel)) return;
    done.add(rel);
    for (const dep of importsOf(rel, read)) visit(dep);
    order.push(rel);
  };
  roots.forEach(visit);
  return order;
}

/** The repo paths `rel` imports statically. */
export function importsOf(rel, read) {
  const text = read(rel);
  if (text === null) throw new Error(`${rel} is not there`);
  return staticImports(text)
    .map(spec => resolveImport(spec, '/' + rel))
    .filter(Boolean)
    .map(p => p.slice(1));
}

/** The import cycles among the files `roots` reach: each a list of two or more files that import each other. */
export function cycles(roots, read) {
  const graph = new Map();
  const fill = rel => {
    if (graph.has(rel)) return;
    graph.set(rel, importsOf(rel, read));
    graph.get(rel).forEach(fill);
  };
  roots.forEach(fill);
  let next = 0;
  const index = new Map();
  const low = new Map();
  const stack = [];
  const on = new Set();
  const out = [];
  const strong = v => {
    index.set(v, next);
    low.set(v, next++);
    stack.push(v);
    on.add(v);
    for (const w of graph.get(v)) {
      if (!index.has(w)) {
        strong(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (on.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
    }
    if (low.get(v) !== index.get(v)) return;
    const part = [];
    let w;
    do {
      w = stack.pop();
      on.delete(w);
      part.push(w);
    } while (w !== v);
    if (part.length > 1 || graph.get(v).includes(v)) out.push(part.reverse());
  };
  for (const v of graph.keys()) if (!index.has(v)) strong(v);
  return out;
}

/** Why the rewrite of a page whose tags are `tags` (entry-page.mjs pageTags, entries already read into `run` order as
    { kind: 'module', rel }) could change what runs when: [{ code, text }]. */
export function refusals(tags, read) {
  const out = [];
  const modules = tags.filter(t => t.kind === 'module').map(t => t.rel);
  const firstModule = tags.findIndex(t => t.kind === 'module');
  const lastModule = tags.map(t => t.kind).lastIndexOf('module');
  const use = new Map();
  const useOf = rel => use.get(rel) || use.set(rel, loadTimeUse(read(rel))).get(rel);

  tags.forEach((t, i) => {
    if (t.kind !== 'deferred' || i < firstModule || i > lastModule) return;
    const text = read(t.rel);
    if (text === null) return out.push({ code: 'UNKNOWN_TAG', text: `${t.rel} is not there` });
    const above = runOrder(
      tags
        .slice(0, i)
        .filter(x => x.kind === 'module')
        .map(x => x.rel),
      read,
    );
    const setAbove = new Map();
    for (const rel of above) for (const n of offeredBy(read(rel))) if (!setAbove.has(n)) setAbove.set(n, rel);
    const early = [...loadTimeUse(text).reads].filter(n => setAbove.has(n));
    if (early.length)
      out.push({
        code: 'CLASSIC_READS_AT_LOAD',
        text: `${t.rel} reads ${early.map(n => `${n} (from ${setAbove.get(n)})`).join(', ')} as it loads`,
      });
    const sets = setsWide(text);
    const readers = above.flatMap(rel => [...useOf(rel).reads].filter(n => sets.has(n)).map(n => `${rel} reads ${n}`));
    if (readers.length)
      out.push({
        code: 'CLASSIC_SETS_EARLY',
        text: `${t.rel} sets what a module above it reads as it loads: ${readers.join(', ')}`,
      });
  });

  for (const part of cycles(modules, read)) {
    const inPart = new Set(part);
    const used = part.flatMap(rel => {
      const imported = useOf(rel).imported;
      if (!imported.size) return [];
      const from = importsByName(read(rel), rel);
      return [...imported].filter(n => inPart.has(from.get(n))).map(n => `${rel} uses ${n} from ${from.get(n)}`);
    });
    if (used.length)
      out.push({ code: 'IMPORT_CYCLE_AT_LOAD', text: `${part.join(' → ')}: ${used.join(', ')}, as it loads` });
  }
  return out;
}

/* A module's import bindings: local name → the repo path it comes from. */
function importsByName(src, rel) {
  const { ast } = parse(src);
  const out = new Map();
  for (const st of ast.body) {
    if (st.type !== 'ImportDeclaration') continue;
    const p = resolveImport(st.source.value, '/' + rel);
    for (const s of st.specifiers) if (p) out.set(s.local.name, p.slice(1));
  }
  return out;
}
