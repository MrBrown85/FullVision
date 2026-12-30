// Takes tests out of a test file, by name, and then what nothing left in it uses. For scripts/delete-old-app.mjs, and it
// goes with that script.
import { parseAst } from 'vite';

const TEST = new Set(['it', 'test']);
/** Playwright's own, asked of `test` itself. */
const OF_TEST = new Set([
  'describe',
  'beforeAll',
  'beforeEach',
  'afterAll',
  'afterEach',
  'use',
  'step',
  'info',
  'setTimeout',
  'slow',
  'extend',
]);
const FUNCTIONS = /^(?:Function|Arrow|Class)/;

/** Every node, with the ones round it. @param {any} node @param {(node: any, round: any[]) => void} see */
function walk(node, see, round = []) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.forEach(one => walk(one, see, round));
  if (typeof node.type !== 'string') return;
  see(node, round);
  for (const [key, value] of Object.entries(node))
    if (value && typeof value === 'object' && key !== 'loc') walk(value, see, [...round, node]);
}

/** What a call is, by the name it starts from: "it" of it(…), it.each(…)(…) and it.each`…`(…); "describe" of describe(…) and
    test.describe(…); "beforeEach" of beforeEach(…) and test.beforeEach(…). */
function calledFirst(node) {
  let at = node;
  let last = null;
  while (at && at.type !== 'Identifier') {
    if (at.type === 'MemberExpression') last = at.property.name;
    at = at.callee ?? at.object ?? at.tag;
  }
  return at && TEST.has(at.name) && OF_TEST.has(last) ? last : at?.name;
}

const wordsOf = node => {
  // 'a due date moved ' + name
  if (node?.type === 'BinaryExpression' && node.operator === '+')
    return [node.left, node.right].map(side => wordsOf(side) ?? '${}').join('');
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral') return node.quasis.map(({ value }) => value.cooked).join('${}');
  return null;
};

/** The statement a call stands in, or the loop it is all of. Null when it is one of many things a function does. */
function statementOf(round) {
  let at = round.findLastIndex(({ type }) => type === 'ExpressionStatement');
  if (at < 0) return null;
  const crossed = round.slice(at + 1).filter(({ type }) => FUNCTIONS.test(type));
  if (crossed.some(one => one.type !== 'ArrowFunctionExpression' || one.body.type === 'BlockStatement')) return null;
  while (at > 0) {
    const [outer, inner] = [round[at - 1], round[at]];
    const isAll =
      outer.body === inner ||
      (outer.type === 'BlockStatement' && outer.body.length === 1 && /^For/.test(round[at - 2]?.type ?? ''));
    if (!isAll || !/^(?:For|Block)/.test(outer.type)) break;
    at -= 1;
  }
  return round[at];
}

/** Takes out a stretch, with the comment right above it and the line's own end. */
function without(code, spans) {
  let out = code;
  for (const [start, end] of spans.toSorted(([a], [b]) => b - a)) {
    const before = out
      .slice(0, start)
      .replace(/(?:^|\n)(?:[ \t]*\/\/[^\n]*\n|[ \t]*\/\*(?:(?!\*\/)[\s\S])*\*\/[ \t]*\n)*[ \t]*$/, '\n');
    out = before + out.slice(end).replace(/^;?[ \t]*\n?/, '');
  }
  return out;
}

/** Tests whose names are in `names`. A name built in a loop is written with ${} where the value goes. */
function cutTests(code, names) {
  const spans = [];
  const found = new Set();
  walk(parseAst(code), (node, round) => {
    if (node.type !== 'CallExpression' || !TEST.has(calledFirst(node.callee))) return;
    const words = wordsOf(node.arguments[0]);
    const statement = statementOf(round);
    if (words === null || !statement || !names.has(words)) return;
    found.add(words);
    spans.push([statement.start, statement.end]);
  });
  const missed = [...names].filter(name => !found.has(name));
  if (missed.length) throw new Error(`No test is called: ${missed.join(' | ')}`);
  return without(code, spans);
}

/** A describe, or a loop that only made tests, with no test left in it. */
function cutEmptyGroups(code) {
  const spans = [];
  walk(parseAst(code), (node, round) => {
    const each =
      node.type === 'ExpressionStatement' && node.expression.type === 'CallExpression' ? node.expression : null;
    if (each?.callee.property?.name === 'forEach' && each.arguments[0]?.body?.body?.length === 0)
      return spans.push([node.start, node.end]);
    const isLoop = /^For/.test(node.type);
    if (!isLoop && !(node.type === 'ExpressionStatement' && calledFirst(node.expression) === 'describe')) return;
    if (spans.some(([start, end]) => start <= node.start && node.end <= end)) return;
    if (isLoop && round.filter(({ type }) => type === 'CallExpression').some(one => calledFirst(one) !== 'describe'))
      return;
    // One in a helper, however it is written, makes no tests.
    if (isLoop && round.some(({ type }, at) => FUNCTIONS.test(type) && round[at - 1]?.type !== 'CallExpression'))
      return;
    let isUsed = false;
    walk(node.body ?? node.expression, inner => {
      if (inner.type === 'CallExpression' && TEST.has(calledFirst(inner.callee))) isUsed = true;
      if (isLoop && inner.type === 'ExpressionStatement') isUsed = true;
    });
    if (!isUsed) spans.push([node.start, node.end]);
  });
  return without(code, spans);
}

/** Imports, functions and constants at the top that nothing else names, until none is left. */
function cutUnused(code) {
  for (let text = code; ;) {
    const tree = parseAst(text);
    const uses = new Map();
    walk(tree, node => {
      if (node.type === 'Identifier' || node.type === 'JSXIdentifier')
        uses.set(node.name, (uses.get(node.name) ?? 0) + 1);
    });
    const inside = (node, name) => {
      let count = 0;
      walk(node, one => (count += one.type === 'Identifier' && one.name === name ? 1 : 0));
      return count;
    };
    const isDead = (node, name) => (uses.get(name) ?? 0) <= inside(node, name);
    const spans = [];
    for (const node of tree.body) {
      if (node.type === 'FunctionDeclaration' && isDead(node, node.id.name)) spans.push([node.start, node.end]);
      if (node.type === 'VariableDeclaration') {
        const names = node.declarations.map(({ id }) => (id.type === 'Identifier' ? id.name : null));
        if (names.every(name => name && isDead(node, name))) spans.push([node.start, node.end]);
      }
      if (node.type === 'ImportDeclaration' && node.specifiers.length) {
        const kept = node.specifiers.filter(
          ({ local, imported }) => (uses.get(local.name) ?? 0) > (imported?.name === local.name ? 2 : 1),
        );
        const isWhole = kept.length === node.specifiers.length;
        if (!kept.length) spans.push([node.start, node.end]);
        else if (!isWhole && !spans.length) {
          const lead = kept.filter(({ type }) => type !== 'ImportSpecifier').map(one => text.slice(one.start, one.end));
          const named = kept
            .filter(({ type }) => type === 'ImportSpecifier')
            .map(one => text.slice(one.start, one.end));
          const what = [...lead, ...(named.length ? [`{ ${named.join(', ')} }`] : [])].join(', ');
          text = `${text.slice(0, node.start)}import ${what} from ${node.source.raw};${text.slice(node.end)}`;
          spans.push(null);
        }
      }
      if (spans.includes(null)) break;
    }
    if (spans.includes(null)) continue;
    if (!spans.length) return text;
    text = without(text, spans);
  }
}

const HOOKS = new Set(['beforeAll', 'beforeEach', 'afterAll', 'afterEach']);
const OLD = /^(?:\.\.\/)*teacher(?:\/|$)/;
const isOldPath = node =>
  (typeof node?.value === 'string' && OLD.test(node.value)) || OLD.test(node?.quasis?.[0]?.value.cooked ?? '');

/** Takes the old app out of what a file sets up: a line that loads one of its files or takes one of its names, and its
    folder and files in a list. What a test itself does is left alone, so one that needs the old app still fails.
    @param {string} code @param {ReadonlySet<string>} gone names only the old app put on the page */
export function withoutOldApp(code, gone) {
  const spans = [];
  const leansOn = node => {
    let does = false;
    walk(node, (one, round) => {
      const above = round.at(-1);
      const isName = one.type === 'Identifier' && gone.has(one.name);
      const isKey = above?.type === 'MemberExpression' && above.property === one && !above.computed;
      const isTyped = round.some(({ type }) => type === 'UnaryExpression');
      if (isName && !isKey && !isTyped && !(above?.type === 'Property' && above.key === one && !above.shorthand))
        does = true;
      if (above?.type !== 'ArrayExpression' && !(above?.type === 'Property' && above.key === one) && isOldPath(one))
        does = true;
    });
    return does;
  };
  const isSetUp = round =>
    round.every((one, at) => {
      if (!FUNCTIONS.test(one.type)) return true;
      const call = round[at - 1];
      const by = call?.type === 'CallExpression' ? calledFirst(call.callee) : null;
      return by === 'describe' || HOOKS.has(by);
    });
  walk(parseAst(code), (node, round) => {
    const above = round.at(-1);
    if (above?.type === 'ArrayExpression' && isOldPath(node)) spans.push([node.start, node.end, 'item']);
    if (node.type === 'Property' && isOldPath(node.key)) spans.push([node.start, node.end, 'item']);
    if (!isSetUp(round) || spans.some(([start, end]) => start <= node.start && node.end <= end)) return;
    if (node.type === 'ImportDeclaration' && isOldPath(node.source)) spans.push([node.start, node.end]);
    if (node.type === 'IfStatement' && leansOn(node)) return spans.push([node.start, node.end]);
    if (node.type === 'ExpressionStatement') {
      const by = calledFirst(node.expression);
      const isGroup = TEST.has(by) || HOOKS.has(by) || by === 'describe';
      const isBare = HOOKS.has(by) && node.expression.arguments?.[0]?.body?.type !== 'BlockStatement';
      if ((!isGroup || isBare) && leansOn(node)) spans.push([node.start, node.end]);
    }
    if (
      node.type === 'VariableDeclaration' &&
      node.declarations.some(({ init }) => init && !FUNCTIONS.test(init.type) && leansOn(init))
    )
      spans.push([node.start, node.end]);
  });
  let out = code;
  for (const [start, end, isItem] of spans.toSorted(([a], [b]) => b - a))
    out = isItem
      ? out.slice(0, start) + out.slice(end).replace(/^\s*,[ \t]*(?:\/\/[^\n]*)?\s*/, '')
      : without(out, [[start, end]]);
  return out;
}

/** @param {string} code @param {readonly string[]} names */
export function cut(code, names) {
  return cutUnused(cutEmptyGroups(cutTests(code, new Set(names)))).replace(/\n{3,}/g, '\n\n');
}
export { calledFirst, cutUnused, statementOf, walk, wordsOf };
