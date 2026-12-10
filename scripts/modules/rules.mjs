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
import * as walk from 'acorn-walk';
import { sameNode } from '../split/plain.mjs';
import { windowName } from './repo.mjs';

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
  for (const s of info.windowSets.filter(s => !s.statement && !done.has(s.node)))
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
