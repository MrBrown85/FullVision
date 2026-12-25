#!/usr/bin/env node
// Scans the React app (app/, features/, ui/, data-api/) for three faults found while Colin tested on 2026-12-24, and
// their relatives. It reads source as text and reports places to look at; it proves nothing by itself.
//
//   npm run scan:presses
//
// A. A React Aria list that is both selectable and has onAction. React Aria calls onAction only while nothing is
//    selected, so with anything ticked a press goes to onSelectionChange. Where that handler does nothing, the press is
//    lost (Print Reports' student list). Also any onSelectionChange that does nothing.
// B. A read of returned grades (ReportScores) with no check, in the same file, that the list of returned grades has
//    loaded (ReportScores.ready). When the class reloads after a save, or another tab reloads it, the read throws
//    "which of its grades are returned has not loaded" and the page says "This Page Didn't Open".
// C. A click on something that comes off when pressed again, with no isRepeatPress: a double click puts it on and takes it
//    off (the Grader's levels).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.argv[2] ?? join(import.meta.dirname, '..');
const FOLDERS = ['app', 'features', 'ui', 'data-api'];
const SKIP = /(\.test\.|\.stories\.|\/tests\/|\/mac\/|\.d\.ts$)/;

function filesIn(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesIn(path));
    else if (/\.(ts|tsx)$/.test(name) && !SKIP.test(path)) out.push(path);
  }
  return out;
}
const files = FOLDERS.flatMap(folder => filesIn(join(root, folder)));
const lineOf = (text, index) => text.slice(0, index).split('\n').length;
const found = { A: [], B: [], C: [] };
const say = (kind, file, line, words) => found[kind].push(`${relative(root, file)}:${line}  ${words}`);

/** The opening tag that starts at `from`, to its closing `>`, passing over braces and strings. */
function openingTag(text, from) {
  let depth = 0;
  let quote = '';
  for (let at = from; at < text.length; at += 1) {
    const char = text[at];
    if (quote) {
      if (char === quote && text[at - 1] !== '\\') quote = '';
    } else if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    else if (char === '>' && depth === 0 && text[at - 1] !== '=') return text.slice(from, at + 1);
  }
  return text.slice(from, from + 400);
}

// A. Selectable React Aria collections.
const COLLECTIONS = ['ListBox', 'GridList', 'Menu', 'TagGroup', 'Table', 'Tree', 'TableBody'];
for (const file of files.filter(name => name.endsWith('.tsx'))) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(new RegExp(`<(${COLLECTIONS.join('|')})\\b`, 'g'))) {
    const tag = openingTag(text, match.index);
    const line = lineOf(text, match.index);
    const mode = tag.match(/selectionMode=(?:"(\w+)"|\{([^}]+)\})/);
    const isSelectable = (mode && (mode[1] ?? mode[2]) !== 'none') || /\bselectedKeys=/.test(tag);
    const idle = /onSelectionChange=\{\s*\(\s*\)\s*=>\s*(\{\s*\}|undefined|null|void 0)\s*\}/.test(tag);
    if (idle) say('A', file, line, `<${match[1]}> onSelectionChange does nothing`);
    if (isSelectable && /\bonAction=/.test(tag) && match[1] !== 'Menu')
      say(
        'A',
        file,
        line,
        `<${match[1]}> is selectable and has onAction: a press with something selected skips onAction`,
      );
    if (
      isSelectable &&
      !/escapeKeyBehavior=/.test(tag) &&
      /\bonSelectionChange=/.test(tag) &&
      !idle &&
      match[1] !== 'Menu'
    )
      say(
        'A',
        file,
        line,
        `<${match[1]}> Escape clears the selection before it closes anything (no escapeKeyBehavior)`,
      );
  }
}

// B. Reads of returned grades with no gate in the file.
const READS = /\b(ReportScores\.(withReportScores|getScores|entries|scoped)|asOfReport|asHandout)\(\s*('[\w-]+')?/g;
const GATES = /ReportScores\.ready\(|readFactsState\(|canPrint\(|readHasGrades\(/;
/** Read where their page has already waited. */
const WAITED_FOR = {
  'data-api/rubricSheets.ts': 'app/usePrintRubrics.tsx opens the box once canPrint says so',
  'features/reporting/model/checks.ts': 'WriteComments draws them once readFactsState says here',
  'features/reporting/model/generate.ts': 'WriteComments draws them once readFactsState says here',
  'data-api/reportNoteRead.ts': 'the Grader reads all work, returned or not',
};
for (const file of files) {
  if (WAITED_FOR[relative(root, file)]) continue;
  const text = readFileSync(file, 'utf8');
  const reads = [...text.matchAll(READS)].filter(match => {
    const before = text.slice(Math.max(0, match.index - 40), match.index);
    return !/(function|const|export)\s+$/.test(before); // its own definition is not a read
  });
  if (!reads.length || GATES.test(text)) continue;
  for (const read of reads)
    say(
      'B',
      file,
      lineOf(text, read.index),
      `${read[0].replace(/\($/, '')}…) with no ReportScores.ready in this file: check every caller waits`,
    );
}

// C. A function that takes off what it is given when that is on, called by a click with no isRepeatPress (ui/).
const texts = new Map(files.map(file => [file, readFileSync(file, 'utf8')]));
const TOGGLES = [
  /([\w.]+)\s*===\s*([\w.]+)\s*\?\s*(?:null|0|'')\s*:\s*\2\b/, // now === sign ? 0 : sign
  /\bconst clears = /,
];
/** By page: features/grader's own `onPick` is nobody else's. */
const pageOf = file => relative(root, file).split('/').slice(0, 2).join('/');
const togglers = new Map();
const add = (file, name) => togglers.set(pageOf(file), (togglers.get(pageOf(file)) ?? new Set()).add(name));
for (const [file, text] of texts) {
  if (!/\/model\//.test(file)) continue;
  for (const part of text.split(/^(?=export )/m)) {
    const name = part.match(/^export (?:function|const) (\w+)/)?.[1];
    if (name && !/DOUBLE_PRESS/.test(part) && TOGGLES.some(toggle => toggle.test(part))) add(file, name);
  }
}
const calls = (names, code) => [...names].find(name => new RegExp(`\\b${name}\\(`).test(code));
// Twice out: the names a page hands them on by (pickLevel, then onPick).
for (let step = 0; step < 2; step += 1) {
  const known = new Map([...togglers].map(([page, names]) => [page, new Set(names)]));
  for (const [file, text] of texts)
    for (const [, name, does] of text.matchAll(
      /\b(on[A-Z]\w*|pick\w+)(?: = |: |=\{)\(?[^()\n]*\)? =>\s*([^;]{0,120})/g,
    ))
      if (name !== 'onClick' && calls(known.get(pageOf(file)) ?? [], does)) add(file, name);
}
for (const [file, text] of texts) {
  if (!file.endsWith('.tsx')) continue;
  for (const click of text.matchAll(/\bonClick=\{/g)) {
    const from = click.index + click[0].length;
    let at = from;
    for (let depth = 1; depth && at < text.length; at += 1) depth += { '{': 1, '}': -1 }[text[at]] ?? 0;
    const does = text.slice(from, at - 1);
    const named = calls(togglers.get(pageOf(file)) ?? [], does);
    if (named && !does.includes('isRepeatPress')) say('C', file, lineOf(text, click.index), `a click calls ${named}`);
  }
}

const TITLES = {
  A: 'A. Lists whose presses can be lost (React Aria: selectable with onAction, or a selection handler that does nothing)',
  B: 'B. Reads of returned grades with no "has it loaded" check in the file',
  C: 'C. On/off presses with no double-press guard',
};
for (const kind of ['A', 'B', 'C']) {
  console.log(`\n${TITLES[kind]}: ${found[kind].length}`);
  for (const line of [...new Set(found[kind])]) console.log(`  ${line}`);
}
console.log(`\n${files.length} files read.`);
