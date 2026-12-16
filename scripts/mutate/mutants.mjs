// scripts/mutate/mutants.mjs: the planted bugs for mutation testing (scripts/mutate.mjs), worked out from a file's
// text with acorn. Pure: text in, a list of mutants out, the same list every time, in source order.
//
// A mutant is one small change at one place: { id, start, end, original, replacement, operator, line, column,
// owner, fn }. `owner` is the index of the innermost function the change sits in (null at top level), which is what
// the coverage pass records as reached; `fn` is the name a person reads in the report.
//
// Left alone, on purpose:
// - comments (acorn never sees them) and every string: no operator here changes a string, so a sentence a teacher
//   reads, an error's message and a CSS class all stay as they are;
// - `+` and `+=` with a string or template on either side, which join text rather than add numbers;
// - everything inside a `console.*(...)` call and a `throw`'s argument, which only word a message.
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

/** The fixed list. Each entry is one kind of mistake a person makes when writing grade math. */
export const OPERATORS = [
  'boundary', // < <=  > >=   (a cut-off off by one: 86 is an A, or is not)
  'equality', // === !==  == !=
  'arithmetic', // + -  * /  % *
  'logical', // && ||  ?? ||   (0 read as "no score", or a rule that needs both read as either)
  'negate-condition', // if (c) and c ? a : b read as !(c)
  'remove-not', // !x read as x
  'remove-minus', // -x read as x
  'number', // n read as n + 1   (a constant moved by one)
  'boolean', // true false
  'empty-return', // return x read as return undefined
  'math', // Math.round floor ceil, max min, abs(x) as x
  'update', // ++ --  += -=  *= /=
];

const SWAP = {
  boundary: { '<': '<=', '<=': '<', '>': '>=', '>=': '>' },
  equality: { '===': '!==', '!==': '===', '==': '!=', '!=': '==' },
  arithmetic: { '+': '-', '-': '+', '*': '/', '/': '*', '%': '*' },
  logical: { '&&': '||', '||': '&&', '??': '||' },
  update: { '++': '--', '--': '++', '+=': '-=', '-=': '+=', '*=': '/=', '/=': '*=' },
};
const MATH = { round: 'floor', floor: 'ceil', ceil: 'floor', max: 'min', min: 'max', trunc: 'round' };

const isText = n => (n.type === 'Literal' && typeof n.value === 'string') || n.type === 'TemplateLiteral';
const isFunction = n =>
  n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';

/** Parse as a classic script (calc.js is one); a module's text falls back to module parsing. */
export function parse(text) {
  const opts = { ecmaVersion: 'latest', locations: true, allowHashBang: true };
  try {
    return acorn.parse(text, { ...opts, sourceType: 'script' });
  } catch {
    return acorn.parse(text, { ...opts, sourceType: 'module' });
  }
}

/** The name a person would look for: a declaration's own name, or the variable or property it is assigned to. */
function functionName(fn, parent) {
  if (fn.id && fn.id.name) return fn.id.name;
  if (!parent) return null;
  if (parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier') return parent.id.name;
  if ((parent.type === 'Property' || parent.type === 'MethodDefinition') && parent.key)
    return parent.key.name || String(parent.key.value);
  if (parent.type === 'AssignmentExpression') {
    const l = parent.left;
    if (l.type === 'Identifier') return l.name;
    if (l.type === 'MemberExpression' && !l.computed) return l.property.name;
  }
  return null;
}

/** Every function in the text, in source order: { index, node, name } where name falls back to the nearest named one around it. */
export function functionsOf(ast) {
  const list = [];
  walk.fullAncestor(ast, (node, _state, ancestors) => {
    if (!isFunction(node)) return;
    const parent = ancestors[ancestors.length - 2];
    let name = functionName(node, parent);
    if (!name) {
      for (let i = ancestors.length - 2; i >= 0 && !name; i--) {
        const a = ancestors[i];
        if (isFunction(a)) name = functionName(a, ancestors[i - 1]);
      }
      name = (name || '(top level)') + ' (inner function)';
    }
    list.push({ node, name });
  });
  list.sort((a, b) => a.node.start - b.node.start || b.node.end - a.node.end);
  list.forEach((f, i) => (f.index = i));
  return list;
}

/** The innermost function around [start, end), or null at top level. */
function ownerOf(fns, start, end) {
  let best = null;
  for (const f of fns) {
    if (f.node.start > start) break;
    if (f.node.start <= start && end <= f.node.end) best = f;
  }
  return best;
}

/** Spans whose changes are left out: console calls and throw arguments. */
function skippedSpans(ast) {
  const spans = [];
  walk.full(ast, node => {
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'MemberExpression' &&
      node.callee.object.type === 'Identifier' &&
      node.callee.object.name === 'console'
    )
      spans.push([node.start, node.end]);
    if (node.type === 'ThrowStatement' && node.argument) spans.push([node.argument.start, node.argument.end]);
  });
  return spans;
}

/** Where an operator sits between two operands: the first match of `op` in the text between them. */
function operatorAt(text, from, to, op) {
  const between = text.slice(from, to);
  // Step past comments and brackets: the operator is the first occurrence outside a comment.
  const re = /\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
  const clean = between.replace(re, m => ' '.repeat(m.length));
  const i = clean.indexOf(op);
  return i < 0 ? -1 : from + i;
}

/**
 * Every mutant of `text`, in source order. `lines` ([first, last], 1-based) keeps only those starting in that range.
 * @param {string} text
 * @param {{ lines?: [number, number] }} [options]
 */
export function listMutants(text, options = {}) {
  const ast = parse(text);
  const fns = functionsOf(ast);
  const skipped = skippedSpans(ast);
  const inSkipped = (s, e) => skipped.some(([a, b]) => a <= s && e <= b);
  const out = [];
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lineStarts.push(i + 1);
  const position = offset => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, column: offset - lineStarts[lo] + 1 };
  };
  const add = (operator, start, end, replacement) => {
    if (inSkipped(start, end)) return;
    const original = text.slice(start, end);
    if (original === replacement) return;
    const owner = ownerOf(fns, start, end);
    out.push({
      operator,
      start,
      end,
      original,
      replacement,
      ...position(start),
      owner: owner ? owner.index : null,
      fn: owner ? owner.name : '(top level)',
    });
  };
  const swapOperator = (kind, node, left, right, op) => {
    const to = SWAP[kind][op];
    if (!to) return;
    const at = operatorAt(text, left.end, right.start, op);
    if (at >= 0) add(kind, at, at + op.length, to);
  };

  walk.fullAncestor(ast, (node, _state, ancestors) => {
    const parent = ancestors[ancestors.length - 2];
    switch (node.type) {
      case 'BinaryExpression': {
        const op = node.operator;
        if (SWAP.boundary[op]) swapOperator('boundary', node, node.left, node.right, op);
        else if (SWAP.equality[op]) swapOperator('equality', node, node.left, node.right, op);
        else if (SWAP.arithmetic[op]) {
          if (op === '+' && (isText(node.left) || isText(node.right))) break;
          swapOperator('arithmetic', node, node.left, node.right, op);
        }
        break;
      }
      case 'LogicalExpression':
        swapOperator('logical', node, node.left, node.right, node.operator);
        break;
      case 'AssignmentExpression':
        if (SWAP.update[node.operator] && !(node.operator === '+=' && isText(node.right)))
          swapOperator('update', node, node.left, node.right, node.operator);
        break;
      case 'UpdateExpression': {
        const op = node.operator;
        const at = node.prefix ? node.start : node.end - 2;
        add('update', at, at + 2, SWAP.update[op]);
        break;
      }
      case 'IfStatement':
      case 'ConditionalExpression': {
        const t = node.test;
        add('negate-condition', t.start, t.end, '!(' + text.slice(t.start, t.end) + ')');
        break;
      }
      case 'UnaryExpression':
        // The operator's own character only: the text up to the argument can hold a bracket too.
        if (node.operator === '!') add('remove-not', node.start, node.start + 1, '');
        else if (node.operator === '-') add('remove-minus', node.start, node.start + 1, '');
        break;
      case 'Literal':
        if (typeof node.value === 'number') {
          // Not a property key ({ 1: ... }) and not a member's computed index's position only.
          if (parent && parent.type === 'Property' && parent.key === node) break;
          add('number', node.start, node.end, String(node.value + 1));
        } else if (typeof node.value === 'boolean') add('boolean', node.start, node.end, String(!node.value));
        break;
      case 'ReturnStatement': {
        const a = node.argument;
        if (!a) break;
        if (a.type === 'Identifier' && a.name === 'undefined') break;
        if (a.type === 'Literal' && a.value === null) break;
        add('empty-return', a.start, a.end, 'undefined');
        break;
      }
      case 'CallExpression': {
        const c = node.callee;
        if (
          c.type === 'MemberExpression' &&
          !c.computed &&
          c.object.type === 'Identifier' &&
          c.object.name === 'Math' &&
          c.property.type === 'Identifier'
        ) {
          const name = c.property.name;
          if (MATH[name]) add('math', c.property.start, c.property.end, MATH[name]);
          else if (name === 'abs' && node.arguments.length === 1) {
            const a = node.arguments[0];
            add('math', node.start, node.end, '(' + text.slice(a.start, a.end) + ')');
          }
        }
        break;
      }
    }
  });

  out.sort((a, b) => a.start - b.start || a.end - b.end || a.operator.localeCompare(b.operator));
  const kept = options.lines ? out.filter(m => m.line >= options.lines[0] && m.line <= options.lines[1]) : out;
  kept.forEach((m, i) => (m.id = i + 1));
  return kept;
}

/** The text with one mutant applied. */
export function applyMutant(text, m) {
  return text.slice(0, m.start) + m.replacement + text.slice(m.end);
}

/**
 * The text with a probe at the start of every function, for the coverage pass: each function, when it runs, records
 * its index in globalThis.__fvMutHits. A block body gets a statement; an arrow's expression body becomes (probe, body).
 */
export function instrument(text) {
  const fns = functionsOf(parse(text));
  const inserts = [];
  for (const f of fns) {
    const probe = `(globalThis.__fvMutHits && (globalThis.__fvMutHits[${f.index}] = 1))`;
    const body = f.node.body;
    if (body.type === 'BlockStatement') {
      // After any directive prologue ('use strict'), so the directive keeps its meaning.
      let at = body.start + 1;
      for (const s of body.body) {
        if (s.type === 'ExpressionStatement' && s.directive) at = s.end;
        else break;
      }
      inserts.push([at, probe + ';']);
    } else {
      inserts.push([body.start, '(' + probe + ', ']);
      inserts.push([body.end, ')']);
    }
  }
  inserts.sort((a, b) => b[0] - a[0]);
  let out = text;
  for (const [at, s] of inserts) out = out.slice(0, at) + s + out.slice(at);
  return out;
}
