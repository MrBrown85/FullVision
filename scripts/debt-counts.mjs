// scripts/debt-counts.mjs: counts of the eight code-quality debts on the Board
// (cq-helpers, cq-html-strings, cq-data-simplify, cq-typecheck,
// cq-calc-caches, cq-modules, cq-css-important, cq-modern-syntax). Each count
// may only go down: CI compares a pull request with main, and main with the
// commit before it, and fails when any count rose. There is no baseline file
// to keep up to date: a count that falls stays down because the next change
// is compared with it.
//
// The one exception is a rise Colin approved, written in
// scripts/debt-raises.json with the exact before and after counts. It lets
// only that rise through: the same count rising from any other number still
// fails, so an approval is spent the moment the count moves on.
//
// Moving code between files changes no count (a split stays green), so every
// count is a total over the app, never per file. A file moved into the app
// folders from outside them (the sign-in page script to shared/, Dec 13
// 2026) is counted at REF too, at its new path (movedIn), so the move adds
// nothing; what it held was there before, only uncounted.
//
//   node scripts/debt-counts.mjs                  print today's counts
//   node scripts/debt-counts.mjs --compare REF    fail if any count is higher than at REF
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';
import * as eslintScope from 'eslint-scope';
import { DIRS, EXEMPT } from './typecheck-ratchet.mjs';
import { sourceTypeOf } from './source-type.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// One line each, in the Board's priority order. `card` is the Board card.
export const COUNTS = [
  { key: 'copiedHelpers', card: 'cq-helpers', label: 'Copied helpers (a function written out again, word for word)' },
  {
    key: 'innerHtml',
    card: 'cq-html-strings',
    label: 'HTML built from text (innerHTML, outerHTML, insertAdjacentHTML)',
  },
  { key: 'twoSpellings', card: 'cq-data-simplify', label: 'Fields read in both spellings (course_id || courseId)' },
  { key: 'strictTypeErrors', card: 'cq-typecheck', label: 'Errors strict type checking would raise' },
  { key: 'cacheClears', card: 'cq-calc-caches', label: 'Places that must remember clearProfCache()' },
  { key: 'loadChecks', card: 'cq-modules', label: 'typeof checks for a name from another file' },
  { key: 'important', card: 'cq-css-important', label: 'CSS !important' },
  { key: 'varDeclarations', card: 'cq-modern-syntax', label: 'var declarations' },
];

const PARSE = { ecmaVersion: 'latest', range: true, tokens: true, comment: false };

export function parse(source) {
  const text = source.replace(/^#!.*/, '');
  return espree.parse(text, { ...PARSE, sourceType: sourceTypeOf(text) });
}

// Every node in the tree, depth first.
function* nodes(node) {
  if (!node || typeof node.type !== 'string') return;
  yield node;
  for (const k of Object.keys(node)) {
    if (k === 'parent' || k === 'range' || k === 'loc') continue;
    const v = node[k];
    if (Array.isArray(v)) for (const c of v) yield* nodes(c);
    else if (v && typeof v.type === 'string') yield* nodes(v);
  }
}

const propName = m =>
  m && m.type === 'MemberExpression'
    ? !m.computed && m.property.type === 'Identifier'
      ? m.property.name
      : m.property.type === 'Literal' && typeof m.property.value === 'string'
        ? m.property.value
        : null
    : null;

// A named function's text as tokens, so spacing and comments don't matter.
// Returns [{ name, key }] for function declarations and `var f = function…`.
export function namedFunctions(ast) {
  const out = [];
  const text = (n, tokens) =>
    tokens
      .filter(t => t.range[0] >= n.range[0] && t.range[1] <= n.range[1])
      .map(t => t.value)
      .join(' ');
  for (const n of nodes(ast)) {
    if (n.type === 'FunctionDeclaration' && n.id) out.push({ name: n.id.name, key: text(n, ast.tokens) });
    else if (
      n.type === 'VariableDeclarator' &&
      n.id.type === 'Identifier' &&
      n.init &&
      (n.init.type === 'FunctionExpression' || n.init.type === 'ArrowFunctionExpression')
    )
      out.push({ name: n.id.name, key: n.id.name + ' = ' + text(n.init, ast.tokens) });
  }
  return out;
}

// Extra copies: a function with the same name and the same text as another
// counts once for each copy after the first.
export function countCopies(functions) {
  const seen = new Map();
  for (const f of functions) seen.set(f.key, (seen.get(f.key) || 0) + 1);
  let n = 0;
  for (const c of seen.values()) n += c - 1;
  return n;
}

export function countInnerHtml(ast) {
  let n = 0;
  for (const x of nodes(ast)) {
    if (x.type === 'AssignmentExpression' && ['innerHTML', 'outerHTML'].includes(propName(x.left))) n++;
    else if (x.type === 'CallExpression' && propName(x.callee) === 'insertAdjacentHTML') n++;
  }
  return n;
}

const camel = s => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

// A chain of || or ?? that reads the same field in both spellings:
// `r.course_id || r.courseId`. Counted once per chain.
export function countTwoSpellings(ast) {
  let n = 0;
  const inChain = new Set();
  for (const x of nodes(ast)) {
    if (x.type !== 'LogicalExpression' || x.operator === '&&' || inChain.has(x)) continue;
    const names = [];
    const walk = e => {
      if (e.type === 'LogicalExpression' && e.operator !== '&&') {
        inChain.add(e);
        walk(e.left);
        walk(e.right);
      } else {
        const p = propName(e);
        if (p) names.push(p);
      }
    };
    walk(x);
    const snake = names.filter(p => p.includes('_') && /[a-z]/.test(p));
    if (snake.some(s => names.includes(camel(s)) && camel(s) !== s)) n++;
  }
  return n;
}

export function countCacheClears(ast) {
  let n = 0;
  for (const x of nodes(ast)) {
    if (x.type !== 'CallExpression') continue;
    const c = x.callee;
    if ((c.type === 'Identifier' && c.name === 'clearProfCache') || propName(c) === 'clearProfCache') n++;
  }
  return n;
}

// `typeof name` where nothing in the file declares the name: a check that
// another script has loaded.
export function countLoadChecks(ast) {
  const manager = eslintScope.analyze(ast, { ecmaVersion: 2022, sourceType: ast.sourceType, ignoreEval: true });
  const global = manager.globalScope;
  const declaredTop = new Set(global.variables.filter(v => v.defs.length).map(v => v.name));
  let n = 0;
  // eslint-scope gives no parent links, so match each typeof to a name by position.
  const unresolved = new Set(
    global.through.filter(r => !declaredTop.has(r.identifier.name)).map(r => r.identifier.range[0]),
  );
  for (const x of nodes(ast)) {
    if (x.type === 'UnaryExpression' && x.operator === 'typeof' && x.argument.type === 'Identifier') {
      if (unresolved.has(x.argument.range[0])) n++;
    }
  }
  return n;
}

export function countVar(ast) {
  let n = 0;
  for (const x of nodes(ast)) if (x.type === 'VariableDeclaration' && x.kind === 'var') n++;
  return n;
}

export function countImportant(css) {
  return (css.replace(/\/\*[\s\S]*?\*\//g, '').match(/!\s*important\b/gi) || []).length;
}

function walk(root, dir, ext, out) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = dir ? dir + '/' + e.name : e.name;
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      walk(root, rel, ext, out);
    } else if (e.name.endsWith(ext)) out.push(rel);
  }
}

// The files to count. In a git checkout, only the files git tracks, so
// untracked folders (test reports, a node_modules link, scratch copies) never
// count on one computer and not on CI. Elsewhere (the --compare copy, which
// git archive filled with tracked files only), every file on disk.
function filesUnder(root, ext) {
  if (fs.existsSync(path.join(root, '.git'))) {
    return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 })
      .split('\0')
      .filter(f => f.endsWith(ext) && fs.existsSync(path.join(root, f)));
  }
  const out = [];
  walk(root, '', ext, out);
  return out;
}

export function appJsFiles(root) {
  return filesUnder(root, '.js')
    .filter(f => DIRS.some(d => f.startsWith(d + '/')))
    .filter(f => !EXEMPT.some(re => re.test(f)))
    .sort();
}

export function cssFiles(root) {
  return filesUnder(root, '.css').sort();
}

export function strictTypeErrors(root) {
  const tsc = path.join(ROOT, 'node_modules', '.bin', 'tsc');
  // Without tsc every count would be 0 on both sides of --compare, and a rise would pass unseen.
  if (!fs.existsSync(tsc)) throw new Error(tsc + ' not found: run npm ci first');
  let output = '';
  try {
    output = execFileSync(tsc, ['-p', 'tsconfig.json', '--noEmit', '--strict'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
  } catch (e) {
    output = String(e.stdout || '');
  }
  return (output.match(/error TS\d+/g) || []).length;
}

export function countAll(root) {
  const counts = {
    copiedHelpers: 0,
    innerHtml: 0,
    twoSpellings: 0,
    strictTypeErrors: 0,
    cacheClears: 0,
    loadChecks: 0,
    important: 0,
    varDeclarations: 0,
  };
  const functions = [];
  for (const f of appJsFiles(root)) {
    let ast;
    try {
      ast = parse(fs.readFileSync(path.join(root, f), 'utf8'));
    } catch (e) {
      throw new Error(`${f} did not parse: ${e.message}`);
    }
    functions.push(...namedFunctions(ast));
    counts.innerHtml += countInnerHtml(ast);
    counts.twoSpellings += countTwoSpellings(ast);
    counts.cacheClears += countCacheClears(ast);
    counts.loadChecks += countLoadChecks(ast);
    counts.varDeclarations += countVar(ast);
  }
  counts.copiedHelpers = countCopies(functions);
  for (const f of cssFiles(root)) counts.important += countImportant(fs.readFileSync(path.join(root, f), 'utf8'));
  counts.strictTypeErrors = strictTypeErrors(root);
  return counts;
}

const isApp = f => f.endsWith('.js') && DIRS.some(d => f.startsWith(d + '/')) && !EXEMPT.some(re => re.test(f));

// The app files that git sees as moved since `ref` from a path outside the app
// folders: [{ from, to }]. Compared with the files in `root` as they are now.
export function movedIn(ref, root = ROOT) {
  const out = execFileSync('git', ['diff', '-M', '--name-status', '-z', '--diff-filter=R', ref], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  }).split('\0');
  const moved = [];
  for (let i = 0; i + 2 < out.length; i += 3) {
    const [from, to] = [out[i + 1], out[i + 2]];
    if (/^R/.test(out[i]) && isApp(to) && !isApp(from)) moved.push({ from, to });
  }
  return moved;
}

// The files a count reads, copied out of git at `ref` into a temporary folder,
// with each file moved in since then (movedIn) at its new path.
export function checkout(ref, root = ROOT) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'debt-counts-'));
  const want = [...DIRS, 'types', 'tsconfig.json'];
  const tracked = execFileSync('git', ['ls-tree', '--name-only', ref], { cwd: root, encoding: 'utf8' }).split('\n');
  const css = execFileSync('git', ['ls-tree', '-r', '--name-only', ref], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(f => f.endsWith('.css'));
  const paths = [...new Set([...want.filter(p => tracked.includes(p)), ...css])];
  const tar = execFileSync('git', ['archive', '--format=tar', ref, '--', ...paths], {
    cwd: root,
    maxBuffer: 1 << 30,
  });
  execFileSync('tar', ['-x', '-C', dir], { input: tar });
  for (const { from, to } of movedIn(ref, root)) {
    fs.mkdirSync(path.dirname(path.join(dir, to)), { recursive: true });
    fs.writeFileSync(
      path.join(dir, to),
      execFileSync('git', ['show', `${ref}:${from}`], { cwd: root, maxBuffer: 1 << 28 }),
    );
  }
  return dir;
}

// A rise is approved only by an entry with this count's key and these exact
// before and after numbers.
export function approved(raises, key, from, to) {
  return raises.some(r => r.key === key && r.from === from && r.to === to);
}

export function compare(before, now, raises = []) {
  return COUNTS.filter(c => now[c.key] > before[c.key] && !approved(raises, c.key, before[c.key], now[c.key])).map(
    c =>
      `${c.label} rose from ${before[c.key]} to ${now[c.key]} (Board card ${c.card}). ` +
      `These counts may only go down; take the new one out, or ask Colin before raising it. ` +
      `If he approves, add {"key": "${c.key}", "from": ${before[c.key]}, "to": ${now[c.key]}, ` +
      `"approved": "Colin, <date>", "pr": <number>, "why": "<one sentence>"} to scripts/debt-raises.json.`,
  );
}

export function readRaises(root) {
  const file = path.join(root, 'scripts', 'debt-raises.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
}

function table(now, before) {
  const lines = [];
  for (const c of COUNTS) {
    const was = before ? ` (was ${before[c.key]})` : '';
    lines.push(`${String(now[c.key]).padStart(7)}  ${c.label} [${c.card}]${was}`);
  }
  return lines.join('\n');
}

function main(argv) {
  const now = countAll(ROOT);
  const i = argv.indexOf('--compare');
  if (i < 0) {
    console.log(table(now));
    return 0;
  }
  const ref = argv[i + 1];
  const dir = checkout(ref);
  let before;
  try {
    before = countAll(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(table(now, before));
  const problems = compare(before, now, readRaises(ROOT));
  for (const p of problems) console.error(p);
  return problems.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
