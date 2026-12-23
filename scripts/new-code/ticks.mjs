// A ✓ in a page's list (docs/plans/*-parity.md) means "works there, and a test proves it". This holds the second half: a
// line ticked under Web is named, by its id, in the title of a web test, and one ticked under Mac in a Swift test's.
//
// Every list has an A1, so each says which tests are its own ("**Its tests:**"). In another list's test a line is named
// with its page: "Gradebook G5". ticks-owed.json holds the ticks no test named when this check began. It may only shrink.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LISTS = 'docs/plans';
const OWED = `${LISTS}/ticks-owed.json`;
const KIND = { Web: 'web', Mac: 'Swift' };

/* A title starts its line, as Prettier leaves it. A test that is skipped, or expected to fail, proves nothing: only these. */
const WEB_TITLE =
  /^\s*(?:(?:test|it|describe)(?:\.describe)?(?:\.each\(.*\))?|\]\))\(\s*(['"`])(?<title>(?:\\.|(?!\1).)*)\1/gm;
/* A Swift test is titled in its @Test("…"), or in the comment on the lines right above it. */
const SWIFT_TITLE = /(?<title>(?:^[ \t]*\/\/.*\n)*^[ \t]*@Test\b(?:\(\s*"(?:\\.|[^"\\])*")?)/gm;

const pageOf = file => path.basename(file, '-parity.md');
const cells = row => row.split(/(?<!\\)\|/).map(cell => cell.trim());

/** A list's ticks, [{ key: 'Mac gradebook A1', id, column, words }], and the tests it says are its own. */
function readList(root, file) {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  const ticks = [];
  let head = [];
  for (const row of text.split('\n').map(cells)) {
    if (row.length < 3) head = []; // the table ended
    if (row[1] === '#') head = row;
    if (!/^[A-Z]+\d+$/.test(row[1])) continue;
    for (const column of Object.keys(KIND))
      if (row[head.indexOf(column)]?.includes('✓'))
        ticks.push({ key: `${column} ${pageOf(file)} ${row[1]}`, id: row[1], column, words: row[2] });
  }
  const own = /^\*\*Its tests:\*\*(.*)/m.exec(text)?.[1] ?? '';
  return { file, ticks, globs: [...own.matchAll(/`([^`]+)`/g)].map(m => m[1]) };
}

const nameOf = page => page.replace(/(?:^|-)\w/g, start => start.replace('-', ' ').toUpperCase());

/** The lines a title names, as "page id": "(A1, B2-B4, Gradebook G5)". `page` is whose test it is. */
function namedIn(title, page, pages) {
  const id = new RegExp(`(?:\\b(${pages.map(nameOf).join('|')}) )?\\b([A-Z]+)(\\d+)(?:[-–]\\2(\\d+))?\\b`, 'g');
  return [...title.matchAll(id)].flatMap(([, other, letter, from, to = from]) => {
    const list = pages.find(p => nameOf(p) === other) ?? page;
    return Array.from({ length: to - from + 1 }, (_, i) => `${list} ${letter}${Number(from) + i}`);
  });
}

const readOwed = root =>
  fs.existsSync(path.join(root, OWED)) ? JSON.parse(fs.readFileSync(path.join(root, OWED), 'utf8')) : [];

/** ticks-owed.json where this branch left main; null before main had one, or outside a checkout. */
function owedOnMain(root) {
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    return JSON.parse(git('show', `${git('merge-base', 'HEAD', 'origin/main')}:${OWED}`));
  } catch {
    return null;
  }
}

export function tickProblems(root, before = owedOnMain(root)) {
  const lists = fs.globSync(`${LISTS}/*-parity.md`, { cwd: root }).map(file => readList(root, file));
  const pages = lists.map(list => pageOf(list.file));
  const out = [];
  const named = new Set();
  const owner = new Map();
  for (const { file, ticks, globs } of lists) {
    if (ticks.length && !globs.length)
      out.push(`${file}: Say which tests are its own, on a line "**Its tests:** \`…\`".`);
    for (const glob of globs) {
      const tests = fs.globSync(glob, { cwd: root });
      if (!tests.length) out.push(`${file}: No test matches ${glob}.`);
      for (const test of tests) {
        if ((owner.get(test) ?? file) !== file) out.push(`${file}: ${test} is ${owner.get(test)}'s already.`);
        owner.set(test, file);
        const [column, titles] = test.endsWith('.swift') ? ['Mac', SWIFT_TITLE] : ['Web', WEB_TITLE];
        for (const { groups } of fs.readFileSync(path.join(root, test), 'utf8').matchAll(titles))
          for (const line of namedIn(groups.title, pageOf(file), pages)) named.add(`${column} ${line}`);
      }
    }
  }
  const owed = readOwed(root);
  const unproven = new Set();
  for (const { file, ticks } of lists)
    for (const { key, id, column, words } of ticks.filter(tick => !named.has(tick.key))) {
      unproven.add(key);
      if (!owed.includes(key))
        out.push(
          `${file}: ${id}, ${column} ("${words}"): No ${KIND[column]} test names this line. Name it in the title of the test that proves it, or take the tick off.`,
        );
    }
  for (const key of owed) {
    if (!unproven.has(key)) out.push(`${OWED}: "${key}" is owed no more. Take it out.`);
    else if (before && !before.includes(key)) out.push(`${OWED}: "${key}" was added. This file may only shrink.`);
  }
  return out;
}

/** "93 ticks are still owed a test (docs/plans/ticks-owed.json).", or ''. */
export const owedWords = root => {
  const { length } = readOwed(root);
  return length ? `${length} ticks are still owed a test (${OWED}).` : '';
};
