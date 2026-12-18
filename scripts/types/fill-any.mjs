#!/usr/bin/env node
// scripts/types/fill-any.mjs: gives an `any` the type the code already shows it has.
//
//   node scripts/types/fill-any.mjs [FILE]…      every app file, or only the ones named
//
// For a parameter that says any, the evidence is what its callers pass; for a variable, what is assigned to it.
// Where that is one type, or a short union, with a name the file can use, it goes in, and the type check says
// whether the code that uses it agrees. What does not pass goes back to any. Run it again after a shared type gets
// better, with drop-any.mjs in between: each finds more once the other has run.
//
// What it will not write: an unnamed object type (`{ a: string; b: … }`), which wants a name a person picks, and
// null alone, which says nothing about the value that is there the rest of the time.
//
// Only types and `import type` lines change; prove it with scripts/types/prove-ts.mjs.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ts = createRequire(import.meta.url)(path.join(os.tmpdir(), 'fv-typescript-5.9.3/node_modules/typescript'));
const isAny = n => n?.kind === ts.SyntaxKind.AnyKeyword;
const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} };
const config = ts.getParsedCommandLineOfConfigFile('tsconfig.json', {}, host);
const program = ts.createProgram(config.fileNames, config.options);
const checker = program.getTypeChecker();
const rel = f => path.relative(process.cwd(), f.fileName);
const sources = program.getSourceFiles().filter(f => !f.isDeclarationFile && !rel(f).startsWith('..'));

// What says any, and the expressions that reach it.
const evidence = new Map();
const walk = visit =>
  sources.forEach(f =>
    (function go(n) {
      visit(n, f);
      ts.forEachChild(n, go);
    })(f),
  );
walk(n => {
  if (ts.isParameter(n) && isAny(n.type) && !n.dotDotDotToken) evidence.set(n, n.initializer ? [n.initializer] : []);
  else if (ts.isVariableDeclaration(n) && isAny(n.type)) evidence.set(n, n.initializer ? [n.initializer] : []);
});
walk(n => {
  if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && n.arguments) {
    const params = checker.getResolvedSignature(n)?.declaration?.parameters;
    params?.forEach((p, i) => n.arguments[i] && evidence.get(p)?.push(n.arguments[i]));
  } else if (
    ts.isBinaryExpression(n) &&
    n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    ts.isIdentifier(n.left)
  ) {
    evidence.get(checker.getSymbolAtLocation(n.left)?.valueDeclaration)?.push(n.right);
  }
});

const F = ts.TypeFlags;
const PRINT = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;
/** The type the evidence agrees on, as text and the names it needs, or null. */
function shown(node, exprs) {
  const parts = new Map();
  for (const e of exprs) {
    const t = checker.getBaseTypeOfLiteralType(checker.getTypeAtLocation(e));
    if (t.flags & (F.Any | F.Unknown | F.Never)) continue;
    for (const u of t.aliasSymbol || !t.isUnion() ? [t] : t.types.map(x => checker.getBaseTypeOfLiteralType(x)))
      parts.set(checker.typeToString(u, node, PRINT), u);
  }
  if (parts.has('true') || parts.has('false')) {
    parts.delete('true');
    parts.delete('false');
    parts.set('boolean', null);
  }
  const real = [...parts.keys()].filter(p => p !== 'null' && p !== 'undefined');
  if (!real.length || parts.size > 4) return null;
  if (real.some(p => p.length > 90 || /[{]|=>|\bany\b|\bunknown\b|\bnever\b|import\(|typeof /.test(p))) return null;
  const names = new Map();
  for (const t of parts.values())
    for (const s of [
      t?.aliasSymbol,
      t?.symbol,
      ...(t ? checker.getTypeArguments?.(t)?.map(a => a.aliasSymbol || a.symbol) || [] : []),
    ]) {
      const d = s?.declarations?.[0];
      const f = d?.getSourceFile();
      if (d && !f.isDeclarationFile && f !== node.getSourceFile() && ts.isExternalModule(f)) names.set(s.name, f);
    }
  return { type: [...real, ...[...parts.keys()].filter(p => !real.includes(p))].join(' | '), names };
}

const only = new Set(process.argv.slice(2));
const sites = [];
const text = new Map(sources.map(f => [rel(f), f.text]));
for (const [node, exprs] of evidence) {
  if (only.size && !only.has(rel(node.getSourceFile()))) continue;
  const t = shown(node, exprs);
  if (!t) continue;
  const f = node.getSourceFile();
  sites.push({ file: rel(f), start: node.type.getStart(f), end: node.type.end, ...t, out: true, why: '' });
}
const byFile = Map.groupBy(sites, s => s.file);
console.log(`${evidence.size} say any; ${sites.length} show a type`);

/** The file with its types in, and a way back from an offset there to one in the file as it was. */
const lastImport = new Map();
for (const f of sources) {
  const last = f.statements.filter(ts.isImportDeclaration).at(-1);
  lastImport.set(rel(f), last ? last.end : 0);
}
const steps = new Map();
function write(file) {
  const src = text.get(file);
  const edits = byFile
    .get(file)
    .filter(s => s.out)
    .map(s => ({ start: s.start, end: s.end, put: s.type }));
  const need = new Map();
  for (const s of byFile.get(file)) if (s.out) s.names.forEach((f, n) => need.set(n, f));
  const had = new RegExp(`import (type )?\\{[^}]*\\}`, 'g');
  const have = new Set([...src.matchAll(had)].flatMap(m => m[0].match(/[\w$]+/g)));
  const lines = [...need]
    .filter(([n]) => !have.has(n))
    .map(([n, f]) => {
      const from = path.relative(path.dirname(file), rel(f));
      return `\nimport type { ${n} } from '${from.startsWith('.') ? from : './' + from}';`;
    });
  if (lines.length) edits.push({ start: lastImport.get(file), end: lastImport.get(file), put: lines.join('') });
  edits.sort((a, b) => a.start - b.start);
  let out = '';
  let at = 0;
  const marks = [];
  for (const e of edits) {
    out += src.slice(at, e.start) + e.put;
    at = e.end;
    marks.push([out.length, e.end]);
  }
  out += src.slice(at);
  steps.set(file, marks);
  if (fs.readFileSync(file, 'utf8') !== out) fs.writeFileSync(file, out);
  return out;
}
function check() {
  let out = '';
  try {
    execFileSync('node_modules/.bin/tsc', ['-p', 'tsconfig.json', '--pretty', 'false'], { maxBuffer: 1 << 28 });
  } catch (e) {
    out = String(e.stdout);
  }
  const starts = new Map();
  return [...out.matchAll(/^([^\s(][^(\n]*)\((\d+),(\d+)\): error (TS\d+): (.*)$/gm)].map(m => {
    if (!starts.has(m[1])) starts.set(m[1], ts.computeLineStarts(fs.readFileSync(m[1], 'utf8')));
    const now = starts.get(m[1])[m[2] - 1] + (m[3] - 1);
    const mark = (steps.get(m[1]) || []).findLast(([o]) => o <= now);
    return { file: m[1], at: mark ? mark[1] + (now - mark[0]) : now, msg: `${m[4]} ${m[5]}`, line: +m[2] };
  });
}
// The nearest one above an error is the one it reads; else the nearest below.
function blame(e) {
  const out = (byFile.get(e.file) || []).filter(s => s.out);
  return out.findLast(s => s.start <= e.at + 1) || out[0];
}
byFile.forEach(l => l.sort((a, b) => a.start - b.start));
for (let round = 1; ; round++) {
  byFile.forEach((_, f) => write(f));
  const errors = check();
  console.log(`round ${round}: ${errors.length} errors, ${sites.filter(s => s.out).length} in`);
  if (!errors.length) break;
  const back = errors.map(e => [blame(e), e]).filter(([s]) => s);
  back.forEach(([s, e]) => ((s.out = false), (s.why ||= e.msg)));
  if (!back.length) {
    errors.slice(0, 10).forEach(e => console.log(`  ${e.file}(${e.line}) ${e.msg.slice(0, 150)}`));
    sites.forEach(s => (s.out = false));
  }
}
const again = [...byFile.values()].map(l => l.filter(s => !s.out));
for (let i = 0; again.some(l => i < l.length); i++) {
  let trying = again.filter(l => i < l.length).map(l => l[i]);
  trying.forEach(s => ((s.out = true), (s.why = ''), write(s.file)));
  for (let errors = check(); errors.length; errors = check()) {
    const bad = new Map(errors.map(e => [e.file, e.msg]));
    const blamed = trying.filter(s => bad.has(s.file));
    const back = blamed.length ? blamed : trying;
    back.forEach(s => ((s.out = false), (s.why = bad.get(s.file) || errors[0].msg), write(s.file)));
    trying = trying.filter(s => !back.includes(s));
  }
}
const files = [...byFile.keys()].filter(f => byFile.get(f).some(s => s.out));
if (files.length) execFileSync('node_modules/.bin/prettier', ['--write', '--log-level', 'warn', ...files]);
if (check().length) throw new Error('The check is not clean at the end.');
console.log(
  `${sites.filter(s => s.out).length} filled in ${files.length} files; ${sites.filter(s => !s.out).length} did not pass`,
);
// Where the callers and the code that uses the value disagree: one of the two is wrong, sometimes a bug.
const list = process.env.FILL_ANY_LIST;
if (list)
  fs.writeFileSync(
    list,
    sites
      .filter(s => !s.out)
      .map(s => `${s.file}:${text.get(s.file).slice(0, s.start).split('\n').length} ${s.type} | ${s.why}`)
      .join('\n'),
  );
