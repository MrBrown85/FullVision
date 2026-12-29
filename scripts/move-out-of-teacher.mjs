// Moves what live code still borrows from teacher/ into shared/, a step towards deleting teacher/ (the switch, step 7).
// It moves files and changes the paths that name them; no code in them changes. Re-runnable: it moves only what is still
// in teacher/, so a branch that has met a newer main runs it again, with everything committed.
//
//   node scripts/move-out-of-teacher.mjs
//
// All go in shared/ itself, which has no folders of its own, under the names they had. comment-bank.ts alone gets a new
// one: shared/comment-bank.js is the bank's sentences, and beside it TypeScript would take one file for the other.
//
// What it changes: every import (read by a parser, so `import type`, `import()` and a test's mock count too), then every
// other place that writes a path out as teacher/<name>: pages, lists, tests, comments and today's docs. Plans, decisions,
// status and release notes are history and keep the names they were written with. A list that was in order stays in order.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseAst } from 'vite';

const ROOT = path.resolve(import.meta.dirname, '..');
const NEW_NAME = { 'comment-bank.ts': 'comment-bank-engine.ts' };
const MOVES = new Map(
  [
    // Styles: the app's own, which sign-in, the phone, Privacy and the owner's page link; then the phone's others.
    ...['styles.css', 'obs-capture.css', 'work-wall.css', 'writing-work.css', 'team.css'],
    // Add Work and a student's writing, on the phone.
    ...['writing-marks.ts', 'add-work-stage.ts', 'add-work-split-model.ts'],
    // Print Reports' sheets, and the copies kept of what was printed.
    ...['reports.css', 'report-issues.ts', 'report-issue-pages.ts', 'report-blocks.ts', 'grade-report.ts'],
    ...['report-response.ts', 'report-sheets.ts', 'report-legend.ts', 'report-student-page.ts', 'report-one.ts'],
    // The comment engine.
    ...['report-qn-browse-cases.ts', 'comment-realiser.ts', 'comment-lint.ts', 'comment-bank.ts'],
    ...['comment-bank-habits.ts', 'comment-bank-families.ts', 'comment-personal.ts', 'comment-today.ts'],
    // Preview as Student.
    ...['preview-send.ts', 'preview-student.ts', 'preview-student.css', 'preview-today.ts', 'preview-quiz-turn.ts'],
  ].map(name => [`teacher/${name}`, `shared/${NEW_NAME[name] ?? name}`]),
);

/** Places that name some of them by a pattern, which no path search finds. */
const BY_HAND = [
  ['scripts/build-vite.sh', 'shared/{fonts,loading-screen,tokens}.css teacher/{qr-slips,styles}.css', 'shared/{fonts,loading-screen,styles,tokens}.css teacher/qr-slips.css'], // prettier-ignore
  ['scripts/feature-inventory-teacher.mjs', String.raw`^shared\/(work-wall|work-glance|student-view|student-voice|preview-page)`, String.raw`^shared\/(work-wall|work-glance|student-view|student-voice|preview-)`], // prettier-ignore
  ['scripts/feature-inventory-teacher.mjs', String.raw`page-reports)|^features\/(print-reports|report)`, String.raw`page-reports)|^shared\/(report-(one|sheets|issue|legend|blocks|student-page)|grade-report)|^features\/(print-reports|report)`], // prettier-ignore
  ['scripts/feature-inventory-teacher.mjs', String.raw`/^teacher\/(report-|comment-)|^features\/reporting`, String.raw`/^teacher\/report-|^shared\/(report-(response|qn-)|comment-(bank-(engine|habits|families)|lint|personal|realiser|today))|^features\/reporting`], // prettier-ignore
];

/** Left as they were written: history, what is built, and what is not text. This file names the old places. */
const LEFT = /^(docs\/(plans|decisions|status|release-notes)\/|docs\/(DECISIONS|STATUS|ROADMAP)\.md$|migrations\/|vendor\/|_dev\/|curriculum|scripts\/move-out-of-teacher\.mjs$)/; // prettier-ignore
const TEXT = /\.(ts|tsx|js|mjs|cjs|css|html|json|md|csv|toml|yml|yaml|sh|py|swift|txt)$/;
const CODE = /\.(ts|tsx|js|mjs|cjs)$/;

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const at = file => path.join(ROOT, file);
const move = (from, to) => {
  if (!fs.existsSync(at(from))) return;
  fs.mkdirSync(path.dirname(at(to)), { recursive: true });
  git('mv', from, to);
};

/** Where each import of `text` names its file: [start, end] inside the quotes. */
function importsIn(file, text) {
  const spans = [];
  const put = node => {
    if (typeof node?.value === 'string' && node.value.startsWith('.')) spans.push([node.start + 1, node.end - 1]);
  };
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (/^(Import|ExportNamed|ExportAll)Declaration$|^ImportExpression$/.test(node.type)) put(node.source);
    if (node.type === 'TSImportType') put(node.source ?? node.argument?.literal ?? node.argument);
    if (node.type === 'CallExpression' && /^(do)?[mM]ock$|^importActual$/.test(node.callee?.property?.name))
      put(node.arguments[0]);
    Object.values(node).forEach(walk);
  };
  const lang = /x$/.test(file) ? 'tsx' : /ts$/.test(file) ? 'ts' : 'js';
  try {
    walk(parseAst(text, { lang }));
  } catch {
    return []; // a classic script, which imports nothing
  }
  return spans.sort((a, b) => b[0] - a[0]);
}

/** `text`, which was at `was` and is now at `file`, with each import pointing where its file is now. */
function withImports(file, was, text) {
  for (const [start, end] of importsIn(file, text)) {
    const [spec, query = ''] = text.slice(start, end).split(/(?=\?)/);
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(was), spec));
    const now = MOVES.get(target) ?? target;
    if (file === was && now === target) continue;
    const said = path.posix.relative(path.posix.dirname(file), now);
    text = text.slice(0, start) + (said.startsWith('.') ? said : `./${said}`) + query + text.slice(end);
  }
  return text;
}

/* `teacher/ui.ts`, however it is reached (`/teacher/…`, `../teacher/…`), and inside a pattern (`teacher\/ui\.ts`). An old
   comment may still say .js. */
const NAMED = /(?<![\w-])teacher(\\?)\/([\w-]+)(\\?)\.(ts|js|css)\b/g;
const withPaths = text =>
  text.replace(NAMED, (whole, slash, name, dot, kind) => {
    const now = MOVES.get(`teacher/${name}.${kind === 'js' ? 'ts' : kind}`);
    return now ? now.replace('/', `${slash}/`).replace(/\.(?=\w+$)/, `${dot}.`) : whole;
  });

const sorted = list => list.length > 1 && list.every((one, i) => !i || list[i - 1] <= one);
const byFirst = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);

/** `now` with every list that was in order in `old` put back in order: a JSON file's lists and keys, and a CSV's rows by
    their file. A list in code is left, since most there are in the order they run. */
function inOrder(file, old, now) {
  if (file.endsWith('.csv')) {
    const rows = text => text.trimEnd().split('\n').slice(1).map(row => [row.split(',')[0], row]); // prettier-ignore
    if (!sorted(rows(old).map(([name]) => name))) return now;
    return [
      now.split('\n')[0],
      ...rows(now)
        .sort(byFirst)
        .map(([, row]) => row),
      '',
    ].join('\n');
  }
  if (!file.endsWith('.json')) return now;
  let moved = false;
  const put = (was, is) => {
    if (!was || typeof was !== 'object') return is;
    const isList = Array.isArray(was);
    const [before, after] = [was, is].map(each => (isList ? each.map(one => [one, one]) : Object.entries(each)));
    const kept = after.map(([name, one], i) => [name, put(before[i][1], one)]);
    const names = before.map(([name]) => name);
    if (names.every(name => typeof name === 'string') && sorted(names) && !sorted(kept.map(([name]) => name))) {
      moved = true;
      kept.sort(byFirst);
    }
    return isList ? kept.map(([, one]) => one) : Object.fromEntries(kept);
  };
  const out = put(JSON.parse(old), JSON.parse(now));
  return moved ? JSON.stringify(out, null, 2) + '\n' : now;
}

if (git('status', '--porcelain', '--untracked-files=no')) throw new Error('Commit your work first.');
const wasAt = new Map([...MOVES].map(([from, to]) => [to, from]).filter(([, from]) => fs.existsSync(at(from))));
for (const [from, to] of MOVES) {
  move(from, to);
  // Each keeps its own size limit, and what it still puts on window, under its new path.
  move(`tests/size-baseline/${from}.json`, `tests/size-baseline/${to}.json`);
  move(`types/globals/${from.replace(/\.ts$/, '.d.ts')}`, `types/globals/${to.replace(/\.ts$/, '.d.ts')}`);
}

const changed = [];
for (const file of git('ls-files').split('\n')) {
  if (!TEXT.test(file) || LEFT.test(file) || !fs.existsSync(at(file))) continue;
  const old = fs.readFileSync(at(file), 'utf8');
  let text = CODE.test(file) ? withImports(file, wasAt.get(file) ?? file, old) : old;
  text = withPaths(text);
  for (const [where, from, to] of BY_HAND) if (where === file) text = text.replace(from, () => to);
  if (text === old) continue;
  text = inOrder(file, old, text);
  fs.writeFileSync(at(file), text);
  changed.push(file);
}
const formatted = changed.filter(file => /\.(ts|tsx|js|mjs|cjs|css|html|json|md)$/.test(file));
if (formatted.length)
  execFileSync('npx', ['prettier', '--log-level', 'warn', '--write', ...formatted], { cwd: ROOT, stdio: 'inherit' });
console.log(`moved ${wasAt.size} files; changed the paths in ${changed.length}`);
