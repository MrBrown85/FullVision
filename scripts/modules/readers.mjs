// scripts/modules/readers.mjs: the global names the tests set, which unbridge.mjs must leave alone.
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { analyze as scopes } from 'eslint-scope';

const CODE = /\.(?:m|c)?js$/;
const SKIP = /^tests\/fixtures\//;

/* The global object, as a test names it. */
const GLOBAL = new Set(['window', 'globalThis', 'global', 'self']);
const isTheGlobal = n => !!n && n.type === 'Identifier' && GLOBAL.has(n.name);
const IDENT = /^[A-Za-z_$][\w$]*$/;
const keyOf = p => (p.type === 'Property' && !p.computed ? p.key.name || String(p.key.value) : null);

/**
 * The names a test sets on the global object, to stub an app function or reset its
 * state, as Map(name → the tests that set it). A test sets a name by:
 *   - a bare `X = …` (or `X++`, `X += …`) to a name none of its own scopes declares;
 *   - `window.X = …`, `globalThis.X = …`, `global['X'] = …` (`self` too);
 *   - `vi.spyOn(globalThis, 'X')`, `Object.defineProperty(window, 'X', …)`;
 *   - `Object.assign(globalThis, { X, … })`, `Object.defineProperties(window, { X: … })`.
 * A test that sets globals by a name it works out (`globalThis[fn] = mocks[fn]`, `Object.assign(window, mocks)`)
 * cannot be read exactly, so every key of every object in it, and every string in it that is a name, counts as set:
 * more names than it sets, never fewer. A name counted that the test does not set costs only a getter and setter
 * that behave as the global did. Browser specs count too: their page scripts stub the page's globals.
 */
export function testSets(repo) {
  const out = new Map();
  const note = (name, rel) => {
    const had = out.get(name) || [];
    if (!had.includes(rel)) out.set(name, [...had, rel]);
  };
  const info = new Map();
  for (const rel of repo.list().filter(f => /^(tests|e2e|e2e-real)\//.test(f) && CODE.test(f) && !SKIP.test(f))) {
    let ast;
    try {
      ast = acorn.parse(repo.read(rel), {
        ecmaVersion: 'latest',
        sourceType: 'module',
        allowHashBang: true,
        ranges: true,
      });
    } catch {
      continue;
    }
    for (const r of scopes(ast, { ecmaVersion: 2026, sourceType: 'module', range: true }).globalScope.through)
      if (r.isWrite()) note(r.identifier.name, rel);
    let worksOut = false;
    let setsByName = false; // `globalThis[name] = …`: a helper that sets the names it is handed
    const named = new Set();
    /* A name the test gives the global object (`const w = window`, as e2e/mobile-pull-refresh.spec.js's page script
       does, then `w.X = …`) is the global object too. Any binding of that name anywhere in the file counts, so a
       same-named variable elsewhere adds names, never hides one. */
    const aliases = new Set();
    walk.full(ast, n => {
      if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && isTheGlobal(n.init)) aliases.add(n.id.name);
      if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier' && isTheGlobal(n.right))
        aliases.add(n.left.name);
    });
    const isGlobal = n => isTheGlobal(n) || (!!n && n.type === 'Identifier' && aliases.has(n.name));
    walk.full(ast, n => {
      if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && isGlobal(n.left.object)) {
        const k = n.left.property;
        if (!n.left.computed) note(k.name, rel);
        else if (k.type === 'Literal' && typeof k.value === 'string') note(k.value, rel);
        else worksOut = setsByName = true;
      }
      // A test's own helper given the global object and a name, as tests/student-page-draw-once.test.js's
      // spy(globalThis, 'withMissingLeftOut') (`owner[name] = …` inside it): the name counts as set.
      if (
        n.type === 'CallExpression' &&
        n.arguments.length >= 2 &&
        isGlobal(n.arguments[0]) &&
        n.arguments[1].type === 'Literal' &&
        typeof n.arguments[1].value === 'string' &&
        IDENT.test(n.arguments[1].value)
      )
        note(n.arguments[1].value, rel);
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed) {
        const method = n.callee.property.name;
        const [on, what] = n.arguments;
        if (isGlobal(on) && (method === 'spyOn' || method === 'defineProperty')) {
          if (what && what.type === 'Literal' && typeof what.value === 'string') note(what.value, rel);
          else worksOut = true;
        }
        if (isGlobal(on) && n.callee.object.name === 'Object' && /^(assign|defineProperties)$/.test(method))
          for (const o of n.arguments.slice(1))
            if (o.type === 'ObjectExpression' && o.properties.every(keyOf))
              o.properties.forEach(p => note(keyOf(p), rel));
            else worksOut = true;
      }
      if (n.type === 'Property' && keyOf(n)) named.add(keyOf(n));
      if (n.type === 'Literal' && typeof n.value === 'string' && IDENT.test(n.value)) named.add(n.value);
    });
    if (worksOut) for (const k of named) note(k, rel);
    info.set(rel, { setsByName, named, ast });
  }
  /* A helper that works out the names it sets (tests/helpers/pin-writer-calls.js: `globalThis[name] = …` for each
     name it is handed, and for the names it reads from another test's text) sets every name-like string of each test
     that imports it, and of each test file it reads by a literal path. */
  const helpers = [...info].filter(([k, v]) => v.setsByName && k.startsWith('tests/helpers/')).map(([k]) => k);
  for (const helper of helpers) {
    walk.full(info.get(helper).ast, n => {
      const a = n.type === 'CallExpression' && n.arguments[0];
      if (a && a.type === 'Literal' && typeof a.value === 'string' && info.has(a.value))
        for (const k of info.get(a.value).named) note(k, helper);
    });
    for (const [rel, v] of info)
      if (v.ast.body.some(st => st.type === 'ImportDeclaration' && joinRel(rel, st.source.value) === helper))
        for (const k of v.named) note(k, rel);
  }
  return out;
}

/* A relative import's path from a repo file, as a repo path ('tests/a.test.js' + './helpers/b.js' → 'tests/helpers/b.js'). */
function joinRel(from, spec) {
  if (typeof spec !== 'string' || !spec.startsWith('.')) return null;
  const parts = from.split('/').slice(0, -1);
  for (const p of spec.split('/')) {
    if (p === '..') parts.pop();
    else if (p !== '.') parts.push(p);
  }
  return parts.join('/');
}
