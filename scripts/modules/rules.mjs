// scripts/modules/rules.mjs: what the converter (convert.mjs) has learned from the files it refused. Each rule is
// one shape of code it can now rewrite, with the conditions that make the rewrite safe, and the check prove.mjs
// runs on the result. `node scripts/modules/convert.mjs --survey` writes the refusals it still makes to
// scripts/modules/refusals.json, by code; a new rule here is how a code there shrinks.
//
// Rule 1, CLOSURE_RETURNS (code GLOBAL_SET_IN_FUNCTION, round 1): a file that is a closure run once and sets its
// one global as the closure's last statement,
//     (function () { …; window.X = e; })();
// becomes
//     export const X = (function () { …; return e; })();
//     window.X = X; // the bridge
// Every statement of the closure stays as it was; only its last one changes, from setting window.X to returning
// the same expression, and nothing runs between the two. Safe only when:
//   - the closure takes no parameters and is called with no arguments, and is not async, a generator or named;
//   - it never returns early (a `return` of its own anywhere would leave window.X unset in the old file);
//   - the file sets window.X nowhere else;
//   - the file never reads X as a bare name (in a module that name is the const, which is not set until the closure
//     has returned; before, it was the global).
//
// Rule 2, DECLARATION_MOVES (code DECLARED_ELSEWHERE, round 2): a global the file sets that another declaration
// file declares (types/audio-engine.d.ts holds eight audio files' globals as `interface Window` members). The
// converter takes the name out of that file (declarations.mjs withoutNames: the `declare` line or Window member and
// the comments above it, every other line as it was) and points the file's own declaration at the module, as for
// any other. It changes types only, never running code, so the guard is the type check: --survey --types and the
// batch's own `npm run typecheck` name any caller the module's real type breaks (CALLER_TYPES). The proof checks
// that no declaration file but the file's own still declares a bridged name. A name the rewrite cannot reach (inside
// `declare global`, a namespace) is still refused, DECLARED_ELSEWHERE, saying where it is.
//
// Rule 3, LATE_READS_STAY_GLOBAL (code LOAD_ORDER, round 3, the phone): a file reads a global that a module sets,
// and a page loads that module after the file (teacher-mobile/add-work.ts reads MGrade, from tab-grade.js, further
// down teacher-mobile/index.html). An import would run tab-grade.js first, out of page order. So the converter does
// not import the name: the new module reads it as a global, as the classic file did, and the other module's bridge
// sets it at the same point in the queue as its classic `window.MGrade = …` did. Nothing in the file's text changes
// for it, so it needs no new statement shape; the proof checks the two things it relies on:
//   - every import names a module each page loads before the file (lateOn is empty), so no import reorders a page;
//   - every global the module reads that another module exports is on that module's bridge, so the global it reads
//     is still set.
// The import goes in when the bridge comes off (plan, slice 11), once the entry module (slice 10) sets the order.
//
// Rule 4, GUARDED_BRIDGE (code WINDOW_SET_SHAPE, round 4, the desktop): a file that declares its global at the top
// level and puts it on window behind a guard,
//     var QrSlips = (function () { … })();
//     if (typeof window !== 'undefined') window.QrSlips = QrSlips;
// (teacher/qr-slips.ts and 14 other desktop files; shared/reporting-term-presets.ts guards a block of eight such
// lines). In a classic script the guarded line repeats what `var` already did; in a module it is the bridge itself.
// So the converter exports the declaration and keeps the guarded statement exactly as it was, with no bridge line of
// its own: nothing in the file's text changes but `export`. Safe only when:
//   - the guard is `typeof window !== 'undefined'` (or `!=`, either way round), with no else;
//   - what it guards is only `window.X = X` lines (a cast on window allowed), each X a name the file declares at
//     the top level and sets on window nowhere else;
//   - the `if` is a statement at the top level of the file.
// The proof reads such a statement as a bridge (repo.mjs bridgeOf) and holds it to the old one, unchanged; a guard of
// any other shape is no bridge, so an exported name set there fails the proof ("sets it on window outside the
// bridge").
//
// Rule OFFERS_NOTHING (code GLOBAL_SET_IN_FUNCTION, the student page): a file that declares nothing at
// the top level and sets nothing on window there, only runs: it hands its screens to another file
// (`StudentPage.addScreens({ … })`, s/app.ts and eight more), listens for events (teacher-mobile/pin-page.ts), or sets
// window.X from inside its closure (teacher-mobile/revision-sheet.ts's `w.MRevisionSheet = …`). It has nothing to
// export, so the converter refused it: with no import or export it would still parse as a classic script. Now it gets
// one line at its end, `export {};`, and nothing else changes: every statement is the old one, so it sets what it set
// on window, from the same functions, at the same moment in the page's queue. Safe only when the file declares
// nothing at the top level (in a module a top-level name would stop being a global); the other checks (strict code,
// `this`, the tag, on-demand loading) stand. Its declaration file is left as it is, since it still describes globals
// the file sets. The proof allows `export {};` only in a file that exports nothing else, and still requires every
// name the old file put on window to be put there by the new one.
//
// Rule SHARED_VARIABLES (codes NAME_REASSIGNED_ELSEWHERE and NAME_REASSIGNED_HERE, grade math): a
// top-level variable that another file sets (teacher/calc-scale.ts swaps shared/calc.ts's caches in and out), or
// that the file sets again while another file or a test reads it (shared/calc.ts's _scoreSet). A plain bridge
// (`window.X = X`) is a copy taken once: a later `X = {}` in the module would leave the copy behind, and another
// file's `X = …` would change the copy and not the module's variable. So the bridge is a getter and setter on window,
// the plan's Bridge rule 2:
//     export var X = {};
//     …
//     Object.defineProperties(window, {
//       X: { get: () => X, set: value => (X = value) },
//     });
// Every file then reads and writes the module's one variable, as every file read and wrote the one global before:
// a classic file's bare `X = …` (and a module's, which finds no binding of its own and so reaches the global object)
// runs the setter, and a bare `X` runs the getter. No statement that sets X moves or changes. Safe only when:
//   - X is declared by the file's own top-level `var` or `let` (a function, class or const is not set again this
//     way, and a name the file sets on window has no variable for a getter to read);
//   - no other classic file declares X (NAME_DECLARED_ELSEWHERE stays a refusal);
//   - no module imports X: an import cannot be set, and one variable is read one way (the converter reads it as a
//     global, as rule 3 reads a late module's names).
// The proof checks the getter-and-setter statement's shape, that every exported name another file sets or the file
// sets again is on it and not on a plain bridge, and that no module imports one. tests/helpers/app-source.js takes
// the statement out of the text a test runs as a classic script, where the `var` is the global already.
//
// Rule TEST_SEAMS (code TEST_SEAM, the data layer): a name a test replaces on the global object to stub an
// app function or reset its state (tests/mobile-grade.test.js's `globalThis.getScores = …`, tests/data-quizzes.test.js's
// `_quizProbe = {}`). In a classic file every call of getScores read the global, so the stub reached the file's own
// calls and every other file's. In a module the file's own calls, and an importer's, use the module's binding, and the
// stub on window would reach only the classic files. So such a name, when it is a top-level var, let or function,
// takes SHARED_VARIABLES's getter and setter: the test's set runs the setter, which sets the module's own binding (a function
// declaration's binding can be set in a module, as any var's), so the module's calls, every module that reads the
// name and every classic file see the stub, and setting the original back restores all three. Each function gets a
// `// @ts-expect-error` line, since the type check refuses a set of a function by name. Any other shape (a const, a
// window name) keeps a plain bridge, and the file may not read the name itself, or it is refused (TEST_SEAM). No
// module imports a name a test sets: it reads it as a global, as SHARED_VARIABLES's names are read. readers.mjs testSets reads
// the tests (and the browser specs) for the names; it counts more than a test sets when the test works a name out,
// which only adds getters and setters that behave as the globals did. The proof checks the getter-and-setter list is
// exactly the names other files set, the file sets again while others read them, and tests set; that a tested name
// of another shape is not read by its own file; and that no module imports a tested name.
// A tested name's property is also configurable, so `vi.spyOn(globalThis, 'X')` can put its spy on the getter (a
// non-configurable one throws "Cannot redefine property"). A spy put there reaches the classic files and every module
// that reads X as a global, but not the defining module's own calls, which a plain set does reach: a test that needs
// those spies by setting X (`X = vi.fn()`), not with spyOn. No test in the suite relies on that (Dec 11 2026).
//
// Rule ON_DEMAND_MARKED (code ON_DEMAND, grade math): a file another app file fetches on demand. A
// classic `<script>` added for a module fails on its first `export`, so a loader that fetches it must fetch it as a
// module. Only a loader that can is taken, by name in MODULE_LOADERS: a list whose entries are [path, test], the
// converter adding a third field `true` to the file's entry ("fetch it as a module"), and nothing else in the loader
// changes. Safe only when every string in an app file that names the file is the path of an entry in such a list: any
// other mention (a router's list, a `fetch`) may load it some other way, and stays a refusal. The proof checks the
// same, and that the loader's text is the old text but for the added `true`. Dead since slice 9: its one loader,
// s/app.ts GRADE_FILES (#2626), lost its `true` field when each entry got its own import(), and all five of its files
// are modules. tests/modules-on-demand-marked.test.js runs it on a made-up loader. It goes in slice 11.
//
// The rules live in convert.mjs (closureExports, declarationMoves, importPlan) and prove.mjs; this file holds rule
// 1's shape, rule 3's test of a page's order, GUARDED_BRIDGE's guard, OFFERS_NOTHING's line, SHARED_VARIABLES's
// and TEST_SEAMS's conditions and text, and ON_DEMAND_MARKED's loader lists.
import path from 'node:path';
import * as walk from 'acorn-walk';
import { sameNode } from '../split/plain.mjs';
import { readAppFile, windowName } from './repo.mjs';

/** The closure a top-level statement runs once, `(function () { … })();` or `(() => { … })();`, else null. */
export function closureOf(st) {
  const e = st && st.type === 'ExpressionStatement' ? st.expression : null;
  return e ? closureCall(e) : null;
}

function closureCall(e) {
  if (!e || e.type !== 'CallExpression' || e.optional) return null;
  const fn = e.callee;
  if (!/^(FunctionExpression|ArrowFunctionExpression)$/.test(fn.type) || fn.body.type !== 'BlockStatement') return null;
  return { call: e, fn, body: fn.body.body };
}

/** `window.X = e;` as { name, right }, else null. */
export function windowSetOf(st) {
  const e = st && st.type === 'ExpressionStatement' ? st.expression : null;
  const name = e && e.type === 'AssignmentExpression' && e.operator === '=' ? windowName(e.left) : null;
  return name ? { name, right: e.right, expression: e } : null;
}

/** How many `return`s the function has of its own, not counting those of the functions inside it. */
export function ownReturns(fn) {
  let n = 0;
  walk.recursive(fn.body, null, {
    Function() {},
    ReturnStatement(node, st, c) {
      n++;
      if (node.argument) c(node.argument, st, 'Expression');
    },
  });
  return n;
}

/** Why a closure cannot take rule 1, or '' when it can. `info` is the file (repo.mjs readAppFile). */
function closureProblem(info, c, set) {
  if (c.call.arguments.length || c.fn.params.length) return 'its closure takes parameters';
  if (c.fn.async || c.fn.generator) return 'its closure is async or a generator';
  if (c.fn.id) return 'its closure has a name';
  if (set.right.type === 'AssignmentExpression') return `it sets window.${set.name} in a chain`;
  if (ownReturns(c.fn)) return 'its closure can return early, before it sets ' + `window.${set.name}`;
  if (info.windowSets.filter(s => s.name === set.name).length > 1) return `it sets window.${set.name} more than once`;
  if (info.top.has(set.name)) return `it declares ${set.name} at the top level too`;
  if (info.bare.has(set.name))
    return `it reads ${set.name} as a bare name, which in a module is the const, unset until the closure returns`;
  return '';
}

/**
 * Rule 1 on one file: `taken`, each { statement, name, set, cast } that becomes `export const name = …`; and
 * `why`, one line for each global the file sets inside a function that the rule cannot take, saying why.
 */
export function closureExports(info) {
  const taken = [];
  const why = [];
  const done = new Set();
  for (const st of info.ast.body) {
    const c = closureOf(st);
    const last = c && c.body[c.body.length - 1];
    const set = last ? windowSetOf(last) : null;
    if (!set) continue;
    const problem = closureProblem(info, c, set);
    if (problem) why.push(`window.${set.name}: ${problem}`);
    else {
      const cast = /\/\*\*\s*@type\s*\{any\}\s*\*\/\s*$/.exec(info.src.slice(0, last.start));
      taken.push({ statement: st, name: set.name, set: last, right: set.right, castAt: cast ? cast.index : null });
    }
    done.add(set.expression);
  }
  for (const s of info.windowSets.filter(s => !s.statement && !s.guarded && !done.has(s.node)))
    why.push(`window.${s.name}: set inside a function, not as the last statement of a closure the file runs once`);
  return { taken, why: [...new Set(why)] };
}

/** The text edits for rule 1: `export const X = ` before the statement, `return ` for `window.X = `. */
export function closureEdits(t) {
  return [
    { at: t.statement.start, text: `export const ${t.name} = `, rank: 1 },
    { at: t.castAt ?? t.set.start, end: t.right.start, text: 'return ' },
  ];
}

/**
 * For prove.mjs: the name, when `now` (a declaration under `export`) is `was` rewritten by rule 1 and every
 * condition of the rule holds in the old file; else ''. `old` is the old file (readAppFile).
 */
export function closureExported(old, was, now) {
  const c = closureOf(was);
  if (!c || !now || now.type !== 'VariableDeclaration' || now.kind !== 'const' || now.declarations.length !== 1)
    return '';
  const d = now.declarations[0];
  const n = closureCall(d.init);
  const set = windowSetOf(c.body[c.body.length - 1]);
  if (!n || !set || d.id.type !== 'Identifier' || d.id.name !== set.name) return '';
  if (closureProblem(old, c, set)) return '';
  const ret = n.body[n.body.length - 1];
  const sameFn =
    sameNode({ ...c.fn, body: null }, { ...n.fn, body: null }) && sameNode(c.call.arguments, n.call.arguments);
  const sameBody =
    n.body.length === c.body.length &&
    c.body.slice(0, -1).every((st, i) => sameNode(st, n.body[i])) &&
    ret.type === 'ReturnStatement' &&
    sameNode(ret.argument, set.right);
  return sameFn && sameBody && ownReturns(n.fn) === 1 ? set.name : '';
}

/**
 * Rule 3: the pages (each { rel, tags: [{ path }] }, repo.mjs readPages) that load `rel` but load `mod` after it, or
 * not at all. Empty when every page that loads the file loads the module first, so importing it keeps page order.
 */
export function lateOn(pages, rel, mod) {
  const out = [];
  for (const p of pages) {
    const at = file => p.tags.findIndex(t => t.path === file);
    if (at(rel) < 0) continue;
    if (at(mod) < 0 || at(mod) > at(rel)) out.push(p.rel);
  }
  return out;
}

/* `typeof window !== 'undefined'`, either way round, `!==` or `!=`. */
function isWindowGuard(test) {
  if (!test || test.type !== 'BinaryExpression' || !/^!==?$/.test(test.operator)) return false;
  const isTypeof = n =>
    n.type === 'UnaryExpression' &&
    n.operator === 'typeof' &&
    n.argument.type === 'Identifier' &&
    n.argument.name === 'window';
  const isUndefined = n => n.type === 'Literal' && n.value === 'undefined';
  return (isTypeof(test.left) && isUndefined(test.right)) || (isUndefined(test.left) && isTypeof(test.right));
}

/**
 * Rule 4: the names a top-level `if (typeof window !== 'undefined') window.X = X;` (or a block of such lines) puts
 * on window, else null when `st` is not exactly that shape. Whether the file declares each X is the caller's check.
 */
export function guardedBridgeOf(st) {
  if (!st || st.type !== 'IfStatement' || st.alternate || !isWindowGuard(st.test)) return null;
  const body = st.consequent.type === 'BlockStatement' ? st.consequent.body : [st.consequent];
  if (!body.length) return null;
  const names = [];
  for (const line of body) {
    const set = windowSetOf(line);
    if (!set || set.right.type !== 'Identifier' || set.right.name !== set.name) return null;
    names.push(set.name);
  }
  return names;
}

/** OFFERS_NOTHING: the text edit that makes a file that offers nothing a module, `export {};` after its last statement. */
export function offersNothing(info) {
  const last = info.ast.body[info.ast.body.length - 1];
  const end = info.src.indexOf('\n', last.end);
  return {
    at: end < 0 ? info.src.length : end,
    text: '\n\n// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).\nexport {};',
  };
}

/** OFFERS_NOTHING, for prove.mjs: `export {};`, an export of nothing. */
export const isEmptyExport = st =>
  st.type === 'ExportNamedDeclaration' && !st.declaration && !st.source && st.specifiers.length === 0;

/* ── SHARED_VARIABLES ───────────────────────────────── */

/** The setter's parameter in SHARED_VARIABLES's bridge. */
export const SETTER_PARAM = 'value';

/** The top-level `var` or `let` declaration of `name` in a parsed file (export or not), else null. */
export function topVariable(ast, name) {
  for (const st of ast.body) {
    const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (!d || d.type !== 'VariableDeclaration' || d.kind === 'const') continue;
    if (d.declarations.some(x => x.id.type === 'Identifier' && x.id.name === name)) return d;
  }
  return null;
}

/** Why `name` cannot take SHARED_VARIABLES's getter and setter, or '' when it can. `info` is the file (repo.mjs readAppFile). */
export function sharedProblem(info, name) {
  if (name === SETTER_PARAM) return `${name} is the setter's own parameter name`;
  if (!topVariable(info.ast, name)) return `${name} is not a top-level var or let, which a getter and setter read`;
  return '';
}

/* ── Rule TEST_SEAMS ─────────────────────────────────────── */

/** The top-level function declaration of `name` in a parsed file (export or not), else null. */
export function topFunction(ast, name) {
  for (const st of ast.body) {
    const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (d && d.type === 'FunctionDeclaration' && d.id && d.id.name === name) return d;
  }
  return null;
}

/** Why a name a test sets cannot take the getter and setter, or '' when it can: a top-level var, let or function. */
export function seamProblem(info, name) {
  if (name === SETTER_PARAM) return `${name} is the setter's own parameter name`;
  if (!topVariable(info.ast, name) && !topFunction(info.ast, name))
    return `${name} is not a top-level var, let or function`;
  return '';
}

/**
 * Whether the file reads `name` itself, other than where it declares or bridges it: a bare `name` anywhere but its own
 * declaration, a `window.name = …` line and the bridge. Counted by name, so a local of the same name counts too:
 * it may refuse a file it need not, never pass one it should not.
 */
export function readsOwn(info, name) {
  let n = 0;
  walk.full(info.ast, node => {
    if (node.type === 'Identifier' && node.name === name) n++;
  });
  const declared = topVariable(info.ast, name) || topFunction(info.ast, name) ? 1 : 0;
  let skip = declared;
  for (const st of info.ast.body) {
    const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (d && /^(VariableDeclaration|ClassDeclaration)$/.test(d.type)) {
      const ids = d.type === 'ClassDeclaration' ? [d.id] : d.declarations.map(x => x.id);
      if (!declared && ids.some(id => id && id.name === name)) skip++;
    }
  }
  /* The bridge's own mentions: `window.X = X` and `Object.assign(window, { X })` (shorthand counts key and value). */
  walk.full(info.ast, node => {
    if (node.type === 'AssignmentExpression' && node.right.type === 'Identifier' && node.right.name === name) {
      const l = node.left;
      if (l.type === 'MemberExpression' && !l.computed && l.property.name === name) skip++;
    }
    if (node.type === 'Property' && node.shorthand && node.key.name === name) skip++;
  });
  return n > skip;
}

/* A getter-and-setter property on lines of its own, `before` above the setter. */
const multi = (n, before, conf) =>
  `  ${n}: {\n    get: () => ${n},\n${before}    set: ${SETTER_PARAM} => (${n} = ${SETTER_PARAM}),\n` +
  (conf ? '    configurable: true,\n' : '') +
  '  },';

/**
 * Rules 5 and 6's bridge statement for `names`, with the comment above it. `functions` are the names that are
 * function declarations: the type check refuses a set of a function by name, which TEST_SEAMS makes on purpose.
 */
export function sharedText(names, functions = [], seams = []) {
  /* A function's setter has the type check's exception on the line above it: on the property's own line when the
     property fits on one (Prettier's 120 columns), else above the setter on a line of its own. A name a test sets is
     configurable, so vi.spyOn can put its spy on the getter (as it put it on the global before). */
  const EXPECT = '// @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)';
  const lines = names.map(n => {
    const conf = seams.includes(n) ? ', configurable: true' : '';
    const one = `  ${n}: { get: () => ${n}, set: ${SETTER_PARAM} => (${n} = ${SETTER_PARAM})${conf} },`;
    if (!functions.includes(n)) return one.length <= 120 || !conf ? one : multi(n, '', conf);
    if (one.length <= 120) return `  ${EXPECT}\n${one}`;
    return multi(n, `    ${EXPECT}\n`, conf);
  });
  return (
    '\n\n// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on\n' +
    "// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).\n" +
    `Object.defineProperties(window, {\n${lines.join('\n')}\n});`
  );
}

/* ── Rule ON_DEMAND_MARKED ───────────────────────────────── */

/** The on-demand loaders that can fetch a module: file → the top-level list whose entries are [path, test, isModule].
    Dead since slice 9 (the rule's comment above): s/app.ts's GRADE_FILES entries are now [path, test, import()]. */
export const MODULE_LOADERS = { 's/app.ts': 'GRADE_FILES' };

/**
 * ON_DEMAND_MARKED: the pages a file reaches through a module loader, as pages that load it after all their own tags
 * (the loader fetches it once the page is running). `pages` are readPages's; `files` the app files' texts by path.
 * An import is planned and proved against these as against any page (LATE_READS_STAY_GLOBAL): a module such a page
 * does not load is not imported, since an import would fetch and run it there; its names stay global reads.
 */
export function loaderPages(pages, read, rel) {
  const out = [];
  for (const loader of Object.keys(MODULE_LOADERS)) {
    const src = read(loader);
    if (!src || !loaderEntries(loader, readAppFile(loader, src).ast, rel).entries.length) continue;
    for (const p of pages.filter(pg => pg.tags.some(t => t.path === loader)))
      out.push({ rel: `${p.rel} (${loader} on demand)`, tags: [...p.tags, { path: rel, attrs: {} }] });
  }
  return out;
}

/** Whether `spec`, a path written in `loader`, names the app file `rel`. */
const names = (loader, spec, rel) =>
  typeof spec === 'string' && path.posix.normalize(path.posix.join(path.posix.dirname(loader), spec)) === rel;

/**
 * ON_DEMAND_MARKED for one loader and one file: `entries`, the entries for `rel` in the loader's one list of that name (declared
 * anywhere in it, once), each { node, marked }; and
 * `stray`, how many other strings in the loader name it (or -1 when the file is no module loader); `named`, all of
 * them, import paths aside. `ast` is the
 * loader's parsed text; `rel` the file fetched.
 */
export function loaderEntries(loader, ast, rel) {
  const list = MODULE_LOADERS[loader];
  /* An import's path is not a fetch: a module that imports the file loads it as a module already. */
  const sources = new Set(ast.body.filter(st => st.source).map(st => st.source));
  let named = 0;
  walk.full(ast, n => {
    if (n.type !== 'Literal' || typeof n.value !== 'string' || sources.has(n)) return;
    if (names(loader, n.value, rel) || n.value === rel) named++;
  });
  if (!list) return { entries: [], stray: named ? -1 : 0, named };
  const entries = [];
  const lists = [];
  walk.full(ast, n => {
    if (n.type === 'VariableDeclarator' && n.id.name === list && n.init && n.init.type === 'ArrayExpression')
      lists.push(n.init);
  });
  for (const arr of lists.length === 1 ? lists : []) {
    for (const e of arr.elements) {
      const first = e && e.type === 'ArrayExpression' ? e.elements[0] : null;
      if (!first || first.type !== 'Literal' || !names(loader, first.value, rel)) continue;
      const third = e.elements[2];
      const marked = e.elements.length === 3 && third.type === 'Literal' && third.value === true;
      if (e.elements.length === 2 || marked) entries.push({ node: e, marked });
    }
  }
  return { entries, stray: named - entries.length, named };
}

/** The text edit that marks one entry as a module: `, true` after its last field. */
export const markEdit = entry => ({ at: entry.node.elements[1].end, text: ', true' });

/** For prove.mjs: the loader's new AST with the marks taken out, to compare with the old one. */
export function withoutMarks(ast, loader, rel) {
  const copy = structuredClone(ast);
  for (const { node } of loaderEntries(loader, copy, rel).entries.filter(e => e.marked)) node.elements.pop();
  return copy;
}
