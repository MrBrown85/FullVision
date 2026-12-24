// The report sheets of a made-up class of 27 (features/print-reports/), filled, measured and printed to PDF by Chrome.
// The Mac does the same with the same script (ReportPaperTests.swift), and both are held to one list of how tall each
// block and row is and what goes on which side: features/print-reports/tests/sides.json. FV_SIDES=1 writes it again.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  comment,
  inShort,
  MADE_CLASS,
  tallsApart,
  tallsOf,
  wordsOn,
} from '../features/print-reports/tests/madePaper.ts';

const LIST = 'features/print-reports/tests/sides.json';
const TALL = { letter: 792, legal: 1008 };
const MAKE = `
  import { reportPage } from './scripts/build-door-pack.mjs';
  import { pack } from './scripts/build-teacher-pack.mjs';
  const { css, text } = await pack(['e2e/report-paper-in-page.mjs']);
  process.stdout.write(JSON.stringify({ html: reportPage(css), script: text }));`;

let web;
test.beforeAll(() => {
  web = JSON.parse(execFileSync('node', ['--input-type=module', '-e', MAKE], { maxBuffer: 64 * 1024 * 1024 }));
});

/** The reports' sheets on the page: how tall each part came out, and what is on each side. `css` is put on first. */
async function fill(page, size, face, { css = '', reports = MADE_CLASS } = {}) {
  await page.setContent(web.html);
  if (face === 'Arial') css += "article { font-family: Arial, 'Liberation Sans' !important; }";
  if (css) await page.addStyleTag({ content: css });
  await page.evaluate(web.script);
  const [drawn, sides] = await page.evaluate(
    ([reports, size]) => {
      document.body.innerHTML = globalThis.reportsToMeasure(reports);
      const answer = [globalThis.readTalls(document), globalThis.readSides(document, size)];
      document.body.innerHTML = globalThis.reportSheets(reports, answer[1], size);
      return answer;
    },
    [reports, size],
  );
  return { talls: drawn.map(tallsOf), sides };
}

const hasHeading = (report, pieces) =>
  pieces.some(({ block, from, to }) => report.blocks[block].rows.slice(from, to).some(row => row.isHeading));

/** How the class differs from the list. */
function apartFromList({ talls, sides }, size, face) {
  const list = JSON.parse(readFileSync(LIST, 'utf8'));
  return MADE_CLASS.flatMap(({ name, blocks }, i) => {
    const [short, kept] = [inShort(blocks, sides[i]), list.sides[`${face}, ${size}`][name]];
    const apart = tallsApart(talls[i], list.talls[face][name]);
    return [...apart, ...(short === kept ? [] : [`${short}, not ${kept}`])].map(how => `${name}, ${how}`);
  });
}

function writeList({ talls, sides }, size, face) {
  const list = JSON.parse(readFileSync(LIST, 'utf8'));
  const byName = of => Object.fromEntries(MADE_CLASS.map((report, i) => [report.name, of(report, i)]));
  list.sides = { ...list.sides, [`${face}, ${size}`]: byName(({ blocks }, i) => inShort(blocks, sides[i])) };
  list.talls = { ...list.talls, [face]: byName((_, i) => talls[i]) };
  writeFileSync(LIST, JSON.stringify(list));
  execFileSync('npx', ['prettier', '--write', LIST]);
}

const ONLY_ON_MACS = 'Helvetica Neue is on Macs alone: run this on a Mac.';
/** What a PDF calls each typeface. GitHub's computers have Arial's twin, Liberation Sans, as wide in every letter. */
const NAMED = { 'Helvetica Neue': /HelveticaNeue/, Arial: /Arial|LiberationSans/ };

/** Prints with Background Graphics off, and says what is wrong with the PDF. */
async function faultsOf(page, sides, size, face) {
  const input = await page.pdf({ preferCSSPageSize: true, printBackground: false });
  const pages = JSON.parse(execFileSync('node', ['e2e/read-pdf.mjs'], { input, maxBuffer: 64 * 1024 * 1024 }));
  const due = MADE_CLASS.flatMap((report, i) => sides[i].map((pieces, side) => ({ report, pieces, side })));
  if (pages.length !== due.length) return [`${pages.length} pages, not ${due.length}`];
  const faults = [];
  for (const [at, { report, pieces, side }] of due.entries()) {
    const { paper, faces, words, fills } = pages[at];
    const say = fault => faults.push(`${report.name}, side ${side + 1}: ${fault}`);
    if (String(paper) !== `612,${TALL[size]}`) say(`paper ${paper}`);
    const said = words.map(({ str }) => str).join('');
    if (said.replace(/\s/g, '').normalize('NFKC') !== wordsOn(report, pieces, side)) say('other words');
    if (!faces.every(name => NAMED[face].test(name))) say(`printed in ${faces}`);
    // The margins: 1/2 inch at the sides, 3/8 at the foot, 1/4 at the top.
    for (const { str, x, y, right } of words)
      if (x < 35.5 || right > 576.5 || y < 27 || y > TALL[size] - 18 - 8) say(`"${str}" is in the margin`);
    if (hasHeading(report, pieces) && !fills.some(fill => /^#[de]/.test(fill))) say('no shading');
  }
  return faults;
}

for (const [size, face] of [
  ['letter', 'Helvetica Neue'],
  ['legal', 'Helvetica Neue'],
  ['letter', 'Arial'],
  ['legal', 'Arial'],
]) {
  test(`${size} in ${face}: each side prints once, whole, on its own page, and as the list has it (AB1 AB2 AB5 AB10 AB15 AB16)`, async ({
    page,
  }) => {
    test.skip(face === 'Helvetica Neue' && process.platform !== 'darwin', ONLY_ON_MACS);
    const filled = await fill(page, size, face);
    if (process.env.FV_SIDES) writeList(filled, size, face);
    expect(apartFromList(filled, size, face)).toEqual([]);
    expect(filled.sides.every(({ length }) => length % 2 === 0)).toBe(true);
    expect(filled.sides.flat(2).filter(piece => piece.isTooLong)).toEqual([]);
    expect(await faultsOf(page, filled.sides, size, face)).toEqual([]);
  });
}

test('one more line in one comment, on the same side as before, is told from the list', async ({ page }) => {
  const css = '[data-report]:first-child [data-block]:nth-of-type(2) { padding-bottom: 17px; }';
  const apart = apartFromList(await fill(page, 'letter', 'Arial', { css }), 'letter', 'Arial');
  expect(apart).toEqual([expect.stringMatching(/^Ada Fenwick, block 2: 0 /)]);
});

test('sheets that lost their own typeface are caught, though Arial makes every part as tall', async ({ page }) => {
  test.skip(process.platform !== 'darwin', ONLY_ON_MACS);
  const css = 'article { font-family: Arial !important; }';
  const filled = await fill(page, 'letter', 'Helvetica Neue', { css });
  expect(apartFromList(filled, 'letter', 'Helvetica Neue')).toEqual([]);
  const [fault] = await faultsOf(page, filled.sides, 'letter', 'Helvetica Neue');
  expect(fault).toMatch(/^Ada Fenwick, side 1: printed in .*Arial/);
});

test('a comment longer than a side is told, not cut in silence', async ({ page }) => {
  const long = { name: 'Ada Fenwick', blocks: [comment('Ada', 0, 150)] };
  const { sides } = await fill(page, 'letter', 'Arial', { reports: [long] });
  expect(sides).toEqual([[[{ block: 0, from: 0, to: 1, isTooLong: true, turn: null }], []]]);
});

test('a side a hair too tall, a block left out, and shading left to the browser are each caught', async ({ page }) => {
  const { sides } = await fill(page, 'letter', 'Arial');
  const pages = sides.flat().length;
  const plant = async css => {
    const style = await page.addStyleTag({ content: css });
    const faults = await faultsOf(page, sides, 'letter', 'Arial');
    await style.evaluate(node => node.remove());
    return faults;
  };
  const [tooTall] = await plant('article { height: calc(11in + 1px) !important; }');
  expect(tooTall).toMatch(new RegExp(`^\\d+ pages, not ${pages}$`));
  const headed = MADE_CLASS.flatMap((report, i) =>
    sides[i].flatMap((pieces, side) =>
      hasHeading(report, pieces) ? [`${report.name}, side ${side + 1}: no shading`] : [],
    ),
  );
  expect(await plant('article { print-color-adjust: economy !important; }')).toEqual(headed);
  await page.evaluate(() => document.querySelector('[data-block]:nth-child(2)').remove());
  expect(await faultsOf(page, sides, 'letter', 'Arial')).toEqual(['Ada Fenwick, side 1: other words']);
});
