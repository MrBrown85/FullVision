// Deletes the old computer app: teacher/, and in the rest of the repository what only it uses. Ticket 12 of
// .claude/work/retire-old-site/. Run once, on a branch cut from main with everything committed:
//
//   node scripts/delete-old-app.mjs
//
// It stops at the first thing that is not as it expects. The steps:
//   1. Files that go whole: teacher/, the shared files only it loads, their globals and size limits, its tests.
//   2. The marked parts of the shared files (`old-app-only: start` to `old-app-only: end`), and the imports left over.
//   3. types/: declarations of what is gone, then the shapes nothing names any more.
//   4. Settings, lists and docs, each an exact edit (EDITS below).
//   5. What it leaves is formatted, and this script and the ones that led here are deleted with it.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseAst } from 'vite';
import { cut as cutTests, cutUnused, withoutOldApp } from './cut-old-tests.mjs';
import { ALSO_GOES, EDITS, KEEPS, SPARED, TESTS } from './delete-old-app-lists.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
process.chdir(ROOT);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const read = file => fs.readFileSync(file, 'utf8');
const write = (file, text) => fs.writeFileSync(file, text);
const files = () => git('ls-files').split('\n').filter(file => fs.existsSync(file)); // prettier-ignore
const CODE = /\.(ts|tsx|js|mjs|cjs)$/;

if (git('status', '--porcelain', '--untracked-files=no')) throw new Error('Commit your work first.');
if (!fs.existsSync('teacher/app.html')) throw new Error('teacher/ is gone already.');
const before = sizeOf();

/* ── 1. Files that go whole ─────────────────────────────────────── */

// What the unit tests load first is read from the old app's own list; what is left of that list is written out.
const { desktopTestFiles } = await import('../tests/helpers/entry-files.js');
const testFiles = desktopTestFiles().filter(file => !file.startsWith('teacher/') && !ALSO_GOES.includes(file));

/** Names only the old app put on the page. */
const oldNames = (() => {
  const named = under =>
    files()
      .filter(file => file.startsWith('types/') && file.startsWith('types/globals/teacher/') === under)
      .flatMap(file => [...read(file).matchAll(/^\s*(?:declare )?(?:var|let|const|function|class) (\w+)/gm)])
      .map(([, name]) => name);
  const left = new Set(named(false));
  return new Set(named(true).filter(name => !left.has(name)));
})();

const gone = [];
const remove = file => {
  if (!fs.existsSync(file)) throw new Error(`${file} was expected and is not there.`);
  fs.rmSync(file, { recursive: true });
  gone.push(file);
};
remove('teacher');
for (const file of [...ALSO_GOES, ...TESTS.whole]) {
  remove(file);
  for (const beside of [`tests/size-baseline/${file}.json`, `types/globals/${file.replace(/\.(ts|js)$/, '.d.ts')}`])
    if (file.startsWith('shared/') && fs.existsSync(beside)) fs.rmSync(beside);
}
for (const folder of ['tests/size-baseline/teacher', 'types/globals/teacher']) remove(folder);

/* ── 2. The marked parts ────────────────────────────────────────── */

const MARKED = /^ *\/\/ old-app-only: start\n[\s\S]*?^ *\/\/ old-app-only: end\n/gm;
const unmarked = [];
for (const file of files()) {
  if (!CODE.test(file) || !file.startsWith('shared/')) continue;
  const text = read(file);
  if (!text.includes('old-app-only: start')) continue;
  const left = text.replace(MARKED, '');
  if (left.includes('old-app-only')) throw new Error(`${file}: a mark has no end.`);
  write(file, left);
  unmarked.push(file);
}
if (!unmarked.length) throw new Error('No marked parts were found.');
unmarked.forEach(dropUnusedImports);

/** An import whose names are all unused still runs its file, so it stays as a bare import: the files run in an order. */
function dropUnusedImports(file) {
  let text = read(file);
  const { body } = parse(file, text);
  for (const node of body.filter(({ type }) => type === 'ImportDeclaration').reverse()) {
    if (!node.specifiers.length) continue;
    const rest = text.slice(0, node.start) + text.slice(node.end);
    const names = new Set(plain(rest).match(/[A-Za-z_$][\w$]*/g));
    const kept = node.specifiers.filter(({ local }) => names.has(local.name));
    if (kept.length === node.specifiers.length) continue;
    const from = node.source.raw;
    const isType = node.importKind === 'type';
    const said = kept.map(one => text.slice(one.start, one.end)).join(', ');
    const now = kept.length ? `import ${isType ? 'type ' : ''}{ ${said} } from ${from};` : isType ? '' : `import ${from};`; // prettier-ignore
    if (kept.some(({ type }) => type !== 'ImportSpecifier')) throw new Error(`${file}: an import this can't shorten.`);
    text = text.slice(0, node.start) + now + text.slice(node.end);
  }
  write(file, text);
}

/* ── 4 before 3: a type is unused only once every list that names it is right ─ */

for (const [file, ...changes] of EDITS) {
  let text = read(file);
  for (const [from, to] of changes) {
    const times = typeof from === 'string' ? text.split(from).length - 1 : (text.match(from) ?? []).length;
    if (!times || (times > 1 && typeof from === 'string')) throw new Error(`${file}: found ${times} times: ${from}`);
    text = text.replace(from, () => to);
  }
  write(file, text);
}

{
  const file = 'tests/helpers/entry-files.js';
  const text = read(file);
  const from = text.indexOf("/** The desktop's entry, teacher/entry.js");
  const to = text.indexOf('/** Every file `page` runs, as repo paths');
  if (from < 0 || to < from) throw new Error(`${file} is not as it was.`);
  const list = testFiles.map(one => `  '${one}',\n`).join('');
  const about = `/** What tests/setup.js loads: the files the pages share, in the order the old computer app ran them (it was deleted in
    Dec 2026; the order still matters). shared/supabase.ts and shared/offline-queue.ts are left out on purpose: a test
    that wants the outbox loads it itself. */\n`;
  write(file, `${text.slice(0, from)}${about}export const SHARED_TEST_FILES = [\n${list}];\n\n${text.slice(to)}`);
}

/** Tests that stay lose what set the old app up for them, and the ones beside them that were about it. */
for (const [file, names] of Object.entries(TESTS.parts)) {
  const text = withoutOldApp(read(file), oldNames);
  write(file, names.length ? cutTests(text, names) : cutUnused(text));
}

/** What only the tests that went used: their helpers, the pages and answers recorded for them, and the proofs beside them. A
    fixture may be named without its ending, or by a name put together from a list. */
function dropUnnamed() {
  const own = /^(?:tests\/(?:helpers|fixtures)\/.*|e2e\/(?!.*\.spec\.js$)[^/]+\.js|e2e\/helpers\/.*)$/;
  const left = [];
  for (const file of files().filter(file => /^proofs\//.test(file)))
    if (!fs.existsSync(file.slice('proofs/'.length, -'.json'.length))) remove(file);
  for (;;) {
    const code = files().filter(file => /\.(ts|tsx|js|mjs|cjs|json|yml|sh|md)$/.test(file) && !/^(vendor|docs|proofs|migrations|curriculum|tests\/size-baseline|scripts\/delete-old-app)/.test(file)); // prettier-ignore
    const texts = code.map(file => [file, read(file)]);
    const unnamed = files()
      .filter(file => own.test(file) && !SPARED.has(file))
      .filter(file => {
        const stem = path.basename(file).replace(/\.[^.]+$/, '');
        return !texts.some(([other, text]) => other !== file && text.includes(stem));
      });
    if (!unnamed.length) return left;
    unnamed.forEach(remove);
    left.push(...unnamed);
  }
}
const unnamed = dropUnnamed();

/* What names a browser test: Safari's lists, one file a test, and how long each test takes. */
{
  const specs = files().filter(file => /^e2e\/[^/]+\.spec\.js$/.test(file)).map(file => path.basename(file)); // prettier-ignore
  for (const file of files().filter(one => /^e2e\/webkit\/.*\.txt$/.test(one))) {
    const lines = read(file).split('\n');
    const left = lines.filter(line => !line.trim() || line.startsWith('#') || specs.some(spec => new RegExp(`^(${line.trim()})\\.spec\\.js$`).test(spec))); // prettier-ignore
    if (left.length === lines.length) continue;
    if (left.some(line => line.trim() && !line.startsWith('#'))) write(file, left.join('\n'));
    else remove(file);
  }
  for (const file of ['scripts/e2e-shard-times.json', 'scripts/e2e-shard-times-webkit.json']) {
    const times = Object.entries(JSON.parse(read(file))).filter(([at]) => fs.existsSync(at.replace(/:\d+$/, '')));
    write(file, JSON.stringify(Object.fromEntries(times), null, 2) + '\n');
  }
}

/* ── 3. types/ ──────────────────────────────────────────────────── */

function parse(file, text) {
  const lang = file.endsWith('.d.ts') ? 'dts' : /x$/.test(file) ? 'tsx' : /ts$/.test(file) ? 'ts' : 'js';
  return parseAst(text, { lang });
}
function plain(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
}
const wordsOf = text => plain(text).match(/[A-Za-z_$][\w$]*/g) ?? [];

/** The start of `at`'s own comment, so what goes takes its comment with it. */
function withComment(text, at) {
  const above = text.slice(0, at);
  const own = /(?:^|\n)((?:[ \t]*(?:\/\/[^\n]*|\/\*(?:(?!\*\/)[\s\S])*\*\/)[ \t]*\n)+[ \t]*)$/.exec(above);
  // A file's first comment is the file's, unless it touches what goes and the file has another.
  return own && above.length > own[1].length ? at - own[1].length : at;
}
const cut = (text, spans) =>
  spans.sort((a, b) => b[0] - a[0]).reduce((out, [from, to]) => out.slice(0, from) + out.slice(to).replace(/^[ \t]*\n/, ''), text); // prettier-ignore

/** The declarations of a types/ file: a shape's name, or null for one that puts a name on the page. */
function shapesOf(file, text) {
  return parse(file, text).body.flatMap(node => {
    const inner = node.type === 'ExportNamedDeclaration' && node.declaration ? node.declaration : node;
    if (!/^TS(Interface|TypeAlias)Declaration$/.test(inner.type)) return [];
    return [{ name: inner.id.name, start: node.start, end: node.end }];
  });
}

/** Shapes TypeScript's own library has: ours add to them, and nothing need say their names. */
const LIBRARY = new Set(
  ['lib.dom.d.ts', 'lib.es5.d.ts'].flatMap(name => {
    const [found] = fs.globSync(`node_modules/@typescript/*/lib/${name}`);
    if (!found) throw new Error(`TypeScript's ${name} was not found.`);
    return [...read(found).matchAll(/^(?:declare )?(?:interface|type) ([\w$]+)/gm)].map(([, one]) => one);
  }),
);

function dropUnusedShapes() {
  let dropped = 0;
  // What the rest says never changes here. A .js file names its types in comments, so all its words count.
  const rest = new Map();
  for (const file of files()) {
    if (!CODE.test(file) || /^(vendor|docs|proofs|migrations|_dev|curriculum|types)\b/.test(file)) continue;
    const text = read(file);
    for (const word of file.endsWith('.ts') || file.endsWith('.tsx')
      ? wordsOf(text)
      : (text.match(/[A-Za-z_$][\w$]*/g) ?? []))
      rest.set(word, (rest.get(word) ?? 0) + 1);
  }
  const ours = new Map(files().filter(file => file.startsWith('types/')).map(file => [file, read(file)])); // prettier-ignore
  for (;;) {
    const counts = new Map(rest);
    const shapes = new Map();
    for (const [file, text] of ours) {
      for (const word of wordsOf(text)) counts.set(word, (counts.get(word) ?? 0) + 1);
      if (file.startsWith('types/vendor/') || KEEPS.has(file)) continue;
      for (const shape of shapesOf(file, text)) {
        const own = wordsOf(text.slice(shape.start, shape.end)).filter(word => word === shape.name).length;
        const all = shapes.get(shape.name) ?? shapes.set(shape.name, { own: 0, at: [] }).get(shape.name);
        all.own += own;
        all.at.push([file, shape]);
      }
    }
    const unused = [...shapes].filter(([name, { own }]) => !LIBRARY.has(name) && counts.get(name) === own);
    if (!unused.length) break;
    const byFile = Map.groupBy(unused.flatMap(([, { at }]) => at), ([file]) => file); // prettier-ignore
    for (const [file, list] of byFile) {
      const text = ours.get(file);
      ours.set(file, cut(text, list.map(([, { start, end }]) => [withComment(text, start), end]))); // prettier-ignore
    }
    dropped += unused.length;
  }
  for (const [file, text] of ours) if (text !== read(file)) write(file, text);
  return dropped;
}

/** Takes out each declaration in types/ that the type check says names something gone, one round after another. */
function dropBroken() {
  let dropped = 0;
  for (let round = 0; ; round++) {
    const { stdout } = spawnSync('npx', ['tsc', '-p', 'tsconfig.json'], { encoding: 'utf8', maxBuffer: 1 << 28 });
    const wrong = [...stdout.matchAll(/^(types\/[^(]+)\((\d+),(\d+)\): error/gm)];
    if (!wrong.length) return { dropped, left: stdout };
    if (round > 20) throw new Error(`types/ would not settle:\n${stdout}`);
    for (const [file, list] of Map.groupBy(wrong, ([, name]) => name)) {
      const text = read(file);
      const lines = text.split('\n');
      const spans = new Map();
      for (const [, , line, column] of list) {
        const at = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0) + Number(column) - 1;
        const [start, end] = smallest(parse(file, text).body, at) ?? [];
        if (start === undefined) throw new Error(`${file}(${line}): nothing to take out here.`);
        spans.set(start, [withComment(text, start), end]);
      }
      // One inside another goes with it.
      const all = [...spans.values()].filter(a => ![...spans.values()].some(b => b !== a && b[0] <= a[0] && a[1] <= b[1])); // prettier-ignore
      write(file, cut(text, all));
      dropped += all.length;
    }
  }
}
/** The interface member, or else the whole declaration, that holds `at`. */
function smallest(body, at) {
  const node = body.find(one => one.start <= at && at < one.end);
  if (!node) return undefined;
  const inner = node.declaration ?? node;
  const members = inner.type === 'TSInterfaceDeclaration' ? inner.body.body : [];
  const member = members.find(one => one.start <= at && at < one.end);
  return member ? [member.start, member.end] : [node.start, node.end];
}

/** A types/ file with nothing left in it goes, and so does each line that names it. */
function dropEmptyFiles() {
  const empty = files().filter(file => file.startsWith('types/') && !plain(read(file)).replace(/export\s*\{\s*\};?/g, '').trim()); // prettier-ignore
  for (const file of empty) {
    fs.rmSync(file);
    const named = new RegExp(`^/// <reference path="[^"]*${path.basename(file).replaceAll('.', '\\.')}" />\\n`, 'gm');
    for (const other of files())
      if (CODE.test(other) && read(other).match(named)) write(other, read(other).replace(named, ''));
  }
  return empty.length;
}

let shapes = dropUnusedShapes();
let { dropped: broken, left } = dropBroken();
shapes += dropUnusedShapes();
const emptied = dropEmptyFiles();
({ left } = dropBroken());
if (left.trim()) throw new Error(`The type check still fails:\n${left}`);

/* ── 5. Tidy ────────────────────────────────────────────────────── */

// Only the pixel match used these two.
execFileSync('npm', ['uninstall', 'pixelmatch', 'pngjs', '--package-lock-only', '--ignore-scripts', '--offline', '--no-audit', '--no-fund'], { stdio: 'ignore' }); // prettier-ignore

// This script, what it reads and the one before it have done their work.
for (const file of files())
  if (/^scripts\/(?:delete-old-app[\w-]*|cut-old-tests|move-out-of-teacher)\.mjs$/.test(file)) fs.rmSync(file);

const changed = git('diff', '--name-only', '--diff-filter=M').split('\n');
execFileSync('npx', ['prettier', '--log-level', 'warn', '--write', ...changed.filter(file => /\.(ts|tsx|js|mjs|css|html|json|md)$/.test(file))], { stdio: 'inherit' }); // prettier-ignore

function sizeOf() {
  const counted = files().filter(file => CODE.test(file) || /\.(css|html)$/.test(file));
  return { files: counted.length, lines: counted.reduce((sum, file) => sum + read(file).split('\n').length, 0) };
}
for (const guard of ['scripts/size-limits.mjs', 'scripts/html-template-guard.mjs'])
  execFileSync('node', [guard, '--update'], { stdio: 'inherit' });

const after = sizeOf();
console.log(`Also gone, as nothing names them: ${unnamed.join(' ')}`);
console.log(`${before.files} files and ${before.lines} lines of code before; ${after.files} and ${after.lines} after.`);
console.log(`${unmarked.length} shared files lost their marked parts. types/ lost ${shapes} shapes, ${broken} other declarations and ${emptied} files.`); // prettier-ignore
