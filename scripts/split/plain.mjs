// scripts/split/plain.mjs — cut.mjs for a plain top-level script (no closure,
// `shared/data.ts`, `teacher/ui.ts`): the cut, and its proof. cut.mjs calls it
// when the file is not one closure.
//
//   node scripts/split/cut.mjs shared/data.ts --to shared/data-report-notes.ts \
//     --lines 5421-5960 --title "Rubric criterion notes … Note for the Report" [--dry]
//   node scripts/split/cut.mjs shared/data.ts --prove origin/main --piece shared/data-report-notes.ts
//
// THE CUT moves the picked top-level statements, with the comment and blank
// lines each owns (the lines after the statement before it), as text to the
// new file. The new file starts with `// @ts-check`, a header comment, and the
// old file's directive prologue ('use strict') if it had one. One comment line
// is left in the main file where each run of lines was. Nothing else is
// written: the cut prints every page that must load the new file (and on which
// side of the main file), and every other file that names the main file
// (tests/setup.js, lint lists, sw.js …), to change by hand.
// A plain script is a classic one and keeps its own tag (rule 9 refuses a
// module): the pages' modules run from one entry each, which a split of a
// module changes instead (scripts/split/cut.mjs, entriesWithPiece).
//
// THE PROOF. One script S became two, E (the one that loads first) and L
// (second), next to each other on every page. It reads everything from git:
// S from `git merge-base <base> HEAD`, the two files and every page and
// script it looks at from HEAD, and it refuses when the working tree differs
// from HEAD in any file it reads (rule 8). The base must be an ancestor of
// HEAD, and base..HEAD is proved as a whole: the report says how many commits
// that is. PROVED means: each page at HEAD behaves as it would with S in the
// two files' place. The only changes allowed between the base and HEAD are
// the main file, the new file, each page's one tag, tests/setup*.js,
// tests/size-baseline/**, the guard tests' file lists and the scripts that
// list every data file (scripts/lint-ratchet.mjs, scripts/eval/app.mjs)
// gaining only strings naming the new file, and docs/ARCHITECTURE.md gaining
// only whole lines naming it; a test that reads the main file by path may change only when a commit
// names it (`Split-tests-repointed: <files>`), for a person to review. Any
// other changed file is refused, and so is any change under scripts/split/ or
// .github/: the proof cannot loosen itself in the pull request it judges. CI
// (scripts/split/ci-proof.mjs) finds every split in a merge's diff and runs
// this on each.
//
// Statements are sorted into three kinds:
//   D  a function declaration, a `var` with no value, an empty statement.
//      Nothing happens where it stands; it exists from the script's start.
//   P  a declaration or `window.X = …` whose value is plain: a literal, a
//      function or arrow expression, an object or array of plain values (no
//      spread, no computed key), arithmetic on literals, `new Set()` (Map,
//      WeakMap, WeakSet) with no arguments, or the name of a function declared
//      in the same file that nothing assigns. It reads nothing, cannot throw,
//      and writes one name. `window.X` is P only when X is not one of the
//      window's own properties (WINDOW_OWN below, or on…). A BigInt literal
//      is not plain (1n + 1 throws).
//   L  everything else: it runs code, may read anything and may throw.
//
// The rules, each checked or refused:
//  1. Same statements. S's statements (after its prologue) are exactly the
//     main file's plus the new file's, each the same tree (positions and
//     comments aside, a template's raw text compared), each file in S's order.
//  2. Hoisting is per script. Start from every L statement of E (it runs while
//     L does not exist yet) and from every name of S that the page's earlier
//     code mentions (below); follow every name each reaches, through the whole
//     text of the statements that declare it (callbacks too: conservative). If
//     that reaches a name L declares or sets with a P (N_L), refuse and name
//     the chain. Reached code that uses window[…] with a key it computes,
//     eval, Function or `with` is refused: the chain cannot be followed.
//  3. Load-time order. Every L statement of E came before every L statement of
//     L in S. A P of E that came after an L of L in S: that L must not reach
//     the P's name (it saw it unset before). A registration-only L (rule 6's
//     shape) is not a starting point here: it runs no code of S as it loads,
//     and a later statement that fires the event reaches the listener itself.
//  4. `var` hoisting is per script: N_L holds L's vars, lets, consts and
//     classes too, so rule 2 covers reading or assigning one early (a sloppy
//     assignment that would make a global the later `var` keeps). A top-level
//     let/const/class across scripts: E cannot reach L's (rule 2); a name
//     declared with let/const/class in either file and declared at top level
//     in any other script the page loads is refused (a clash throws at the
//     start of one script, which now stops half of S, not all).
//  5. Directives. S, the main file and the new file must have the same
//     directive prologue. All three are parsed as scripts.
//  6. An exception no longer stops the rest. In S a throw at load stops every
//     later statement; split, the other file still runs. So no statement that
//     does something (P or L) may follow, in S, an L of the other file that
//     could throw: if that L threw, it would now run where before it did not.
//     Refused, not argued: whether data.js can throw while loading
//     (localStorage refusing, a JSON.parse) is not something this tool can
//     see. One L counts as unable to throw: `if (typeof document !==
//     'undefined' && typeof document.addEventListener === 'function') { … }`
//     (or window) whose body only registers listeners, each with a string
//     event, a function and at most `true` or a plain object of literals, one
//     at a time or through `['a', 'b'].forEach(function (t) { …(t, …); })`.
//     The DOM's addEventListener throws for none of those arguments. A file of
//     D only (functions) never trips this rule.
//  7. Pages. Every HTML file in the repo at HEAD that loads the main file loads
//     the new one once, next to it (only white space and HTML comments
//     between), on the same side on every page, with the same attributes, and
//     neither has async, defer, nomodule or a type other than JavaScript.
//     Each page is its base version plus that one tag. No page loads the new
//     file without the main one. sw.js, netlify.toml and the edge functions
//     must name the new file wherever they name the main one (outside
//     comments); sw.js's precache list itself is built from the pages' tags.
//     Loaders in JavaScript: a file outside the tests that builds a script
//     element or calls importScripts and names the main file is refused (it
//     may load it where no tag shows); tests/setup*.js must load the new file
//     on the proven side; other test files that load it by path are listed as
//     not covered. The tag reader keeps a repeated attribute's first value, as
//     a browser does, and refuses any repeated attribute; `<!-->` and `<!--->`
//     are whole comments.
//     The gap. Between the two files the browser may run other tasks:
//     promise callbacks, timers and listeners set earlier, an async script.
//     The earlier code (each page's HTML before the pair, every script it
//     loads before the pair, every async script) is read for the names of S
//     it mentions (identifiers, property names, words in strings). An earlier
//     script of declarations only (D and P: an earlier piece of the same file)
//     sets nothing going, so its declarations are followed instead of its
//     words counted; that is what lets a second cut prove. The
//     original page could have run that code before S or after S, never in
//     the middle, so one of the two must hold for all of it: it reaches no
//     name of the later file, and the later file has no L (as if after S); or
//     it reaches no name of the earlier file, and the earlier file has no L
//     (as if before S; then only the earlier file's code is followed, since
//     the later file's has not run). And when both files have an L, refuse: a timer or
//     listener the earlier file sets could now run before the later file's
//     load-time code.
//  8. The commit, not the working tree (above).
//  9. Parsing is acorn's script mode, ecmaVersion latest, as the other split
//     tools: `<!--` and `-->` are comments, as in a browser's classic script.
//     Rule 7 refuses type=module, so no page reads either file as a module.
// 10. Duplicates. A name declared or set by a P in both files is refused, and
//     so is a function declared in a block at the top level (Annex B gives it
//     a global name this tool does not model), and any use of
//     document.currentScript in either file (it names a different script now).
//     A top-level var or function named for one of the window's own properties
//     (WINDOW_OWN, or on…) is refused: the window's setter runs code.
//
// The two files may not use window (or globalThis, self, top, parent, frames,
// the top-level this) as a value: only window.x, typeof window and
// comparisons. Refused anywhere in them: `this` inside a function that is not
// an arrow (a sloppy function's or a listener's this is the window); a member
// chain through window, self, top, parent, globalThis, frames, defaultView or
// opener; eval and Function in any position ((0, eval), window.eval) and
// x.constructor(…). A string that is a name ('format') counts as a reference.
//
// What it cannot see, and assumes: earlier code on the page reaching a name
// through text it builds at run time (window['get' + x]), an alias of window,
// or a list of the window's properties; a script injected at run time by earlier
// code from somewhere other than the page's tags (Sentry's, from its CDN); a
// window property a browser adds after WINDOW_OWN was written, with a setter
// that throws or acts; Set, Map, WeakMap or WeakSet replaced by earlier code;
// timers given a string to evaluate; running out of memory or stack; error
// line numbers and stack text, which move with the lines; a page built at
// deploy time rather than kept in the repo (none loads data.js today);
// EventTarget.prototype.addEventListener or Array.prototype.forEach replaced
// by earlier code with something that throws.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as acorn from 'acorn';
import { sourceTypeOf } from '../source-type.mjs';
import { analyze as scopes } from 'eslint-scope';
import { parse, setParents } from './analyze.mjs';

const POSITION = new Set(['start', 'end', 'loc', 'range', 'parent']);
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self', 'top', 'parent', 'frames']);
/* Property names that may lead to the global object. */
const WINDOW_ROUTES = new Set(['window', 'self', 'top', 'parent', 'globalThis', 'frames', 'defaultView', 'opener']);
const BUILT_IN_EMPTY = new Set(['Set', 'Map', 'WeakMap', 'WeakSet']);
/* The window's own properties: assigning one can throw or act (location
   navigates, name persists, on… installs a handler). Any of these, and any
   name starting with "on", makes `window.X = …` an L. */
const WINDOW_OWN = new Set(
  (
    'window self document name location history navigation customElements locationbar menubar personalbar ' +
    'scrollbars statusbar toolbar status closed frames length top opener parent frameElement navigator ' +
    'clientInformation origin external screen innerWidth innerHeight scrollX pageXOffset scrollY pageYOffset ' +
    'visualViewport screenX screenLeft screenY screenTop outerWidth outerHeight devicePixelRatio event ' +
    'defaultStatus defaultstatus localStorage sessionStorage indexedDB crypto caches performance ' +
    'isSecureContext crossOriginIsolated trustedTypes speechSynthesis scheduler globalThis cookieStore ' +
    'documentPictureInPicture launchQueue sharedStorage fence credentialless originAgentCluster'
  ).split(' '),
);

/* ── Comparing statements ───────────────────────────────────── */

/** The same program text: positions, comments and a literal's spelling aside. */
export function sameNode(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return typeof a === 'number' && typeof b === 'number' ? Object.is(a, b) : a === b;
  }
  if (a instanceof RegExp || b instanceof RegExp) return String(a) === String(b);
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameNode(x, b[i]));
  }
  if (a.type !== b.type) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (POSITION.has(k)) continue;
    if (a.type === 'Literal' && k === 'raw') continue;
    if (!sameNode(a[k], b[k])) return false;
  }
  return true;
}

/* ── One file, studied ──────────────────────────────────────── */

const lineOf = n => (n && n.loc ? n.loc.start.line : '?');

/** Parse one plain script and record, per top-level statement, what it declares and reaches. */
export function study(src, file) {
  let parsed;
  try {
    parsed = parse(src);
  } catch (e) {
    throw new Refusal(9, `${file} does not parse as a script: ${e.message}`);
  }
  const { ast } = parsed;
  // This proof is about classic scripts, where a top-level name is a global; a module's names are not.
  if (ast.sourceType === 'module') throw new Refusal(9, `${file} is a module, not a script`);
  setParents(ast, null);
  const manager = scopes(ast, { ecmaVersion: 2026, sourceType: 'script', range: true });
  const g = manager.globalScope;
  let k = 0;
  while (k < ast.body.length && ast.body[k].type === 'ExpressionStatement' && ast.body[k].directive !== undefined) k++;
  const prologue = ast.body.slice(0, k);
  const body = ast.body.slice(k);
  const stmts = body.map(node => ({
    file,
    node,
    line: lineOf(node),
    declares: new Set(),
    lexical: new Set(),
    refs: new Set(),
    writes: new Set(), // window.X = … and implicit globals, anywhere in the statement
    dynamic: null,
    kind: 'L',
    target: null,
  }));
  const at = pos => {
    let lo = 0;
    let hi = body.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (pos < body[mid].start) hi = mid - 1;
      else if (pos >= body[mid].end) lo = mid + 1;
      else return mid;
    }
    return -1;
  };
  const writtenNames = new Set();
  const globalIds = new Set();
  for (const v of g.variables) {
    for (const def of v.defs) {
      const i = at(def.name.range[0]);
      if (i < 0) continue;
      stmts[i].declares.add(v.name);
      if (def.type === 'ClassName' || (def.type === 'Variable' && def.parent.kind !== 'var'))
        stmts[i].lexical.add(v.name);
    }
  }
  for (const sc of manager.scopes) {
    for (const ref of sc.references) {
      if (ref.resolved && ref.resolved.scope !== g) continue;
      const i = at(ref.identifier.range[0]);
      if (i < 0) continue;
      globalIds.add(ref.identifier);
      stmts[i].refs.add(ref.identifier.name);
      if (ref.isWrite()) {
        writtenNames.add(ref.identifier.name);
        if (!ref.resolved) stmts[i].writes.add(ref.identifier.name);
      }
    }
  }
  const problems = [];
  const fnDecls = new Set(body.filter(n => n.type === 'FunctionDeclaration').map(n => n.id.name));
  stmts.forEach(st => {
    walk(st.node, node => {
      if (node.type === 'FunctionDeclaration' && node !== st.node && !enclosingFunction(node, ast))
        problems.push({
          rule: 10,
          text: `${file}:${lineOf(node)} declares function ${node.id.name} inside a block at the top level (Annex B)`,
        });
      if (node.type === 'WithStatement') st.dynamic = st.dynamic || `uses with at line ${lineOf(node)}`;
      /* eval and Function in any position: called, passed, (0, eval),
         window.eval, and x.constructor, which reaches Function. */
      if (node.type === 'Identifier' && globalIds.has(node) && (node.name === 'eval' || node.name === 'Function'))
        st.dynamic = st.dynamic || `uses ${node.name} at line ${lineOf(node)}`;
      if (node.type === 'MemberExpression' && ['eval', 'Function', 'constructor'].includes(memberName(node)))
        st.dynamic = st.dynamic || `uses .${memberName(node)} at line ${lineOf(node)}`;
      /* Any chain ending in a name of the global object (window.self,
         document.defaultView, x.parent) may be the window. */
      if (node.type === 'MemberExpression' && WINDOW_ROUTES.has(memberName(node)))
        st.dynamic = st.dynamic || `reaches .${memberName(node)}, which may be the window, at line ${lineOf(node)}`;
      /* this inside a function: the window in a sloppy call, and the window
         (or the element) in a listener, strict or not. */
      if (node.type === 'ThisExpression' && enclosingFunction(node, null, true))
        st.dynamic = st.dynamic || `uses this inside a function at line ${lineOf(node)}, which may be the window`;
      /* A string that is a name: Object.defineProperty(window, 'x', …),
         Reflect.get(self, 'x'). Counted as a reference (conservative). */
      if (node.type === 'Literal' && typeof node.value === 'string' && /^[A-Za-z_$][\w$]*$/.test(node.value))
        st.refs.add(node.value);
      /* The global object used as a value (passed, kept, listed) can reach
         any name: only x.y, typeof x and comparisons are followed. */
      const asValue = n => {
        const p = n.parent;
        if (p.type === 'MemberExpression' && p.object === n) return false;
        if (p.type === 'UnaryExpression' && p.operator === 'typeof') return false;
        if (p.type === 'BinaryExpression' && /^[!=]==?$/.test(p.operator)) return false;
        return true;
      };
      if (node.type === 'Identifier' && GLOBAL_OBJECTS.has(node.name) && globalIds.has(node) && asValue(node))
        st.dynamic = st.dynamic || `uses ${node.name} as a value at line ${lineOf(node)}`;
      if (node.type === 'ThisExpression' && !enclosingFunction(node, null, true) && asValue(node))
        st.dynamic = st.dynamic || `uses the top-level this as a value at line ${lineOf(node)}`;
      if (node.type === 'MemberExpression') {
        const name = memberName(node);
        if (name === 'currentScript')
          problems.push({ rule: 10, text: `${file}:${lineOf(node)} reads document.currentScript` });
        const obj = node.object;
        const onGlobal =
          (obj.type === 'Identifier' && GLOBAL_OBJECTS.has(obj.name) && globalIds.has(obj)) ||
          (obj.type === 'ThisExpression' && !enclosingFunction(node, null, true));
        if (onGlobal) {
          if (name === null) st.dynamic = st.dynamic || `reads window[…] with a computed key at line ${lineOf(node)}`;
          else {
            st.refs.add(name);
            const p = node.parent;
            if (p && p.type === 'AssignmentExpression' && p.left === node) st.writes.add(name);
          }
        }
      }
    });
  });
  return { file, ast, prologue, body, stmts, writtenNames, fnDecls, problems };
}

class Refusal extends Error {
  constructor(rule, text) {
    super(text);
    this.rule = rule;
  }
}

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const v = node[key];
    if (Array.isArray(v)) v.forEach(c => walk(c, visit));
    else if (v && typeof v.type === 'string') walk(v, visit);
  }
}

/* The nearest function around node, below stop. With noArrows, arrows do
   not count (they keep the outer `this`). */
function enclosingFunction(node, stop, noArrows = false) {
  for (let n = node.parent; n && n !== stop; n = n.parent) {
    if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression') return n;
    if (!noArrows && n.type === 'ArrowFunctionExpression') return n;
  }
  return null;
}

/* x.name or x['name']: the name, or null when the key is computed. */
function memberName(m) {
  if (!m.computed) return m.property.type === 'Identifier' ? m.property.name : null;
  return m.property.type === 'Literal' && typeof m.property.value === 'string' ? m.property.value : null;
}

/* ── Sorting statements: D, P, L ────────────────────────────── */

function classify(info, allWritten, allDeclared) {
  const pure = e => {
    if (!e) return true;
    switch (e.type) {
      case 'Literal':
        return !e.bigint; // a BigInt mixes badly with numbers: an L
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        return true;
      case 'TemplateLiteral':
        return e.expressions.length === 0;
      case 'Identifier':
        return info.fnDecls.has(e.name) && !allWritten.has(e.name);
      case 'ArrayExpression':
        return e.elements.every(x => x === null || (x.type !== 'SpreadElement' && pure(x)));
      case 'ObjectExpression':
        return e.properties.every(
          p =>
            p.type === 'Property' &&
            (!p.computed || (p.key.type === 'Literal' && typeof p.key.value !== 'object')) &&
            pure(p.value),
        );
      case 'UnaryExpression':
        return ['-', '+', '!', '~', 'void'].includes(e.operator) && arith(e.argument);
      case 'BinaryExpression':
        return arith(e);
      case 'NewExpression':
        return (
          e.callee.type === 'Identifier' &&
          BUILT_IN_EMPTY.has(e.callee.name) &&
          !allDeclared.has(e.callee.name) &&
          !allWritten.has(e.callee.name) &&
          e.arguments.length === 0
        );
      default:
        return false;
    }
  };
  /* Arithmetic on literal primitives: no object, so no valueOf to call. */
  const arith = e => {
    if (e.type === 'Literal') return !e.regex && !e.bigint && typeof e.value !== 'object';
    if (e.type === 'UnaryExpression') return ['-', '+', '!', '~'].includes(e.operator) && arith(e.argument);
    if (e.type === 'BinaryExpression')
      return (
        ['+', '-', '*', '/', '%', '**', '|', '&', '^', '<<', '>>', '>>>'].includes(e.operator) &&
        arith(e.left) &&
        arith(e.right)
      );
    return false;
  };
  /* `if (typeof document !== 'undefined' && typeof document.addEventListener
     === 'function') document.addEventListener('name', fn[, true or { … }]);`
     (or window): an L that cannot throw (rule 6 only). The DOM's
     addEventListener throws for none of these arguments. */
  const guard = (t, obj) => {
    if (t.type === 'LogicalExpression' && t.operator === '&&') return guard(t.left, obj) && guard(t.right, obj);
    const isAel = m =>
      m.type === 'MemberExpression' &&
      !m.computed &&
      m.property.name === 'addEventListener' &&
      m.object.type === 'Identifier' &&
      m.object.name === obj;
    if (isAel(t)) return true;
    if (t.type !== 'BinaryExpression' || !['===', '!==', '==', '!='].includes(t.operator)) return false;
    const ty = t.left.type === 'UnaryExpression' && t.left.operator === 'typeof' ? t.left.argument : null;
    const lit = t.right.type === 'Literal' ? t.right.value : null;
    if (!ty) return false;
    if (ty.type === 'Identifier' && ty.name === obj) return lit === 'undefined' && t.operator.startsWith('!');
    return isAel(ty) && lit === 'function' && t.operator.startsWith('=');
  };
  const plainOpt = o =>
    !o ||
    (o.type === 'Literal' && typeof o.value === 'boolean') ||
    (o.type === 'ObjectExpression' &&
      o.properties.every(p => p.type === 'Property' && !p.computed && p.value.type === 'Literal'));
  const isFn = f =>
    f &&
    (f.type === 'FunctionExpression' || f.type === 'ArrowFunctionExpression' || (f.type === 'Identifier' && pure(f)));
  /* obj.addEventListener(event, fn[, opt]), event a string or `param`. */
  const register = (e, obj, param) =>
    e.type === 'CallExpression' &&
    e.callee.type === 'MemberExpression' &&
    !e.callee.computed &&
    e.callee.property.name === 'addEventListener' &&
    e.callee.object.type === 'Identifier' &&
    e.callee.object.name === obj &&
    e.arguments.length >= 2 &&
    e.arguments.length <= 3 &&
    ((e.arguments[0].type === 'Literal' && typeof e.arguments[0].value === 'string') ||
      (param && e.arguments[0].type === 'Identifier' && e.arguments[0].name === param)) &&
    isFn(e.arguments[1]) &&
    plainOpt(e.arguments[2]);
  /* One registration, or ['a', 'b'].forEach(function (t) { obj.addEventListener(t, …); }). */
  const registers = (st, obj) => {
    if (st.type !== 'ExpressionStatement') return false;
    const e = st.expression;
    if (register(e, obj, null)) return true;
    if (e.type !== 'CallExpression' || e.callee.type !== 'MemberExpression' || e.callee.computed) return false;
    if (e.callee.property.name !== 'forEach' || e.arguments.length !== 1) return false;
    const arr = e.callee.object;
    const cb = e.arguments[0];
    return (
      arr.type === 'ArrayExpression' &&
      arr.elements.every(x => x && x.type === 'Literal' && typeof x.value === 'string') &&
      (cb.type === 'FunctionExpression' || cb.type === 'ArrowFunctionExpression') &&
      cb.params.length === 1 &&
      cb.params[0].type === 'Identifier' &&
      cb.body.type === 'BlockStatement' &&
      cb.body.body.length === 1 &&
      cb.body.body[0].type === 'ExpressionStatement' &&
      register(cb.body.body[0].expression, obj, cb.params[0].name)
    );
  };
  const listenerSetup = n => {
    if (n.type !== 'IfStatement' || n.alternate) return false;
    const body = n.consequent.type === 'BlockStatement' ? n.consequent.body : [n.consequent];
    for (const obj of ['document', 'window']) {
      if (allDeclared.has(obj) || allWritten.has(obj)) continue;
      if (body.length && body.every(st => registers(st, obj)) && guard(n.test, obj)) return true;
    }
    return false;
  };
  for (const st of info.stmts) {
    const n = st.node;
    st.noThrow = false;
    if (n.type === 'FunctionDeclaration' || n.type === 'EmptyStatement') st.kind = 'D';
    else if (listenerSetup(n)) st.noThrow = true;
    else if (n.type === 'VariableDeclaration' && n.kind === 'var' && n.declarations.every(d => !d.init)) st.kind = 'D';
    else if (n.type === 'VariableDeclaration' && n.declarations.every(d => d.id.type === 'Identifier' && pure(d.init)))
      st.kind = 'P';
    else if (n.type === 'ExpressionStatement' && n.expression.type === 'AssignmentExpression') {
      const e = n.expression;
      const l = e.left;
      const name = l.type === 'MemberExpression' ? memberName(l) : null;
      const onWindow = l.type === 'MemberExpression' && l.object.type === 'Identifier' && l.object.name === 'window';
      if (
        e.operator === '=' &&
        onWindow &&
        name &&
        !WINDOW_OWN.has(name) &&
        !/^on/i.test(name) &&
        !allDeclared.has('window') &&
        pure(e.right)
      ) {
        st.kind = 'P';
        st.target = name;
      }
    }
  }
}

/* The names a statement gives the global object: what it declares, or the
   window property a P sets. */
const namesOf = st => (st.target ? [...st.declares, st.target] : [...st.declares]);

/* ── The proof ──────────────────────────────────────────────── */

/**
 * The proof's core, on texts. `pages`: [{ file, before, after }] HTML at the
 * base and at HEAD for every page that loads either file at either. `read`:
 * a script's text at HEAD by repo path, or null. Returns
 * { ok, side, moved, kept, common: [problems], sides: { after, before }, pages }.
 */
export function provePlain({ before, main, piece, mainFile, pieceFile, pages, read }) {
  const common = [];
  const fail = (rule, text) => common.push({ rule, text });
  let S, M, P;
  try {
    S = study(before, `${mainFile} (base)`);
    M = study(main, mainFile);
    P = study(piece, pieceFile);
  } catch (e) {
    if (e instanceof Refusal) return result({ common: [{ rule: e.rule, text: e.message }] });
    throw e;
  }
  common.push(...M.problems, ...P.problems);

  /* Rule 5: the same directive prologue in all three. */
  const dirs = x => x.prologue.map(s => s.directive).join(' | ');
  if (dirs(M) !== dirs(S) || dirs(P) !== dirs(S))
    fail(
      5,
      `the directive prologue differs: base [${dirs(S) || 'none'}], ${mainFile} [${dirs(M) || 'none'}], ${pieceFile} [${dirs(P) || 'none'}]`,
    );

  /* Rule 1: S's statements are the two files' statements, each in order. */
  const order = []; // for each S statement: { st, pos }
  let m = 0;
  let p = 0;
  for (const node of S.body) {
    if (m < M.body.length && sameNode(node, M.body[m])) order.push(M.stmts[m++]);
    else if (p < P.body.length && sameNode(node, P.body[p])) order.push(P.stmts[p++]);
    else {
      fail(
        1,
        `the base statement at line ${lineOf(node)} is neither ${mainFile}'s next statement (line ${m < M.body.length ? lineOf(M.body[m]) : 'end'}) ` +
          `nor ${pieceFile}'s (line ${p < P.body.length ? lineOf(P.body[p]) : 'end'}): changed, dropped or out of order`,
      );
      return result({ common });
    }
  }
  if (m !== M.body.length) fail(1, `${mainFile} has a statement the base did not (line ${lineOf(M.body[m])})`);
  if (p !== P.body.length) fail(1, `${pieceFile} has a statement the base did not (line ${lineOf(P.body[p])})`);
  if (common.some(x => x.rule === 1)) return result({ common });
  order.forEach((st, i) => (st.pos = i));
  if (!P.body.length) fail(1, `${pieceFile} holds no statement`);

  /* Kinds need both files: a name assigned in either is not a fixed function. */
  const allWritten = new Set([...M.writtenNames, ...P.writtenNames]);
  const allDeclared = new Set([...M.stmts, ...P.stmts].flatMap(st => [...st.declares]));
  classify(M, allWritten, allDeclared);
  classify(P, allWritten, allDeclared);

  /* Rule 10: a top-level name that is one of the window's own properties
     (var name, var status, function onload) runs the window's setter. */
  for (const X of [M, P])
    for (const st of X.stmts)
      for (const n of st.declares)
        if (WINDOW_OWN.has(n) || /^on/i.test(n))
          fail(10, `${X.file}:${st.line} declares ${n}, a property of the window, whose setter runs code`);

  /* Rule 10: no name declared or set by a P in both files. */
  const names = x => new Set(x.stmts.flatMap(namesOf));
  const NM = names(M);
  const NP = names(P);
  for (const n of NP) if (NM.has(n)) fail(10, `${n} is declared or set in both ${mainFile} and ${pieceFile}`);

  /* Rule 7: the pages, and the earlier code each runs before the pair. */
  const pageReport = pages.map(pg => readPage(pg, mainFile, pieceFile, read));
  for (const r of pageReport) for (const t of r.problems) fail(7, `${r.file}: ${t}`);
  const loading = pageReport.filter(r => r.side);
  const sidesSeen = new Set(loading.map(r => r.side));
  if (!loading.length) fail(7, `no page loads ${mainFile} and ${pieceFile}`);
  if (sidesSeen.size > 1) fail(7, `pages disagree on the order: ${loading.map(r => `${r.file} ${r.side}`).join(', ')}`);
  const gapWords = new Set(loading.flatMap(r => [...r.gapWords]));
  const earlyDefs = [...new Set(loading.flatMap(r => r.earlyDefs))];

  /* Rule 4: a let, const or class in either file must not clash with a
     top-level name of any other script the pages load. */
  const others = new Map();
  for (const r of loading) for (const [n, w] of r.otherNames) if (!others.has(n)) others.set(n, w);
  for (const X of [M, P]) {
    for (const st of X.stmts) {
      for (const n of st.declares) {
        const o = others.get(n);
        if (o && (st.lexical.has(n) || o.lexical))
          fail(
            4,
            `${n} (${X.file}:${st.line}) is also declared at the top of ${o.file}, and one of them with let, const or class`,
          );
      }
    }
  }

  const sides = {
    after: sideChecks(M, P, order, gapWords, earlyDefs),
    before: sideChecks(P, M, order, gapWords, earlyDefs),
  };
  const side = sidesSeen.size === 1 ? [...sidesSeen][0] : null;
  return result({ common, sides, side, pages: pageReport, moved: P.body.length, kept: M.body.length });
}

function result({ common, sides = null, side = null, pages = [], moved = 0, kept = 0 }) {
  const sideOk = side && sides ? sides[side].length === 0 : false;
  return { ok: common.length === 0 && sideOk, common, sides, side, pages, moved, kept };
}

/* Rules 2, 3, 4 (hoisting), 6 and the gap, for one order: E loads first. */
function sideChecks(E, L, order, gapWords, earlyDefs = []) {
  const out = [];
  const fail = (rule, text) => out.push({ rule, text });
  /* name → the statements that may give it a value: those that declare it or
     set it with a P, and each L that mentions it and has run by then (an L
     can store a function under it, as `window.v2.save = function () { … }`
     does under v2). While E loads and in the gap only E exists, with the
     scripts that only declare that loaded before the pair (earlyDefs): L's
     statements are not followed, its names stop the search. While L loads
     (rule 3), both files exist. */
  const defsOf = files => {
    const m = new Map();
    const def = (n, st) => m.set(n, [...(m.get(n) || []), st]);
    for (const st of earlyDefs) for (const n of namesOf(st)) def(n, st);
    for (const X of files) {
      for (const st of X.stmts) {
        for (const n of namesOf(st)) def(n, st);
        if (st.kind === 'L') for (const n of st.refs) if (!st.declares.has(n)) def(n, st);
      }
    }
    return m;
  };
  const defsEarly = defsOf([E]);
  const defsLate = defsOf([E, L]);
  let defs = defsEarly;
  const NL = new Map();
  for (const st of L.stmts) for (const n of namesOf(st)) NL.set(n, st);
  const NE = new Set(E.stmts.flatMap(namesOf));

  /* Everything a set of starting points can reach, name by name. */
  const reachFrom = (starts, stop) => {
    const via = new Map(); // name → [previous name or null, statement it was reached in]
    const seenSt = new Set();
    const queue = [];
    const enter = (st, from) => {
      if (seenSt.has(st)) return;
      seenSt.add(st);
      if (st.dynamic) queue.push({ dynamic: st, from });
      for (const n of st.refs) {
        if (via.has(n)) continue;
        via.set(n, [from, st]);
        queue.push({ name: n });
      }
    };
    for (const s of starts) {
      if (s.st) enter(s.st, null);
      else if (!via.has(s.name)) {
        via.set(s.name, [null, null]);
        queue.push({ name: s.name });
      }
    }
    const hits = [];
    while (queue.length) {
      const q = queue.shift();
      if (q.dynamic) {
        hits.push({ dynamic: q.dynamic });
        continue;
      }
      if (stop && stop.has(q.name)) {
        hits.push({ name: q.name });
        continue;
      }
      for (const st of defs.get(q.name) || []) enter(st, q.name);
    }
    const chain = name => {
      const parts = [];
      let n = name;
      for (let guard = 0; n && guard < 50; guard++) {
        const [prev, st] = via.get(n) || [null, null];
        parts.unshift(st ? `${n} (${st.file}:${st.line})` : n);
        n = prev;
      }
      return parts.join(' → ');
    };
    return { via, hits, chain };
  };

  /* Rules 2 and 4: E's load-time code must not reach a name L declares or
     sets. */
  const eLoad = E.stmts.filter(st => st.kind === 'L');
  const lL = L.stmts.filter(st => st.kind === 'L');
  for (const st of eLoad) {
    const r = reachFrom([{ st }], NL);
    const dyn = r.hits.find(h => h.dynamic);
    if (dyn)
      fail(
        2,
        `${E.file}:${st.line} runs at load and reaches code that ${dyn.dynamic.dynamic} (${dyn.dynamic.file}:${dyn.dynamic.line}); the proof cannot follow it`,
      );
    const named = r.hits.filter(h => h.name);
    if (!named.length) continue;
    const d = NL.get(named[0].name);
    const isVar = d.node.type === 'VariableDeclaration';
    const what = isVar ? `the ${d.node.kind}` : d.kind === 'P' ? 'the value' : 'the function';
    const more =
      named.length > 1
        ? `, and ${named.length - 1} more of its names (${named
            .slice(1, 6)
            .map(h => h.name)
            .join(', ')}${named.length > 6 ? ' …' : ''})`
        : '';
    fail(
      isVar ? 4 : 2,
      `${E.file}:${st.line} runs at load and reaches ${named[0].name}: ${r.chain(named[0].name)}. ${what} ${named[0].name} is in ${L.file}, which now loads later${more}`,
    );
  }

  /* The gap (rule 7). Code from earlier on the page can run between the two
     files. The original page could have run it before S or after S, not in
     the middle. So either all of it reaches no name of L, and L only declares
     and sets plain values (it runs as if after S), or all of it reaches no
     name of E, and E only declares and sets plain values (as if before S).
     The search goes through E and the declaration-only scripts before the
     pair, never through L, which does not exist yet: when E is the new file,
     that leaves direct mentions of its names and calls through earlier
     declarations. */
  const allS = new Set([
    ...earlyDefs.flatMap(namesOf),
    ...NE,
    ...NL.keys(),
    ...E.stmts.flatMap(st => [...st.writes]),
    ...L.stmts.flatMap(st => [...st.writes]),
  ]);
  const gap = [...gapWords].filter(n => allS.has(n)).map(name => ({ name }));
  if (gap.length) {
    const asAfter = lL.length ? null : reachFrom(gap, NL);
    const asBefore = eLoad.length ? null : reachFrom(gap, NE);
    const clean = r => r && r.hits.length === 0;
    if (!clean(asAfter) && !clean(asBefore)) {
      const why = (r, own, other, runs) =>
        !r
          ? `${runs} runs code at load`
          : r.hits
              .slice(0, 3)
              .map(h =>
                h.dynamic
                  ? `it reaches code that ${h.dynamic.dynamic} (${h.dynamic.file}:${h.dynamic.line})`
                  : `it reaches ${h.name} in ${own} (${r.chain(h.name)})`,
              )
              .join('; ') + (r.hits.length > 3 ? ` (+${r.hits.length - 3} more)` : '');
      fail(
        7,
        `code that loads before the pair mentions ${gap
          .slice(0, 6)
          .map(g => g.name)
          .join(', ')}${gap.length > 6 ? ' …' : ''} and could run between the two files. ` +
          `Not as if after S: ${why(asAfter, L.file, E.file, L.file)}. Not as if before S: ${why(asBefore, E.file, L.file, E.file)}`,
      );
    }
  }
  /* A timer or listener E sets at load could run before L's load-time code. */
  if (lL.length && eLoad.length)
    fail(
      7,
      `${L.file} runs code at load (line ${lL[0].line}) and ${E.file} does too (line ${eLoad[0].line}): a timer or listener it sets could now run before ${L.file}'s`,
    );

  /* Rule 3: load-time order. */
  const eL = eLoad.map(st => st.pos);
  const lastE = eL.length ? Math.max(...eL) : -1;
  for (const st of lL) {
    if (st.pos < lastE) {
      const e = eLoad.find(x => x.pos > st.pos);
      fail(
        3,
        `${L.file}:${st.line} runs at load, and came before ${E.file}:${e.line}, which also runs at load; ${E.file} now runs all of it first`,
      );
    }
  }
  const reachOfL = new Map();
  for (const pst of E.stmts.filter(st => st.kind === 'P')) {
    for (const l of lL) {
      /* A registration-only L (rule 6's shape) runs no code of S while it
         loads; a later statement that fires the event reaches the listener
         itself, through document or window. */
      if (l.pos > pst.pos || l.noThrow) continue;
      if (!reachOfL.has(l)) {
        defs = defsLate;
        reachOfL.set(l, reachFrom([{ st: l }], null));
        defs = defsEarly;
      }
      const r = reachOfL.get(l);
      for (const n of namesOf(pst))
        if (r.via.has(n))
          fail(
            3,
            `${L.file}:${l.line} runs at load and reaches ${n}, which ${E.file}:${pst.line} sets later in the base and now sets first`,
          );
    }
  }

  /* Rule 6: a throw no longer stops the other file. */
  const bad = (A, B) => {
    const firstL = Math.min(...A.stmts.filter(st => st.kind === 'L' && !st.noThrow).map(st => st.pos), Infinity);
    const after = B.stmts.filter(st => st.kind !== 'D' && st.pos > firstL);
    if (after.length) {
      const l = A.stmts.find(st => st.pos === firstL);
      fail(
        6,
        `${A.file}:${l.line} runs at load and could throw; in the base that stopped ${after.length} later statement${after.length === 1 ? '' : 's'} now in ${B.file} (first at line ${after[0].line}${after[0].kind === 'P' ? ', which sets a value' : ', which runs code'}), which would now run anyway`,
      );
    }
  };
  bad(E, L);
  bad(L, E);

  return out;
}

/* ── Pages ──────────────────────────────────────────────────── */

/* Where an HTML comment that starts at c ends, as a browser reads it:
   `<!-->` and `<!--->` close at once; otherwise the first `-->` or `--!>`. */
export function commentEnd(html, c) {
  const k = c + 4;
  if (html.startsWith('>', k)) return k + 1;
  if (html.startsWith('->', k)) return k + 2;
  const a = html.indexOf('-->', k);
  const b = html.indexOf('--!>', k);
  const end = Math.min(a < 0 ? Infinity : a + 3, b < 0 ? Infinity : b + 4);
  return end === Infinity ? html.length : end;
}

/** Every <script> tag outside HTML comments: { start, end, attrs, repeated, content }.
    A repeated attribute keeps its first value, as a browser does, and is named in `repeated`. */
export function scriptTags(html) {
  const lower = html.toLowerCase();
  const tags = [];
  let i = 0;
  while (i < html.length) {
    const s = lower.indexOf('<script', i);
    if (s < 0) break;
    const c = lower.indexOf('<!--', i);
    if (c >= 0 && c < s) {
      i = commentEnd(html, c);
      continue;
    }
    if (!/[\s>/]/.test(html[s + 7] || '')) {
      i = s + 7;
      continue;
    }
    let j = s + 7;
    let q = null;
    for (; j < html.length; j++) {
      const ch = html[j];
      if (q) {
        if (ch === q) q = null;
      } else if (ch === '"' || ch === "'") q = ch;
      else if (ch === '>') break;
    }
    const attrs = {};
    const repeated = [];
    const re = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let a;
    const text = html.slice(s + 7, j);
    while ((a = re.exec(text))) {
      const name = a[1].toLowerCase();
      if (name in attrs) repeated.push(name);
      else attrs[name] = a[2] ?? a[3] ?? a[4] ?? '';
    }
    const close = lower.indexOf('</script', j + 1);
    const contentEnd = close < 0 ? html.length : close;
    const end = close < 0 ? html.length : lower.indexOf('>', close) + 1 || html.length;
    tags.push({ start: s, end, attrs, repeated, content: html.slice(j + 1, contentEnd) });
    i = end;
  }
  return tags;
}

/** A tag's src as a repo path, 'external', or null for an inline script. */
export function srcPath(page, src) {
  if (src === undefined) return null;
  const clean = src.replace(/[?#].*$/, '');
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(clean)) return 'external';
  if (clean.startsWith('/')) return path.posix.normalize(clean.slice(1));
  return path.posix.normalize(path.posix.join(path.posix.dirname(page), clean));
}

const JS_TYPES = new Set([
  '',
  'text/javascript',
  'application/javascript',
  'text/ecmascript',
  'application/ecmascript',
]);
const stripComments = html => {
  let out = '';
  let i = 0;
  for (let c = html.indexOf('<!--'); c >= 0; c = html.indexOf('<!--', i)) {
    out += html.slice(i, c);
    i = commentEnd(html, c);
  }
  return out + html.slice(i);
};

/* The words a piece of code mentions: identifiers, property names, and the
   words inside strings and templates. Comments are left out. */
export function mentions(src) {
  const words = new Set();
  const add = s => {
    for (const w of String(s).match(/[A-Za-z_$][\w$]*/g) || []) words.add(w);
  };
  try {
    for (const t of acorn.tokenizer(src, {
      ecmaVersion: 'latest',
      sourceType: sourceTypeOf(src),
      allowHashBang: true,
    })) {
      if (t.type.label === 'name' || t.type.label === 'string' || t.type.label === 'template') add(t.value);
    }
  } catch {
    add(src); // not tokenizable: every word counts
  }
  return words;
}

export function topNames(src, file) {
  const out = new Map();
  try {
    const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: sourceTypeOf(src), allowHashBang: true });
    for (const st of ast.body) {
      if (st.type === 'FunctionDeclaration') out.set(st.id.name, { file, lexical: false });
      else if (st.type === 'ClassDeclaration') out.set(st.id.name, { file, lexical: true });
      else if (st.type === 'VariableDeclaration')
        for (const d of st.declarations)
          for (const n of patternNames(d.id)) out.set(n, { file, lexical: st.kind !== 'var' });
    }
  } catch {
    // A script that does not parse declares nothing.
  }
  return out;
}

function patternNames(p) {
  if (!p) return [];
  if (p.type === 'Identifier') return [p.name];
  if (p.type === 'ObjectPattern')
    return p.properties.flatMap(x => patternNames(x.type === 'RestElement' ? x.argument : x.value));
  if (p.type === 'ArrayPattern') return p.elements.flatMap(patternNames);
  if (p.type === 'RestElement') return patternNames(p.argument);
  if (p.type === 'AssignmentPattern') return patternNames(p.left);
  return [];
}

/* One page: which side the new file is on, what loads before the pair, and
   what is wrong. */
function readPage(pg, mainFile, pieceFile, read) {
  const problems = [];
  const r = { file: pg.file, side: null, problems, gapWords: new Set(), earlyDefs: [], otherNames: new Map() };
  const tags = scriptTags(pg.after).map(t => ({ ...t, path: srcPath(pg.file, t.attrs.src) }));
  /* A src that ends in the main or new file's name but resolves, by the
     page's own path, to a file the commit does not hold: the page may be
     served from another address, so it may be loading one of them. */
  for (const t of tags) {
    const name = t.attrs.src
      ? t.attrs.src
          .replace(/[?#].*$/, '')
          .split('/')
          .pop()
      : null;
    const ours = [mainFile, pieceFile].find(f => f.split('/').pop() === name);
    if (ours && t.path !== ours && t.path !== 'external' && read(t.path) === null)
      problems.push(`loads ${t.attrs.src}, which may be ${ours} served from another address`);
  }
  if (/<base[\s>]/i.test(pg.after)) problems.push('has a <base> tag, which changes where its scripts load from');
  for (const t of tags)
    if (t.repeated.length) problems.push(`a <script> tag repeats ${t.repeated.join(', ')} (a browser keeps the first)`);
  const mains = tags.filter(t => t.path === mainFile);
  const pieces = tags.filter(t => t.path === pieceFile);
  const baseTags = pg.before === null ? [] : scriptTags(pg.before).map(t => srcPath(pg.file, t.attrs.src));
  if (!mains.length && !pieces.length) {
    if (baseTags.includes(mainFile)) problems.push(`loaded ${mainFile} at the base and no longer does`);
    return r;
  }
  if (mains.length !== 1) problems.push(`loads ${mainFile} ${mains.length} times`);
  if (pieces.length !== 1) problems.push(`loads ${pieceFile} ${pieces.length} times`);
  if (problems.length) return r;
  const [mt] = mains;
  const [pt] = pieces;
  const first = mt.start < pt.start ? mt : pt;
  const second = first === mt ? pt : mt;
  if (stripComments(pg.after.slice(first.end, second.start)).trim() !== '')
    problems.push(`has something between the ${mainFile} and ${pieceFile} tags`);
  const others = keys => Object.fromEntries(Object.entries(keys).filter(([k]) => k !== 'src'));
  if (
    JSON.stringify(Object.entries(others(mt.attrs)).sort()) !== JSON.stringify(Object.entries(others(pt.attrs)).sort())
  )
    problems.push(`the two tags' attributes differ`);
  for (const t of [mt, pt]) {
    for (const a of ['async', 'defer', 'nomodule']) if (a in t.attrs) problems.push(`a tag has ${a}`);
    if ('type' in t.attrs && !JS_TYPES.has(t.attrs.type.trim().toLowerCase()))
      problems.push(`a tag has type="${t.attrs.type}"`);
    if (t.content.trim()) problems.push('a tag has a src and a body');
  }
  /* The page is its base version plus the one new tag. */
  if (pg.before === null) problems.push('is new since the base');
  else {
    const lineStart = pg.after.lastIndexOf('\n', pt.start - 1) + 1;
    const lineEnd = pg.after.indexOf('\n', pt.end);
    const alone =
      pg.after.slice(lineStart, pt.start).trim() === '' &&
      pg.after.slice(pt.end, lineEnd < 0 ? undefined : lineEnd).trim() === '';
    const without = alone
      ? pg.after.slice(0, lineStart) + pg.after.slice(lineEnd < 0 ? pg.after.length : lineEnd + 1)
      : pg.after.slice(0, pt.start) + pg.after.slice(pt.end);
    if (without !== pg.before) problems.push(`differs from its base version by more than the ${pieceFile} tag`);
  }
  r.side = first === mt ? 'after' : 'before';

  /* The earlier code: the page before the pair, and every script it loads
     before the pair or with async. */
  for (const w of pg.after.slice(0, first.start).match(/[A-Za-z_$][\w$]*/g) || []) r.gapWords.add(w);
  tags.forEach(t => {
    const early = t.start < first.start;
    const js = !('type' in t.attrs) || JS_TYPES.has(t.attrs.type.trim().toLowerCase());
    if (t === mt || t === pt) return;
    let src = null;
    if (t.path === 'external') {
      if (early || 'async' in t.attrs)
        problems.push(`loads ${t.attrs.src} before the pair, which the proof cannot read`);
      return;
    }
    if (t.path) {
      src = read(t.path);
      if (src === null) {
        problems.push(`loads ${t.path}, which is not in the commit`);
        return;
      }
    } else src = t.content;
    /* An earlier script that only declares (D and P: functions, plain
       values, an earlier piece of the same file) sets nothing going: its
       code runs only when something calls it, so the proof follows its
       declarations rather than counting its words. */
    const only = early && t.path && !('async' in t.attrs) && js ? declarationsOnly(src, t.path) : null;
    if (only) r.earlyDefs.push(...only);
    else if (early || 'async' in t.attrs) for (const w of mentions(src)) r.gapWords.add(w);
    if (js)
      for (const [n, w] of topNames(src, t.path || `${pg.file} (inline)`))
        if (!r.otherNames.has(n)) r.otherNames.set(n, w);
  });
  return r;
}

/* The statements of a script that only declares, or null. */
function declarationsOnly(src, file) {
  let info;
  try {
    info = study(src, file);
  } catch {
    return null;
  }
  if (info.problems.length || info.prologue.length) return null;
  const declared = new Set(info.stmts.flatMap(st => [...st.declares]));
  /* A top-level name that is one of the window's own properties (onmessage,
     name …) runs the window's setter: giving it a function sets a handler
     that can run in the gap, so the script's words count after all. */
  if ([...declared].some(n => WINDOW_OWN.has(n) || /^on/i.test(n))) return null;
  classify(info, info.writtenNames, declared);
  return info.stmts.every(st => st.kind === 'D' || st.kind === 'P') ? info.stmts : null;
}

/* Files that must name the new file wherever they name the main one. */
/* Guard tests whose lists may name the new file (onlyRepointed), and nothing else. */
const GUARD_LISTS = new Set(['tests/grader-guard.test.js', 'tests/scores-memory-guard.test.js']);
/* Scripts that list every data file by name (lint, the eval harness): like
   the guard lists, they may only gain strings naming the new file. */
const NAME_LISTS = new Set(['scripts/lint-ratchet.mjs', 'scripts/eval/app.mjs']);
/* Docs that list the shared scripts in load order (tests/docs-sync.test.js
   holds docs/ARCHITECTURE.md to teacher/app.html's order): they may only
   gain whole lines naming the new file. */
const DOC_LISTS = new Set(['docs/ARCHITECTURE.md']);

/** `now` is `before` plus whole lines that name `piece`, and nothing else. */
export function onlyLinesNaming(before, now, piece) {
  if (before === null || now === null) return false;
  const name = piece.split('/').pop();
  return (
    now
      .split('\n')
      .filter(l => !l.includes(name))
      .join('\n') === before && now !== before
  );
}

export const ALSO_NAMES = /^(sw\.js|netlify\.toml|_headers|netlify\/edge-functions\/.+\.(?:js|ts))$/;

/** Does `text` name `file` outside comments? */
export function namesFile(name, text, file) {
  const needle = file;
  if (/\.toml$|_headers$/.test(name)) return text.split('\n').some(l => l.replace(/#.*$/, '').includes(needle));
  try {
    for (const t of acorn.tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true }))
      if ((t.type.label === 'string' || t.type.label === 'template') && String(t.value).includes(needle)) return true;
    return false;
  } catch {
    return text.includes(needle);
  }
}

/* ── Git ────────────────────────────────────────────────────── */

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
}

const TEST_FILE = /^(?:tests|e2e|e2e-real)\//;
const LOADER = /createElement\(\s*['"`]script['"`]\s*\)|importScripts\s*\(/;

/**
 * The proof from git: `ref` must be an ancestor of HEAD, and the proof covers
 * ref..HEAD as a whole. The main file at ref; the rest at HEAD. Refuses when
 * the working tree differs from HEAD in a file it reads, and when any file a
 * page loads changed between ref and HEAD other than the two files and each
 * page's one new tag. Test files may change; other files are listed as not
 * covered.
 */
export function proveFromGit(cwd, ref, mainFile, pieceFile) {
  const head = git(cwd, ['rev-parse', '--verify', 'HEAD^{commit}']).trim();
  const base = git(cwd, ['rev-parse', '--verify', `${ref}^{commit}`]).trim();
  let ancestor = true;
  try {
    git(cwd, ['merge-base', '--is-ancestor', base, head]);
  } catch {
    ancestor = false;
  }
  if (!ancestor) {
    return {
      ok: false,
      common: [
        {
          rule: 8,
          text: `${ref} is not an ancestor of HEAD: merge it into the branch first, or prove against git merge-base ${ref} HEAD`,
        },
      ],
      sides: null,
      side: null,
      pages: [],
      moved: 0,
      kept: 0,
      base,
      head,
      commits: 0,
      notCovered: [],
      testLoaders: [],
      checkedLists: [],
    };
  }
  const commits = Number(git(cwd, ['rev-list', '--count', `${base}..${head}`]).trim());
  const show = (rev, file) => {
    try {
      return git(cwd, ['show', `${rev}:${file}`]);
    } catch {
      return null;
    }
  };
  const readFiles = new Set([mainFile, pieceFile]);
  const atHead = file => {
    readFiles.add(file);
    return show(head, file);
  };
  const before = show(base, mainFile);
  const main = atHead(mainFile);
  const piece = atHead(pieceFile);
  const early = [];
  if (before === null) early.push({ rule: 8, text: `${mainFile} is not in the base commit` });
  if (main === null) early.push({ rule: 8, text: `${mainFile} is not in HEAD` });
  if (piece === null) early.push({ rule: 8, text: `${pieceFile} is not committed at HEAD` });
  if (show(base, pieceFile) !== null) early.push({ rule: 8, text: `${pieceFile} already exists at the base` });
  const list = rev => git(cwd, ['ls-tree', '-r', '--name-only', '-z', rev]).split('\0').filter(Boolean);
  const headFiles = list(head);
  const pages = [];
  const pageLoads = new Set(); // every local file any page loads by a tag
  for (const file of headFiles.filter(f => /\.html?$/i.test(f))) {
    const after = atHead(file);
    const b = show(base, file);
    if (after !== null) {
      for (const t of scriptTags(after)) {
        const p = srcPath(file, t.attrs.src);
        if (p && p !== 'external') pageLoads.add(p);
      }
      for (const m of after.matchAll(/<link\b[^>]*\bhref\s*=\s*["']?([^"'\s>]+)/gi)) {
        const p = srcPath(file, m[1]);
        if (p && p !== 'external') pageLoads.add(p);
      }
    }
    const loads = text =>
      text !== null && scriptTags(text).some(t => [mainFile, pieceFile].includes(srcPath(file, t.attrs.src)));
    if (loads(after) || loads(b)) pages.push({ file, before: b, after });
  }
  for (const file of list(base).filter(f => /\.html?$/i.test(f) && !headFiles.includes(f))) {
    const b = show(base, file);
    if (b && scriptTags(b).some(t => srcPath(file, t.attrs.src) === mainFile))
      early.push({ rule: 7, text: `${file} loaded ${mainFile} at the base and is gone` });
  }
  const r =
    early.length || before === null || main === null || piece === null
      ? { ok: false, common: early, sides: null, side: null, pages: [], moved: 0, kept: 0 }
      : provePlain({ before, main, piece, mainFile, pieceFile, pages, read: atHead });
  const fail = (rule, text) => {
    r.common.push({ rule, text });
    r.ok = false;
  };

  /* sw.js and the Netlify files name the new file wherever they name the main one. */
  const listed = [];
  for (const file of headFiles.filter(f => ALSO_NAMES.test(f))) {
    const text = atHead(file);
    if (text === null) continue;
    if (namesFile(file, text, mainFile) && !namesFile(file, text, pieceFile))
      fail(7, `${file} names ${mainFile} but not ${pieceFile}`);
    listed.push(file);
  }

  /* Loaders in JavaScript: a file outside the tests that builds a script
     element or calls importScripts, and names the main file, may load it
     where no tag shows. Test loaders are listed, and tests/setup*.js must
     load the new file on the proven side. */
  const testLoaders = [];
  for (const file of headFiles.filter(f => /\.(?:m|c)?js$|\.html?$/.test(f))) {
    if (file === mainFile || file === pieceFile) continue;
    const text = show(head, file);
    if (text === null) continue;
    if (/\.html?$/.test(file)) {
      const name = mainFile.split('/').pop().replace(/[.]/g, '\\.');
      if (LOADER.test(text) && new RegExp(`["'\`]([^"'\`]*/)?${name}["'\`]`).test(text))
        fail(
          7,
          `${file} builds a script element or calls importScripts and names ${mainFile}: it may load it where no tag shows`,
        );
      continue;
    }
    if (!listsFile(file, text, mainFile)) continue;
    if (TEST_FILE.test(file)) {
      if (/^tests\/setup[^/]*\.js$/.test(file)) {
        readFiles.add(file);
        const at = needle => stringPositions(text, needle);
        const m = at(mainFile);
        const p = at(pieceFile);
        if (!p.length) fail(7, `${file} loads ${mainFile} and not ${pieceFile}`);
        else if (r.side && m.length) {
          const ok = r.side === 'after' ? p[0] > m[0] : p[0] < m[0];
          if (!ok) fail(7, `${file} loads ${pieceFile} on the wrong side of ${mainFile} (the pages load it ${r.side})`);
        }
      } else testLoaders.push(file);
    } else if (LOADER.test(text)) {
      fail(
        7,
        `${file} builds a script element or calls importScripts and names ${mainFile}: it may load it where no tag shows`,
      );
    } else testLoaders.push(file);
  }

  /* Rule 8: nothing it read differs in the working tree. */
  const dirty = git(cwd, ['status', '--porcelain', '-z', '--', ...readFiles])
    .split('\0')
    .filter(Boolean);
  if (dirty.length)
    fail(8, `the working tree differs from HEAD in ${dirty.map(d => d.slice(3)).join(', ')}; commit first`);

  /* Every other changed file. A split changes only a short named list:
     the main file, the new file, each page's one tag (checked above),
     tests/setup*.js (checked above), tests/size-baseline/**, and the two
     guard tests' file lists, with only lines naming the new file added. A
     test that reads the main file by path may be pointed at the new file
     only when a commit says so (`Split-tests-repointed: <files>`); a person
     reviews it. The split tools and the workflows never change in a split:
     the proof cannot loosen itself in the pull request it judges. */
  const pageFiles = new Set(pages.map(pg => pg.file));
  const messages = git(cwd, ['log', '--format=%B', `${base}..${head}`]);
  const repointed = new Set(
    [...messages.matchAll(/^Split-tests-repointed:\s*(.+)$/gm)].flatMap(m => m[1].split(/[\s,]+/).filter(Boolean)),
  );
  const notCovered = [];
  const repointedChecked = [];
  for (const f of git(cwd, ['diff', '--name-only', '--no-renames', '-z', base, head]).split('\0').filter(Boolean)) {
    if (f === mainFile || f === pieceFile || pageFiles.has(f)) continue;
    if (/^scripts\/split\//.test(f) || /^\.github\//.test(f)) {
      fail(7, `${f} changed: the split tools and the workflows never change in the pull request that splits`);
      continue;
    }
    if (pageLoads.has(f) || readFiles.has(f)) {
      if (!/^tests\/setup[^/]*\.js$/.test(f))
        fail(7, `${f} changed between the base and HEAD, and a page loads it or the proof reads it`);
      continue;
    }
    if (/^tests\/setup[^/]*\.js$/.test(f) || /^tests\/size-baseline\//.test(f)) continue;
    const was = show(base, f);
    const now = show(head, f);
    if (DOC_LISTS.has(f)) {
      if (!onlyLinesNaming(was, now, pieceFile))
        fail(7, `${f} changed in more than lines naming ${pieceFile}: only such lines may be added`);
      continue;
    }
    if (GUARD_LISTS.has(f) || NAME_LISTS.has(f)) {
      if (!onlyRepointed(was, now, mainFile, pieceFile))
        fail(
          7,
          `${f} changed in more than naming ${pieceFile}: only strings naming it may be added, or ${mainFile} turned into it`,
        );
      continue;
    }
    if (TEST_FILE.test(f) && was !== null && listsFile(f, was, mainFile)) {
      if (onlyRepointed(was, now, mainFile, pieceFile)) repointedChecked.push(f);
      else if (repointed.has(f)) notCovered.push(f);
      else
        fail(
          7,
          `${f} reads ${mainFile} by path and changed in more than its paths: name it in a commit line \`Split-tests-repointed: ${f}\` for a person to review`,
        );
      continue;
    }
    fail(7, `${f} changed: a split changes only the main file, the new file, the pages' tag and the listed test files`);
  }
  return { ...r, base, head, commits, notCovered, repointedChecked, testLoaders, checkedLists: listed };
}

/* Did a test file change only by naming the new file? Token by token (comments
   and spacing aside): a string may turn `main` into `piece` within it, a
   string naming `piece` may be added (with its comma), and a comma may be
   added before a closing bracket (a formatter wrapping a line). */
export function onlyRepointed(before, after, main, piece) {
  if (before === null || after === null) return false;
  const toks = text => {
    try {
      return [...acorn.tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true })].map(
        t => ({
          label: t.type.label,
          value: t.value === undefined ? t.type.label : String(t.value),
        }),
      );
    } catch {
      return null;
    }
  };
  const a = toks(before);
  const b = toks(after);
  if (!a || !b) return false;
  const isStr = t => t.label === 'string' || t.label === 'template';
  const names = t => isStr(t) && t.value.includes(piece);
  const closes = t => t && ['}', ']', ')', 'eof'].includes(t.label);
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const x = a[i];
    const y = b[j];
    const same = (p, q) => p && q && p.label === q.label && p.value === q.value;
    if (same(x, y)) {
      i++;
      j++;
    } else if (y && names(y) && b[j + 1] && b[j + 1].label === ',' && same(x, b[j + 2])) {
      /* A name added just before an unchanged token: read it as an
         insertion before trying it as a repointed string. Either reading
         only ever accepts the allowed edits, so the order is about
         finding a reading, not about soundness. */
      j += 2;
    } else if (x && y && isStr(x) && isStr(y) && y.value === x.value.split(main).join(piece) && y.value !== x.value) {
      i++;
      j++;
    } else if (y && names(y)) {
      j++;
      if (b[j] && b[j].label === ',') j++;
    } else if (y && y.label === ',' && closes(b[j + 1]) && !(x && x.label === ',')) {
      j++;
    } else return false;
  }
  return true;
}

/* Where strings naming `file` (or ending in /its name) start in a script. */
function stringPositions(text, file) {
  const base = file.split('/').pop();
  const out = [];
  try {
    for (const t of acorn.tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true })) {
      if (t.type.label !== 'string' && t.type.label !== 'template') continue;
      const v = String(t.value);
      if (v === file || v.endsWith('/' + file) || v === base || v.endsWith('/' + base)) out.push(t.start);
    }
  } catch {
    // Not a script it can read: no positions, so the check above fails it.
  }
  return out;
}

/** The proof's result as lines for a person: { ok, text }. */
export function proofReport(r, file, piece) {
  const problems = [...r.common, ...(r.sides && r.side ? r.sides[r.side] : [])];
  const tail = [];
  if (r.notCovered && r.notCovered.length)
    tail.push(`Repointed tests, for a person to review (Split-tests-repointed): ${r.notCovered.join(', ')}`);
  if (r.repointedChecked && r.repointedChecked.length)
    tail.push(`Tests pointed at ${piece} (checked: only paths changed): ${r.repointedChecked.join(', ')}`);
  if (r.testLoaders && r.testLoaders.length)
    tail.push(`Not covered (they read ${file} by path; their own tests run them): ${r.testLoaders.join(', ')}`);
  if (r.ok) {
    return {
      ok: true,
      text: [
        `PROVED: ${r.moved} statements moved from ${file} to ${piece} unchanged; ${r.kept} stayed, unchanged and in order.`,
        `${piece} loads right ${r.side} ${file} on ${r.pages
          .filter(p => p.side)
          .map(p => p.file)
          .join(', ')}.`,
        `Proves ${r.base.slice(0, 8)}..${r.head.slice(0, 8)} as a whole (${r.commits} commit${r.commits === 1 ? '' : 's'}), read from git.`,
        ...tail,
      ].join('\n'),
    };
  }
  const lines = ['NOT PROVED:', ...explain(problems).map(x => '  ' + x)];
  if (r.sides && !r.side)
    for (const side of ['after', 'before'])
      lines.push(
        `  (loaded ${side}: ${r.sides[side].length ? explain(r.sides[side]).join('; ') : 'no further problem'})`,
      );
  return { ok: false, text: [...lines, ...tail].join('\n') };
}

/* ── The cut ────────────────────────────────────────────────── */

/**
 * Cut lines out of a plain script. Returns { blockers, piece, main, moved,
 * lines, names }. A statement is picked when its code lies inside the lines
 * given; it takes its own comment lines with it.
 */
export function cutPlain(src, opts) {
  const info = study(src, opts.file);
  const lines = src.split('\n');
  const L = n => (n.loc ? n.loc.start.line : 0);
  const endL = n => n.loc.end.line;
  const all = [...info.prologue, ...info.body];
  const spans = all.map((n, i) => ({
    node: n,
    i,
    own: L(n),
    to: endL(n),
    from: i === 0 ? 1 : endL(all[i - 1]) + 1,
  }));
  const blockers = [];
  const picked = [];
  for (const sp of spans) {
    const inside = opts.ranges.some(([a, b]) => sp.own >= a && sp.to <= b);
    const touches = opts.ranges.some(([a, b]) => sp.to >= a && sp.own <= b);
    if (inside) {
      if (sp.i < info.prologue.length) blockers.push(`line ${sp.own} is the directive prologue; it stays`);
      else picked.push(sp);
    } else if (touches) blockers.push(`lines ${sp.own}-${sp.to} are one statement; a range cuts through it`);
  }
  for (const sp of picked) {
    const prev = spans[sp.i - 1];
    const next = spans[sp.i + 1];
    if (
      (prev && prev.to === sp.own && !picked.includes(prev)) ||
      (next && next.own === sp.to && !picked.includes(next))
    )
      blockers.push(`line ${sp.own} holds a statement that stays and one that moves`);
  }
  if (!picked.length) blockers.push('no statement lies inside those lines');
  if (blockers.length) return { blockers };
  const runs = [];
  for (const sp of picked) {
    const last = runs[runs.length - 1];
    if (last && last.lastI === sp.i - 1) {
      last.to = sp.to;
      last.lastI = sp.i;
    } else runs.push({ from: sp.from, to: sp.to, lastI: sp.i });
  }
  const text = (a, b) => lines.slice(a - 1, b).join('\n');
  const today = opts.today || new Date().toISOString().slice(0, 10);
  const mainBase = opts.file.split('/').pop();
  const side = opts.side || 'after';
  const prologue = info.prologue.map(n => src.slice(n.start, n.end)).join('\n');
  const piece =
    '// @ts-check\n' +
    `/* ${opts.to.split('/').pop()} — ${opts.title || 'part of ' + opts.file}. Moved from ${opts.file}\n` +
    `   on ${today} with scripts/split/cut.mjs, as text, unchanged. A plain script: it\n` +
    `   loads right ${side} ${mainBase} on every page that loads that. */\n` +
    (prologue ? prologue + '\n' : '') +
    '\n' +
    runs.map(r => text(r.from, r.to).replace(/^\n+|\n+$/g, '')).join('\n\n') +
    '\n';
  const out = [];
  let r = 0;
  for (let n = 1; n <= lines.length; n++) {
    const run = runs[r];
    if (run && n === run.from) {
      out.push(
        '',
        `// ${opts.title || 'Lines ' + run.from + '-' + run.to} ${runs.length > 1 ? '(part) ' : ''}is in ${opts.to}.`,
      );
      n = run.to;
      r++;
      continue;
    }
    out.push(lines[n - 1]);
  }
  return {
    blockers: [],
    piece,
    main: out.join('\n').replace(/\n{3,}/g, '\n\n'),
    moved: picked.length,
    lines: picked.reduce((s, sp) => s + sp.to - sp.from + 1, 0),
    names: picked.flatMap(sp => [...(info.stmts[sp.i - info.prologue.length]?.declares || [])]),
  };
}

/**
 * What a cut would need, before it is made: the proof's rules on the result,
 * with the new tag put on each side of the main one on every page that loads
 * it (working tree). Returns { after, before, pages, lists }.
 */
export function dryProof(cwd, mainFile, pieceFile, before, made) {
  const files = git(cwd, ['ls-files', '-z']).split('\0').filter(Boolean);
  const read = f => {
    try {
      return fs.readFileSync(path.join(cwd, f), 'utf8');
    } catch {
      return null;
    }
  };
  const pagesLoading = files
    .filter(f => /\.html?$/i.test(f))
    .filter(f => {
      const t = read(f);
      return t && scriptTags(t).some(x => srcPath(f, x.attrs.src) === mainFile);
    });
  const withTag = (file, html, side) => {
    const t = scriptTags(html).find(x => srcPath(file, x.attrs.src) === mainFile);
    const lineStart = html.lastIndexOf('\n', t.start - 1) + 1;
    const lineEnd = html.indexOf('\n', t.end);
    const line = html.slice(lineStart, lineEnd < 0 ? html.length : lineEnd);
    const rel = t.attrs.src.replace(/[^/]*$/, pieceFile.split('/').pop());
    const copy = line.replace(t.attrs.src, rel);
    const at = side === 'after' ? (lineEnd < 0 ? html.length : lineEnd + 1) : lineStart;
    return html.slice(0, at) + copy + '\n' + html.slice(at);
  };
  const out = { pages: pagesLoading, lists: [] };
  for (const side of ['after', 'before']) {
    const pages = pagesLoading.map(f => ({ file: f, before: read(f), after: withTag(f, read(f), side) }));
    const r = provePlain({
      before,
      main: made.main,
      piece: made.piece,
      mainFile,
      pieceFile,
      pages,
      read: f => (f === pieceFile ? made.piece : f === mainFile ? made.main : read(f)),
    });
    out[side] = [...r.common, ...(r.sides ? r.sides[side] : [])];
  }
  for (const f of files) {
    if (f === mainFile || f === pieceFile) continue;
    const t = /\.(?:m|c)?js$|\.html?$|\.ya?ml$|\.sh$|\.toml$|^_headers$/.test(f) ? read(f) : null;
    if (t && listsFile(f, t, mainFile)) out.lists.push(f);
  }
  return out;
}

/** Does a file name `file` where it would load or list it: a string in
    JavaScript, a script tag in HTML, a line that is not a comment elsewhere?
    An import's specifier (`import … from '…'`, `export … from '…'`, `import '…'`
    and `import('…')` with one string) always resolves against the file that
    holds it, so it names `file` only when it resolves to it: `../shared/quiz-order.ts`
    in `teacher/` is not `s/quiz-order.ts`. Every other string may be a script
    element's src, read against a page we cannot see, so it is matched by name.
    So is every string in a browser spec: its `import()` may run inside
    `page.evaluate`, where the page, not the spec, resolves it. */
export function listsFile(name, text, file) {
  const pageSide = /^e2e[^/]*\//.test(name);
  const base = file.split('/').pop();
  const hit = s => s.includes(file) || s.endsWith('/' + base) || s === base;
  if (/\.html?$/.test(name)) return scriptTags(text).some(t => srcPath(name, t.attrs.src) === file);
  if (/\.(?:m|c)?[jt]s$/.test(name)) {
    try {
      const toks = [...acorn.tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true })];
      return toks.some((t, i) => {
        if (t.type.label !== 'string' && t.type.label !== 'template') return false;
        const s = String(t.value);
        if (t.type.label === 'string' && !pageSide && specifierAt(toks, i)) return srcPath(name, s) === file;
        return hit(s);
      });
    } catch {
      return text.includes(file);
    }
  }
  return text.split('\n').some(l => !/^\s*(#|\/\/)/.test(l) && l.replace(/\s#.*$/, '').includes(file));
}

/** Is the string token at i an import's specifier: after `from` or `import`, or alone in `import( … )`? */
function specifierAt(toks, i) {
  const prev = toks[i - 1];
  const label = t => (t ? t.type.label : '');
  if (!prev) return false;
  if (label(prev) === 'name' && prev.value === 'from') return true;
  if (label(prev) === 'import') return true;
  return label(prev) === '(' && label(toks[i - 2]) === 'import' && /^[),]$/.test(label(toks[i + 1]));
}

/** One line per problem, numbered by rule. */
export const explain = list => list.map(x => `rule ${x.rule}: ${x.text}`);
