// The report sheets of a made-up class of 27 (features/print-reports/), filled, measured and printed to PDF by Chrome.
// The Mac does the same with the same script (ReportPaperTests.swift), and both are held to one list of what goes on
// which side: features/print-reports/tests/sides.json. FV_SIDES=1 writes the list again.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { inShort, MADE_CLASS, wordsOn } from '../features/print-reports/tests/made.ts';

const LIST = 'features/print-reports/tests/sides.json';
const TALL = { letter: 792, legal: 1008 };
/** Helvetica Neue is on Macs alone. GitHub's computers have Arial's twin, as wide in every letter. */
const FACES = process.platform === 'darwin' ? ['Helvetica Neue', 'Arial'] : ['Arial'];

const MAKE = `
  import { reportPage } from './scripts/build-door-pack.mjs';
  import { pack } from './scripts/build-teacher-pack.mjs';
  const { css, text } = await pack(['e2e/report-paper-in-page.mjs']);
  process.stdout.write(JSON.stringify({ html: reportPage(css), script: text }));`;

let web;
test.beforeAll(() => {
  web = JSON.parse(execFileSync('node', ['--input-type=module', '-e', MAKE], { maxBuffer: 64 * 1024 * 1024 }));
});

/** The class's sheets on the page, and what is on each side of them. */
async function fill(page, size, face) {
  await page.setContent(web.html);
  await page.addStyleTag({ content: `article { font-family: '${face}', 'Liberation Sans' !important; }` });
  await page.evaluate(web.script);
  return page.evaluate(
    ([reports, size]) => {
      const { readSides, reportSheets, reportsToMeasure } = globalThis.reportPaper;
      document.body.innerHTML = reportsToMeasure(reports);
      const sides = readSides(document, size);
      document.body.innerHTML = reportSheets(reports, sides, size);
      return sides;
    },
    [MADE_CLASS, size],
  );
}

/** Prints with Background Graphics off, and says what is wrong with the PDF. */
async function faultsOf(page, sides, size) {
  const input = await page.pdf({ preferCSSPageSize: true, printBackground: false });
  const pages = JSON.parse(execFileSync('node', ['e2e/read-pdf.mjs'], { input, maxBuffer: 64 * 1024 * 1024 }));
  const due = MADE_CLASS.flatMap((report, i) => sides[i].map((pieces, side) => ({ report, pieces, side })));
  if (pages.length !== due.length) return [`${pages.length} pages, not ${due.length}`];
  const faults = [];
  for (const [at, { report, pieces, side }] of due.entries()) {
    const { paper, words, fills } = pages[at];
    const say = fault => faults.push(`${report.name}, side ${side + 1}: ${fault}`);
    if (String(paper) !== `612,${TALL[size]}`) say(`paper ${paper}`);
    const said = words.map(({ str }) => str).join('');
    if (said.replace(/\s/g, '').normalize('NFKC') !== wordsOn(report, pieces, side)) say('other words');
    // The margins: 1/2 inch at the sides, 3/8 at the foot, 1/4 at the top.
    for (const { str, x, y, right } of words)
      if (x < 35.5 || right > 576.5 || y < 27 || y > TALL[size] - 18 - 8) say(`"${str}" is in the margin`);
    const rows = pieces.flatMap(({ block, from, to }) => report.blocks[block].rows.slice(from, to));
    if (rows.some(row => row.isHeading) && !fills.some(fill => /^#[de]/.test(fill))) say('no shading');
  }
  return faults;
}

for (const size of ['letter', 'legal']) {
  test(`${size}: each side prints once, whole, on its own page, and where the list has it (AB1 AB2 AB5 AB10 AB15 AB16)`, async ({
    page,
  }) => {
    for (const face of FACES) {
      const sides = await fill(page, size, face);
      const list = JSON.parse(readFileSync(LIST, 'utf8'));
      const now = Object.fromEntries(MADE_CLASS.map(({ name, blocks }, i) => [name, inShort(blocks, sides[i])]));
      if (process.env.FV_SIDES) {
        writeFileSync(LIST, JSON.stringify({ ...list, [`${face}, ${size}`]: now }, null, 2) + '\n');
      } else expect(now).toEqual(list[`${face}, ${size}`]);
      expect(sides.every(({ length }) => length % 2 === 0)).toBe(true);
      expect(await faultsOf(page, sides, size)).toEqual([]);
    }
  });
}

test('a side a hair too tall, a block left out, and shading left to the browser are each caught', async ({ page }) => {
  const sides = await fill(page, 'letter', 'Arial');
  const pages = sides.flat().length;
  const plant = async css => {
    const style = await page.addStyleTag({ content: css });
    const faults = await faultsOf(page, sides, 'letter');
    await style.evaluate(node => node.remove());
    return faults;
  };
  const [tooTall] = await plant('article { height: calc(11in + 1px) !important; }');
  expect(tooTall).toMatch(new RegExp(`^\\d+ pages, not ${pages}$`));
  expect(await plant('article { print-color-adjust: economy !important; }')).toContain(
    'Ada Fenwick, side 1: no shading',
  );
  await page.evaluate(() => document.querySelector('[data-block]:nth-child(2)').remove());
  expect(await faultsOf(page, sides, 'letter')).toEqual(['Ada Fenwick, side 1: other words']);
});
