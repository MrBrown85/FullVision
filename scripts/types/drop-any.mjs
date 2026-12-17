#!/usr/bin/env node
// scripts/types/drop-any.mjs: takes out every `any` the checker does not need.
//
//   node scripts/types/drop-any.mjs [FILE]…      every app file, or only the ones named
//
// An `as any`, or an `: any` on a variable, a parameter or a return, is often left over from before the thing it
// covers had a type. This takes them all out, runs the type check, and puts back the ones it complains about, then
// tries each of those again alone, so what stays is needed. Run it again after a shared type gets better: more come
// out each time.
//
// An `any` stays when the thing is any without it too (JSON.parse, a callback over an any[]): taking the word out
// would hide it from the count in scripts/debt-counts.mjs, not fix it. That question needs the checker's API, which
// TypeScript 7 does not have yet, so it is asked of TypeScript 5.9, kept in the temporary folder as to-ts.mjs does.
// The check itself is the project's own.
//
// Only types go, so the app is the same program: prove it with scripts/types/prove-ts.mjs afterwards.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { appJsFiles } from '../debt-counts.mjs';

const ts5 = path.join(os.tmpdir(), 'fv-typescript-5.9.3');
if (!fs.existsSync(path.join(ts5, 'node_modules/typescript/package.json')))
  execFileSync(
    'npm',
    ['install', '--prefix', ts5, '--no-save', '--ignore-scripts', '--no-audit', '--no-fund', 'typescript@5.9.3'],
    { stdio: 'inherit' },
  );
const ts = createRequire(import.meta.url)(path.join(ts5, 'node_modules/typescript'));
const isAny = node => node?.kind === ts.SyntaxKind.AnyKeyword;

/** One `any` that could go: the text from `start` to `end`, and whether it is out now. */
const sites = [];
const text = new Map();
const named = process.argv.slice(2);
for (const file of (named.length ? named : appJsFiles(process.cwd())).filter(f => f.endsWith('.ts'))) {
  const src = fs.readFileSync(file, 'utf8');
  text.set(file, src);
  const add = (kind, start, end, at) => sites.push({ file, kind, start, end, at, out: true, kept: false });
  const source = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  (function visit(node) {
    if (ts.isAsExpression(node) && isAny(node.type))
      add('cast', node.expression.end, node.end, node.expression.getStart(source));
    else if ((ts.isVariableDeclaration(node) || ts.isParameter(node)) && isAny(node.type))
      // A rest parameter or an optional one (`x?: any`) keeps its `?`, which is why this starts at the colon.
      add('name', src.lastIndexOf(':', node.type.getStart(source)), node.type.end, node.name.getStart(source));
    else if (ts.isFunctionLike(node) && node.body && isAny(node.type))
      add('return', src.lastIndexOf(':', node.type.getStart(source)), node.type.end, node.getStart(source));
    ts.forEachChild(node, visit);
  })(source);
}
const byFile = Map.groupBy(sites, s => s.file);
console.log(`${sites.length} to try in ${byFile.size} files`);

// What is out is spaces, so every line and column stays where it was.
const written = new Map(text);
function write(file, spaces = true) {
  let src = text.get(file);
  for (const s of [...byFile.get(file)].sort((a, b) => b.start - a.start))
    if (s.out) src = src.slice(0, s.start) + (spaces ? ' '.repeat(s.end - s.start) : '') + src.slice(s.end);
  if (written.get(file) === src) return;
  fs.writeFileSync(file, src);
  written.set(file, src);
}

const lineStarts = new Map();
/** The errors, each with `at`, its offset into the file. */
function check() {
  let out = '';
  try {
    execFileSync('node_modules/.bin/tsc', ['-p', 'tsconfig.json', '--pretty', 'false'], { maxBuffer: 1 << 28 });
  } catch (e) {
    out = String(e.stdout);
  }
  return [...out.matchAll(/^([^\s(][^(\n]*)\((\d+),(\d+)\): error (TS\d+): (.*)$/gm)].map(m => {
    if (!lineStarts.has(m[1]))
      lineStarts.set(m[1], ts.computeLineStarts(text.get(m[1]) || fs.readFileSync(m[1], 'utf8')));
    return { file: m[1], at: lineStarts.get(m[1])[m[2] - 1] + (m[3] - 1), line: +m[2], code: m[4], msg: m[5] };
  });
}
if (check().length) throw new Error('The type check must be clean before this runs.');
const outNow = () => sites.filter(s => s.out).length;

// 1. All out; put back the nearest one to each error until the check is clean.
for (let round = 1; ; round++) {
  byFile.forEach((_, f) => write(f));
  const errors = check();
  console.log(`round ${round}: ${errors.length} errors, ${outNow()} of ${sites.length} out`);
  if (!errors.length) break;
  let back = 0;
  for (const e of errors) {
    const out = (byFile.get(e.file) || []).filter(s => s.out);
    if (!out.length) continue;
    const away = s => (e.at >= s.start && e.at <= s.end ? 0 : Math.min(Math.abs(s.at - e.at), Math.abs(s.end - e.at)));
    out.reduce((a, b) => (away(b) < away(a) ? b : a)).out = false;
    back++;
  }
  if (!back) {
    // The cause is in another file: first every return still out goes back, then every name, then every cast.
    for (const e of errors.slice(0, 10)) console.log(`  ${e.file}(${e.line}) ${e.code} ${e.msg.slice(0, 140)}`);
    const kind = ['return', 'name', 'cast'].find(k => sites.some(s => s.out && s.kind === k));
    sites.forEach(s => s.kind === kind && (s.out = false));
  }
}

/** The kinds of value that are any: the type of what a site covers, now that its word is out. */
function hidden() {
  const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} };
  const config = ts.getParsedCommandLineOfConfigFile('tsconfig.json', {}, host);
  const program = ts.createProgram(config.fileNames, config.options);
  const checker = program.getTypeChecker();
  const found = [];
  for (const [file, list] of byFile) {
    const tree = program.getSourceFile(path.resolve(file));
    const at = new Map();
    for (const s of list) if (s.out) at.set(s.kind + s.at, s);
    (function visit(node) {
      const start = node.getStart(tree);
      const name = (ts.isVariableDeclaration(node) || ts.isParameter(node)) && at.get('name' + start);
      const ret = ts.isFunctionLike(node) && at.get('return' + start);
      // Out of `x as any`, the cast's own span ends where x does.
      const cast = at.get('cast' + start);
      if (name && checker.getTypeAtLocation(node.name).flags & ts.TypeFlags.Any) found.push(name);
      if (ret) {
        const sig = checker.getSignatureFromDeclaration(node);
        if (sig && checker.getReturnTypeOfSignature(sig).flags & ts.TypeFlags.Any) found.push(ret);
      }
      if (cast && node.end === cast.start && checker.getTypeAtLocation(node).flags & ts.TypeFlags.Any) found.push(cast);
      ts.forEachChild(node, visit);
    })(tree);
  }
  return found;
}

// 2. Put back any whose value is any without it, and leave those alone from here on.
function settle() {
  for (;;) {
    const found = hidden();
    if (!found.length) break;
    found.forEach(s => ((s.out = false), (s.kept = true)));
    byFile.forEach((_, f) => write(f));
    // One that went back can make a neighbour's error come back.
    for (let errors = check(); errors.length; errors = check()) {
      for (const e of errors) {
        const out = (byFile.get(e.file) || []).filter(s => s.out);
        if (out.length) out.reduce((a, b) => (Math.abs(b.at - e.at) < Math.abs(a.at - e.at) ? b : a)).out = false;
        else throw new Error(`${e.file}(${e.line}) ${e.code} ${e.msg}`);
      }
      byFile.forEach((_, f) => write(f));
    }
  }
}
settle();
console.log(`${sites.filter(s => s.kept).length} are any without the word; ${outNow()} out`);

// 3. The rest that went back may have been blamed for a neighbour: try one in each file at a time.
const again = [...byFile.values()].map(l => l.filter(s => !s.out && !s.kept));
for (let i = 0; again.some(l => i < l.length); i++) {
  let trying = again.filter(l => i < l.length).map(l => l[i]);
  trying.forEach(s => ((s.out = true), write(s.file)));
  for (let errors = check(); errors.length; errors = check()) {
    const bad = new Set(errors.map(e => e.file));
    const blamed = trying.filter(s => bad.has(s.file));
    const back = blamed.length ? blamed : trying;
    back.forEach(s => ((s.out = false), write(s.file)));
    trying = trying.filter(s => !back.includes(s));
  }
}
settle();

const changed = [...byFile.keys()].filter(f => byFile.get(f).some(s => s.out));
changed.forEach(f => write(f, false));
if (changed.length) execFileSync('node_modules/.bin/prettier', ['--write', '--log-level', 'warn', ...changed]);
if (check().length) throw new Error('The check is not clean at the end.');
const count = (k, l) => `${l.filter(s => s.kind === k).length} ${k}`;
for (const [what, list] of [
  ['Out', sites.filter(s => s.out)],
  ['Needed', sites.filter(s => !s.out && !s.kept)],
  ['Any without the word', sites.filter(s => s.kept)],
])
  console.log(`${what}: ${list.length} (${['cast', 'name', 'return'].map(k => count(k, list)).join(', ')})`);
