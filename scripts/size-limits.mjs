// scripts/size-limits.mjs — how long a source file and a function may be.
//
// New code: a file at most FILE_LIMIT lines, a function at most
// FUNCTION_LIMIT lines (Colin, 2026-11-26; DECISIONS, "Size limits for new
// code"). Code already longer is listed in a baseline with its length today:
// it may stay the same or shrink, never grow, and a listed number comes down
// when the code does. tests/file-size.test.js and tests/function-size.test.js
// hold the code to them.
//
// The baseline is one small file per source file, in tests/size-baseline/ at
// the source's own path plus .json (tests/size-baseline/teacher/ui.ts.json):
// { "lines": the file's limit, "functions": { name: limit } }, either part
// left out when it has none. Two pull requests that change limits in two
// different source files never touch the same file here
// (docs/decisions/2026-12-01-conflict-proof-shared-files.md).
//
// Lines are counted as ESLint's max-lines and max-lines-per-function count
// them: every line, comments and blank lines included. A function invoked
// where it is written (the `(function () { … })()` that wraps a page file) is
// not a function for this count, as ESLint's IIFEs option leaves it out.
//
//   node scripts/size-limits.mjs           report what is over and what fails
//   node scripts/size-limits.mjs --update  lower and drop baseline entries to
//                                          match the code, and follow functions
//                                          that moved to another file; never
//                                          raises an entry. It adds a file only
//                                          when listed files shrank by nearly as
//                                          much: the file holds code that moved
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import { DIRS, EXEMPT } from './typecheck-ratchet.mjs';
import { sourceTypeOf } from './source-type.mjs';
import { isCodeFile, codeOf } from './source-code.mjs';
import { isGeneratedList } from './modules/entry-list.mjs';

export const FILE_LIMIT = 400;
export const FUNCTION_LIMIT = 50;
/* New files that hold moved code may be this much longer, in all, than what
   left the listed files: scripts/split/cut.mjs writes wiring, and each new file
   has a header. Class Settings' split (PR 1844) came to 1.17. */
export const MOVED_ALLOWANCE = 1.25;
export const BASELINE_DIR = 'tests/size-baseline';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

export function sourceFiles(root = ROOT) {
  const out = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = dir + '/' + entry.name;
      if (entry.isDirectory()) walk(rel);
      else if (isCodeFile(entry.name) && !EXEMPT.some(re => re.test(rel))) out.push(rel);
    }
  };
  DIRS.forEach(walk);
  return out.sort();
}

export const lineCount = text => (text.match(/\n/g) || []).length;

/* ── Naming a function so its baseline entry survives edits ──────────
   The path of named functions around it, then its own name: the function
   declared, the variable or property it is assigned to, or, for a callback,
   the call it is handed to (`render > forEach callback 2`). The file is not
   part of the name, so --update can follow a function cut to another file. */

function memberText(n) {
  if (n.type === 'Identifier') return n.name;
  if (n.type === 'ThisExpression') return 'this';
  if (n.type === 'MemberExpression' && !n.computed) {
    const left = memberText(n.object);
    return left ? left + '.' + n.property.name : null;
  }
  return null;
}

function keyName(k) {
  if (!k) return null;
  if (k.type === 'Identifier' || k.type === 'PrivateIdentifier') return k.name;
  if (k.type === 'Literal') return String(k.value);
  return null;
}

const isFunction = n =>
  n && (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression');

function isInvokedInPlace(fn, parent) {
  if (!parent) return false;
  if (parent.type === 'CallExpression' && parent.callee === fn) return true;
  // (function () {}).call(this) and .apply
  if (
    parent.type === 'MemberExpression' &&
    parent.object === fn &&
    !parent.computed &&
    (parent.property.name === 'call' || parent.property.name === 'apply')
  )
    return true;
  return false;
}

function ownName(fn, parent) {
  if (fn.id && fn.id.name) return fn.id.name;
  if (!parent) return null;
  if (parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier') return parent.id.name;
  if (parent.type === 'AssignmentExpression' && parent.right === fn) return memberText(parent.left);
  if (
    (parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') &&
    parent.value === fn
  )
    return keyName(parent.key);
  return null;
}

function callbackName(fn, parent) {
  if (
    parent &&
    (parent.type === 'CallExpression' || parent.type === 'NewExpression') &&
    parent.arguments.includes(fn)
  ) {
    const c = parent.callee;
    const name =
      c.type === 'MemberExpression' && !c.computed ? c.property.name : c.type === 'Identifier' ? c.name : null;
    return (name || 'call') + ' callback';
  }
  return 'function';
}

/* Every function over the limit in one file's source, by name. */
export function longFunctions(src, limit = FUNCTION_LIMIT) {
  const ast = acorn.parse(src, {
    ecmaVersion: 'latest',
    sourceType: sourceTypeOf(src),
    locations: true,
    allowHashBang: true,
  });
  const found = {};
  const seen = {};
  const counters = new Map();
  function visit(node, parent, trail) {
    if (!node || typeof node.type !== 'string') return;
    let next = trail;
    if (isFunction(node) && !isInvokedInPlace(node, parent)) {
      let name = ownName(node, parent);
      if (!name) {
        const base = callbackName(node, parent);
        const scope = trail.join(' > ');
        const k = scope + '|' + base;
        counters.set(k, (counters.get(k) || 0) + 1);
        name = base + ' ' + counters.get(k);
      }
      next = trail.concat(name);
      let key = next.join(' > ');
      seen[key] = (seen[key] || 0) + 1;
      if (seen[key] > 1) key += ' #' + seen[key];
      const lines = node.loc.end.line - node.loc.start.line + 1;
      if (lines > limit) found[key] = { lines, line: node.loc.start.line };
    }
    for (const field of Object.keys(node)) {
      if (field === 'loc') continue;
      const v = node[field];
      if (Array.isArray(v)) v.forEach(c => visit(c, node, next));
      else if (v && typeof v.type === 'string') visit(v, node, next);
    }
  }
  visit(ast, null, []);
  return found;
}

/* What the code is today. */
export function measure(root = ROOT) {
  const files = {};
  const functions = {};
  const generated = [];
  for (const rel of sourceFiles(root)) {
    // The marks round what goes with teacher/ (scripts/delete-old-app.mjs) are not counted.
    const src = fs.readFileSync(path.join(root, rel), 'utf8').replace(/^ *\/\/ old-app-only: (start|end)\n/gm, '');
    files[rel] = lineCount(src);
    if (isGeneratedList(src)) generated.push(rel);
    for (const [name, f] of Object.entries(longFunctions(codeOf(rel, src))))
      functions[rel + ' :: ' + name] = { ...f, file: rel, name };
  }
  return { files, functions, generated };
}

/* The baseline folder read back into two flat lists: files by path, and
   functions by `path :: name`, the shape the checks below compare. */
export function readBaselines(root = ROOT) {
  const files = {};
  const functions = {};
  const dir = path.join(root, BASELINE_DIR);
  const walk = rel => {
    for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const sub = rel ? rel + '/' + entry.name : entry.name;
      if (entry.isDirectory()) walk(sub);
      else if (/\.(js|ts)\.json$/.test(entry.name)) {
        const src = sub.slice(0, -'.json'.length);
        const one = JSON.parse(fs.readFileSync(path.join(dir, sub), 'utf8'));
        if (one.lines !== undefined) files[src] = one.lines;
        for (const [name, limit] of Object.entries(one.functions || {})) functions[src + ' :: ' + name] = limit;
      }
    }
  };
  if (fs.existsSync(dir)) walk('');
  return { files, functions };
}

/* One source file's entry as its file holds it, or null when it has none. */
export function baselineEntry(src, files, functions) {
  const one = {};
  if (src in files) one.lines = files[src];
  const prefix = src + ' :: ';
  const fns = Object.keys(functions)
    .filter(k => k.startsWith(prefix))
    .sort()
    .map(k => [k.slice(prefix.length), functions[k]]);
  if (fns.length) one.functions = Object.fromEntries(fns);
  return Object.keys(one).length ? one : null;
}

/* Writes the folder from the two flat lists: a file for each source file that
   has a limit, and none for one that has none. Only files whose text changes
   are written, so an update touches only the source files it is about. */
export function writeBaselines(files, functions, root = ROOT) {
  const dir = path.join(root, BASELINE_DIR);
  const sources = new Set([...Object.keys(files), ...Object.keys(functions).map(k => k.split(' :: ')[0])]);
  const want = new Map();
  for (const src of sources)
    want.set(src + '.json', JSON.stringify(baselineEntry(src, files, functions), null, 2) + '\n');
  const have = [];
  const walk = rel => {
    if (!fs.existsSync(path.join(dir, rel))) return;
    for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const sub = rel ? rel + '/' + entry.name : entry.name;
      if (entry.isDirectory()) walk(sub);
      else if (/\.(js|ts)\.json$/.test(entry.name)) have.push(sub);
    }
  };
  walk('');
  for (const sub of have) if (!want.has(sub)) fs.rmSync(path.join(dir, sub));
  for (const [sub, text] of want) {
    const file = path.join(dir, sub);
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  const prune = rel => {
    const abs = path.join(dir, rel);
    for (const entry of fs.readdirSync(abs, { withFileTypes: true }))
      if (entry.isDirectory()) prune(rel ? rel + '/' + entry.name : entry.name);
    if (rel && fs.readdirSync(abs).length === 0) fs.rmdirSync(abs);
  };
  if (fs.existsSync(dir)) prune('');
}

const fmt = n => n.toLocaleString('en-US');

/* Each problem, in a sentence that says what to do. */
export function fileProblems(now, fileBase) {
  const out = [];
  /* A page's entry, as scripts/modules/entry.mjs writes it, is a list of import lines, one per file the page runs,
     not code: it has no line limit (docs/plans/es-modules-plan.md, slice 10). A file with anything else in it is
     not one, and is held to the limit like any other. */
  const generated = new Set(now.generated || []);
  for (const [rel, lines] of Object.entries(now.files)) {
    if (generated.has(rel)) continue;
    const listed = rel in fileBase;
    if (!listed && lines > FILE_LIMIT)
      out.push(
        `${rel} has ${fmt(lines)} lines; a file may have ${FILE_LIMIT}. Move a part into its own file. ` +
          `If it holds code cut from a listed file, run node scripts/size-limits.mjs --update.`,
      );
    else if (listed && lines > fileBase[rel])
      out.push(
        `${rel} has ${fmt(lines)} lines; it may not grow past ${fmt(fileBase[rel])}. Move a part into its own file.`,
      );
    else if (listed && lines < fileBase[rel])
      out.push(`${rel} shrank to ${fmt(lines)} lines. Run node scripts/size-limits.mjs --update to lower its entry.`);
  }
  for (const rel of Object.keys(fileBase)) {
    if (!(rel in now.files)) out.push(`${rel} is gone. Run node scripts/size-limits.mjs --update.`);
    else if (now.files[rel] <= FILE_LIMIT)
      out.push(`${rel} is within ${FILE_LIMIT} lines. Run node scripts/size-limits.mjs --update.`);
  }
  return out;
}

export function functionProblems(now, fnBase) {
  const out = [];
  for (const [key, f] of Object.entries(now.functions)) {
    if (!(key in fnBase))
      out.push(
        `${f.file}:${f.line} ${f.name} has ${f.lines} lines; a function may have ${FUNCTION_LIMIT}. Split it into smaller functions. ` +
          `If it moved here from another file, run node scripts/size-limits.mjs --update.`,
      );
    else if (f.lines > fnBase[key])
      out.push(
        `${f.file}:${f.line} ${f.name} has ${f.lines} lines; it may not grow past ${fnBase[key]}. Split it into smaller functions.`,
      );
    else if (f.lines < fnBase[key])
      out.push(`${f.file}:${f.line} ${f.name} shrank to ${f.lines} lines. Run node scripts/size-limits.mjs --update.`);
  }
  for (const key of Object.keys(fnBase)) {
    if (!(key in now.functions))
      out.push(`${key} is gone or within ${FUNCTION_LIMIT} lines. Run node scripts/size-limits.mjs --update.`);
  }
  return out;
}

export const problems = (now, fileBase, fnBase) => [...fileProblems(now, fileBase), ...functionProblems(now, fnBase)];

/* The baselines brought down to the code: never raised, never added to,
   except that an entry follows its function to another file when the
   function there is no longer than it was. */
export function updated(now, fileBase, fnBase) {
  const files = {};
  const generated = new Set(now.generated || []);
  for (const [rel, limit] of Object.entries(fileBase)) {
    if (generated.has(rel)) continue;
    const lines = now.files[rel];
    if (lines > FILE_LIMIT) files[rel] = Math.min(limit, lines);
  }
  /* A new file over the limit is listed only when it holds code that moved:
     the listed files shrank, in this same change, by nearly as much as the
     new files hold. (The wiring a cut writes and the lines Prettier re-wraps
     make the new files a little longer than what left.) New code has no
     shrinkage to pay for it, so it is never listed this way. */
  const shrank = Object.entries(fileBase).reduce(
    (sum, [rel, limit]) => sum + Math.max(0, limit - (now.files[rel] || 0)),
    0,
  );
  const arrivals = Object.entries(now.files).filter(
    ([rel, lines]) => !(rel in fileBase) && !generated.has(rel) && lines > FILE_LIMIT,
  );
  const arrived = arrivals.reduce((sum, [, lines]) => sum + lines, 0);
  const moved = [];
  if (arrivals.length && arrived <= shrank * MOVED_ALLOWANCE) {
    for (const [rel, lines] of arrivals) {
      files[rel] = lines;
      moved.push(rel);
    }
  }
  const functions = {};
  const orphans = new Map();
  for (const [key, limit] of Object.entries(fnBase)) {
    if (key in now.functions) functions[key] = Math.min(limit, now.functions[key].lines);
    else orphans.set(key.split(' :: ')[1], (orphans.get(key.split(' :: ')[1]) || []).concat({ key, limit }));
  }
  const followed = [];
  for (const [key, f] of Object.entries(now.functions)) {
    if (key in fnBase) continue;
    const candidates = orphans.get(f.name) || [];
    const i = candidates.findIndex(c => f.lines <= c.limit);
    if (i < 0) continue;
    const [c] = candidates.splice(i, 1);
    functions[key] = f.lines;
    followed.push(`${c.key} -> ${f.file}`);
  }
  const sortObj = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  return { files: sortObj(files), functions: sortObj(functions), followed, moved };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const now = measure();
  const base = readBaselines();
  if (process.argv.includes('--update')) {
    const u = updated(now, base.files, base.functions);
    writeBaselines(u.files, u.functions);
    u.followed.forEach(m => console.log('followed: ' + m));
    u.moved.forEach(m => console.log('listed, holds moved code: ' + m));
  }
  const after = readBaselines();
  const left = problems(now, after.files, after.functions);
  const overFiles = Object.values(now.files).filter(n => n > FILE_LIMIT).length;
  console.log(
    `${Object.keys(now.files).length} files: ${overFiles} over ${FILE_LIMIT} lines. ` +
      `${Object.keys(now.functions).length} functions over ${FUNCTION_LIMIT} lines.`,
  );
  if (left.length) {
    console.log(left.join('\n'));
    process.exit(1);
  }
}
