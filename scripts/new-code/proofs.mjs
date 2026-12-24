// The tests that can prove a ticked line (scripts/new-code/ticks.mjs): the live ones that check something. One that is
// commented out, skipped, expected to fail or empty is left out. Gives the words that name each.
import * as acorn from 'acorn';
import { ancestor, full } from 'acorn-walk';
import { codeOf } from '../source-code.mjs';

const TESTS = ['test', 'it', 'describe'];
/* What may follow them and still leave a test that runs and must pass: not skip, todo, fixme, fail, fails or skipIf. */
const LIVE = ['describe', 'each', 'for', 'only', 'concurrent', 'sequential', 'serial', 'parallel'];
const OFF = ['skip', 'todo', 'fixme', 'fail', 'fails'];

/** The names a call goes through: `test.describe.skip(…)` and `it.each(…)(…)` give test, describe, skip and it, each. */
function chain(node) {
  if (node.type === 'Identifier') return [node.name];
  if (node.type === 'MemberExpression') return [...chain(node.object), node.property.name];
  return chain(node.callee ?? node.tag ?? { type: 'Identifier' });
}

const bodyOf = call => call.arguments.find(arg => /Function/.test(arg.type));
/** `test('…', …, () => {})` or `describe('…', () => {})`. */
const isTest = node => node.type === 'CallExpression' && TESTS.includes(chain(node.callee)[0]) && Boolean(bodyOf(node));

/** `expect(x).toBe(y)`, `expect.poll(…)` and `expect.soft(…)` with their matcher; not `expect(x)` or `expect.any(…)`. */
function isCheck(node) {
  if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') return false;
  let of = node.callee.object;
  while (of.type === 'MemberExpression') of = of.object;
  return of.type === 'CallExpression' && /^expect(,(poll|soft))?$/.test(chain(of.callee).join());
}

/** `test.skip()` or `test.fixme(true, …)` in the body: always off. One with a condition is off in some browsers only. */
const turnsOff = node =>
  node.type === 'CallExpression' &&
  TESTS.includes(chain(node.callee)[0]) &&
  OFF.includes(chain(node.callee)[1]) &&
  (!node.arguments.length || node.arguments[0].value === true);

function checks(node) {
  let found = false;
  full(node, inner => (found ||= isCheck(inner)));
  return found;
}

/** Runs, and must pass: neither its name, its options (`{ skip: true }`) nor a line of its own turns it off. */
const isLive = node =>
  chain(node.callee)
    .slice(1)
    .every(name => LIVE.includes(name)) &&
  !node.arguments.some(arg => arg.properties?.some(p => OFF.includes(p.key?.name))) &&
  !bodyOf(node).body.body?.some(line => line.expression && turnsOff(line.expression));

const titleOf = ({ arguments: [title] }) => title.value ?? title.quasis?.map(q => q.value.cooked).join(' ') ?? '';

function webTitles(file, text) {
  const tree = acorn.parse(codeOf(file, text), { ecmaVersion: 'latest', sourceType: 'module' });
  const titles = [];
  ancestor(tree, {
    CallExpression(node, _, above) {
      const tests = above.filter(isTest); // the describes around it, then itself
      if (tests.at(-1) !== node || chain(node.callee).includes('describe') || !tests.every(isLive)) return;
      if (checks(bodyOf(node))) titles.push(tests.map(titleOf).join(' '));
    },
  });
  return titles;
}

/* What is not Swift code: comments, strings and what #if false leaves out. */
const NOT_SWIFT =
  /\/\/.*|\/\*[\s\S]*?\*\/|^[ \t]*#if false\b[\s\S]*?^[ \t]*#endif|(#*)"""[\s\S]*?"""\1|#"[^\n]*?"#|"(?:\\.|[^"\\\n])*"/gm;

/** From the first { at or after `from` to the } that closes it. */
function block(code, from) {
  const start = code.indexOf('{', from);
  let depth = 0;
  let end = start;
  do depth += { '{': 1, '}': -1 }[code[end]] ?? 0;
  while (depth && ++end < code.length);
  return { start, end };
}

function swiftTitles(file, text) {
  let code = text.replace(NOT_SWIFT, what => what.replace(/[^\n]/g, ' '));
  // A suite or a test that is .disabled, or .enabled only when asked for, is not run with the rest.
  const isOff = head => /\.(disabled|enabled)\b/.test(head);
  for (const { index } of code.matchAll(/@Suite\b/g)) {
    const { start, end } = block(code, index);
    if (isOff(code.slice(index, start))) code = code.slice(0, start) + ' '.repeat(end - start) + code.slice(end);
  }
  const titles = [];
  for (const { index } of code.matchAll(/@Test\b/g)) {
    const func = code.indexOf('func ', index);
    const { start, end } = block(code, func);
    if (isOff(code.slice(index, func)) || !/#(expect|require)\b/.test(code.slice(start, end))) continue;
    const above = /(?:(?<![^\n])[ \t]*\/\/.*\n)*[ \t]*$/.exec(text.slice(0, index))[0];
    // A test commented out right above this one is not what this one is called.
    titles.push((above.includes('@Test') ? '' : above) + text.slice(index, func));
  }
  return titles;
}

/** The words that name each live test of a file: its title and its describes', or the comment right above a Swift one. */
export const provenTitles = (file, text) => (file.endsWith('.swift') ? swiftTitles : webTitles)(file, text);
