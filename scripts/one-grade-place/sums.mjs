// Finds a grade being worked out, by the shape of the sum and the names in it.
//
// Narrow on purpose: a check that stops honest arithmetic is one people learn to get round. So it can't catch
//   - a sum whose names say nothing of grades (total / count), or one spread over several lines;
//   - which grade is chosen, the best, the latest, the median by its place, or two put in order;
//   - the right sum asked about the wrong work, term or student;
//   - a function of door/ or shared/ that already works one out, called from somewhere new;
//   - a mistake inside layer/grades/.
// tests/student-levels-same-as-teacher.test.js looks for the last three, by comparing what each side shows.
import { walk } from './live.mjs';

/** @typedef {{ what: string, node: any }} Sum */

const words = (/** @type {string} */ name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/);
/** @param {string} list */
const saying = list => {
  const set = new Set(list.split(' '));
  return (/** @type {string} */ name) => words(name).some(word => set.has(word));
};
const LEVEL = saying('level levels average averages avg mean median overall proficiency');
const PERCENT = saying('percent percents percentage pct');
const POINTS = saying('points score scores earned');
/** "grade" and "mark" alone: gradesIn and marksLeft are counts. */
const isGrade = (/** @type {string} */ name) =>
  /^(?:grades?|marks?)$/.test(name) || LEVEL(name) || PERCENT(name) || POINTS(name);

/** Points alone have no cut-off: they need a total first. */
const isOutOf100 = (/** @type {string} */ name) => name === 'score' || (isGrade(name) && !POINTS(name));

/** A list of points may be places on a page. */
const isOfLevels = (/** @type {string} */ name) => name === 'scores' || (isGrade(name) && !POINTS(name));

export const bare = (/** @type {any} */ node) => {
  while (/^(?:TS(?:As|NonNull|Satisfies)Expression|ParenthesizedExpression)$/.test(node?.type)) node = node.expression;
  return node;
};
/** What a value is called: cell.points, (level ?? 0), Number(row.level), Math.min(most, points), levels[id].
    @param {any} node @param {(name: string) => boolean} says @returns {boolean} */
function called(node, says) {
  node = bare(node);
  const any = (/** @type {any[]} */ ...nodes) => nodes.some(each => called(each, says));
  switch (node?.type) {
    case 'Identifier':
      return says(node.name);
    case 'MemberExpression':
    case 'OptionalMemberExpression':
      if (node.property.name === 'value' && bare(node.object).name === 'cell') return true;
      if (node.computed || node.property.name === 'value') return any(node.object);
      return any(node.property);
    case 'LogicalExpression':
    case 'BinaryExpression':
      return any(node.left, node.right);
    case 'ConditionalExpression':
      return any(node.consequent, node.alternate);
    case 'UnaryExpression':
      return any(node.argument);
    case 'CallExpression':
      return any(node.callee, ...node.arguments);
    default:
      return false;
  }
}
const number = (/** @type {any} */ node) => (bare(node)?.type === 'NumericLiteral' ? bare(node).value : null);
const mathCall = (/** @type {any} */ node, /** @type {RegExp} */ name) =>
  node.type === 'CallExpression' && node.callee.object?.name === 'Math' && name.test(node.callee.property?.name);

/** Half of it, or a figure put to so many decimals. */
const isRounding = (/** @type {number | null} */ by) => by !== null && (by === 2 || by >= 10);

/** Points over a total, a level over 4. @param {any} node */
function isShare(node) {
  if (node.type !== 'BinaryExpression') return false;
  const { operator, left, right } = node;
  if (operator === '/') return called(left, isGrade) && !isRounding(number(right));
  if (operator !== '*') return false;
  const over = [left, right].map(bare);
  // points * (100 / total), and level * 25
  return over.some((one, at) => {
    const other = over[1 - at];
    const isOver = one.type === 'BinaryExpression' && one.operator === '/' && !called(one.left, isGrade);
    return (isOver && called(other, isGrade)) || (number(one) === 25 && called(other, LEVEL));
  });
}

/** Values added up: a reduce, or a sum(). @param {any} node */
function addsUp(node) {
  let found = false;
  walk(node, each => {
    if (each.type !== 'CallExpression') return;
    const { callee } = each;
    found ||= callee.property?.name === 'reduce' || saying('sum total')(callee.name ?? callee.property?.name ?? '');
  });
  return found;
}
/** The names a sum stands under: averageOf in `const averageOf = …`. @param {any[]} above */
const standsIn = above =>
  above.flatMap(each => [each.id?.name, each.type === 'ObjectProperty' && each.key?.name].filter(Boolean)).slice(0, 2);

/** The levels or the scores added up and divided. @param {any} node @param {any[]} above */
function isMean(node, above) {
  if (node.type !== 'BinaryExpression' || node.operator !== '/' || isRounding(number(node.right))) return false;
  const over = bare(node.right);
  // all / levels.length, after a loop
  if (over.property?.name === 'length' && called(over.object, isOfLevels) && bare(node.left).type === 'Identifier')
    return true;
  if (!addsUp(node.left)) return false;
  let isOfGrades = standsIn(above).some(isGrade);
  walk(node.left, each => void (isOfGrades ||= each.type === 'Identifier' && isGrade(each.name)));
  return isOfGrades;
}

const LETTER = /^(?:A|B|C\+|C|C-|F|Emerging|Developing|Proficient|Extending)$/;
const text = (/** @type {any} */ node) => (bare(node)?.type === 'StringLiteral' ? node.value : '');
const isCutOff = (/** @type {number | null} */ at) =>
  at !== null && ((at >= 40 && at < 100) || (at > 1 && at < 4.5 && !Number.isInteger(at)));

/** percent >= 86, level < 2.5, and any number that gives a letter: n >= 86 ? 'A' : … @param {any} node @param {any[]} above */
function isLimit(node, above) {
  if (node.type !== 'BinaryExpression' || !/^[<>]=?$/.test(node.operator)) return false;
  const [value, at] = number(node.right) === null ? [node.right, number(node.left)] : [node.left, number(node.right)];
  if (at === null) return false;
  if (isCutOff(at) && called(value, Number.isInteger(at) ? isOutOf100 : LEVEL)) return true;
  const [asker] = above;
  if (asker?.test !== node || !asker.consequent) return false;
  const [then] = [asker.consequent.body ?? asker.consequent].flat();
  return LETTER.test(text(then?.argument ?? then));
}

/** { A: 86, B: 73, 'C+': 67 }, or the same as a list. @param {any} node */
function isTable(node) {
  const lines =
    node.type === 'ObjectExpression' ? node.properties : node.type === 'ArrayExpression' ? node.elements : [];
  if (lines.length < 3) return false;
  const isLine = (/** @type {any} */ line) => {
    let [letter, cut] = [LETTER.test(line?.key?.name ?? ''), false];
    walk(line, each => {
      letter ||= LETTER.test(text(each));
      cut ||= isCutOff(number(each));
    });
    return letter && cut;
  };
  return lines.filter(isLine).length > 2;
}

const FACTOR = saying('factor weight');
const WORTH = saying('worth value values points');
const isNamed = (/** @type {any} */ node, /** @type {string} */ name) => bare(node)?.name === name;

/** What stands in where a class or its work says nothing: factor > 0 ? factor : 1, scoring === 'complete' ? 1 : outOf, and
    points[level] ?? level. @param {any} node */
function isUsual(node) {
  if (node.type === 'LogicalExpression')
    return node.operator !== '&&' && isNamed(node.right, 'level') && says(node.left, WORTH);
  if (node.type !== 'ConditionalExpression') return false;
  const { test, consequent, alternate } = node;
  if (test.type !== 'BinaryExpression') return false;
  if (/^===?$/.test(test.operator) && [test.left, test.right].some(each => text(each) === 'complete'))
    return number(consequent) === 1;
  return test.operator === '>' && number(test.right) === 0 && number(alternate) === 1 && says(consequent, FACTOR);
}
/** Whether a name in it does, or a part of a name written out: row[`level_${level}_value`].
    @param {any} node @param {(name: string) => boolean} what */
function says(node, what) {
  let found = false;
  walk(node, each => void (found ||= what(each.name ?? each.value?.cooked ?? '')));
  return found;
}

/** level.toFixed(1), Math.round(average). @param {any} node */
const isRounded = node =>
  (node.type === 'CallExpression' && node.callee.property?.name === 'toFixed' && called(node.callee.object, isGrade)) ||
  (mathCall(node, /^(?:round|floor|ceil|trunc)$/) && called(node.arguments[0], LEVEL));

/** @param {any} tree @returns {Sum[]} the outermost of each */
export function sumsIn(tree) {
  /** @type {Sum[]} */
  const found = [];
  walk(tree, (node, above) => {
    const what =
      (isTable(node) && 'a table of cut-offs') ||
      (isLimit(node, above) && 'a cut-off') ||
      (isMean(node, above) && 'a mean') ||
      (isShare(node) && 'points over a total, or a level over 4') ||
      (isRounded(node) && 'a level rounded') ||
      (isUsual(node) && 'what stands in for a setting nobody chose');
    if (what && !found.some(({ node: { start, end } }) => start <= node.start && node.end <= end))
      found.push({ what, node });
  });
  return found;
}

// Swift and SQL are read a line at a time: a grade over something, an average, and a cut-off.
const NAMED = '\\w*(?:level|points|score|average|earned|percentage|percent|pct|grade)';
const OVER = `\\b${NAMED}(?:::\\w+)?\\)*\\s*\\/(?!\\s*(?:2\\b|\\d{2}))`;
const CUT = `\\b${NAMED}\\)*\\s*[<>]=?\\s*[4-9]\\d\\b|[<>]=?\\s*[4-9]\\d\\b[^\\n]*['"](?:A|B|C\\+|C|C-)['"]`;
const OTHER = {
  swift: new RegExp(
    `${OVER}|${CUT}|(?:level|score|points|grade)\\w*[^\\n]*\\.reduce\\(0(?:\\.0)?, \\+\\)[^\\n]* \\/ `,
    'i',
  ),
  sql: new RegExp(`${OVER}|${CUT}|\\bavg\\s*\\(|\\bsum\\([^)]*${NAMED}\\b[^)]*\\)\\s*\\/|\\bpercentile_`, 'i'),
};
const REMARK = { swift: /\/\/.*$/, sql: /--.*$/ };
/** @param {string} source @param {'swift' | 'sql'} kind @returns {{ line: number, text: string }[]} */
export const sumLines = (source, kind) =>
  source.split('\n').flatMap((line, at) => {
    const code = line.replace(REMARK[kind], '');
    return OTHER[kind].test(code) ? [{ line: at + 1, text: code.trim() }] : [];
  });
