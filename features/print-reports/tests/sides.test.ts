import { expect, test } from 'vitest';
import type { DrawnReport, PaperPiece } from '../model/sides.ts';
import { tallsApart, tallsOf } from './madePaper.ts';
import { fillSides, GAP, MARGIN, sideHeight } from '../model/sides.ts';

/** Room for one side of Letter: 994. */
const ROOM = sideHeight('letter') - MARGIN.top - MARGIN.foot;
const LINE = 17;

const whole = (tall: number) => ({ around: 0, rows: [{ tall, isHeading: false }] });
/** A table of rows 20 tall, 50 more with its title and heads. '#' is a heading. */
const table = (rows: string) => ({
  around: 50,
  rows: rows.split('').map(row => ({ tall: 20, isHeading: row === '#' })),
});
const sidesOf = (...blocks: DrawnReport['blocks']) => fillSides({ line: LINE, blocks }, 'letter');
const piece = (block: number, from = 0, to = 1, isTooLong = false): PaperPiece => ({
  block,
  from,
  to,
  isTooLong,
  turn: null,
});

test('blocks go down the front, then the back, and what is whole is never cut', () => {
  expect(sidesOf(whole(500), whole(ROOM - 500 - GAP))).toEqual([[piece(0), piece(1)], []]);
  expect(sidesOf(whole(500), whole(ROOM - 500 - GAP + 1))).toEqual([[piece(0)], [piece(1)]]);
});

test('every side after the front keeps room for the line that names the student', () => {
  const back = ROOM - LINE - GAP;
  expect(sidesOf(whole(ROOM), whole(back), whole(1))).toEqual([[piece(0)], [piece(1)], [piece(2)], []]);
  expect(sidesOf(whole(ROOM), whole(back - GAP - 1), whole(1))).toEqual([[piece(0)], [piece(1), piece(2)]]);
});

test('a table starts where it is and goes on by whole rows, each once', () => {
  const rows = '.'.repeat(60);
  const [front, back] = sidesOf(whole(500), table(rows));
  const fits = Math.floor((ROOM - 500 - GAP - 50) / 20);
  expect(front).toEqual([piece(0), piece(1, 0, fits)]);
  expect(back).toEqual([piece(1, fits, 60)]);
});

test('no side ends on a heading', () => {
  const fits = Math.floor((ROOM - 50) / 20);
  const [front, back] = sidesOf(table(`${'.'.repeat(fits - 1)}#...`));
  expect(front).toEqual([piece(0, 0, fits - 1)]);
  expect(back).toEqual([piece(0, fits - 1, fits + 3)]);
  expect(sidesOf(whole(ROOM - GAP - 75), table('#..'))).toEqual([[piece(0)], [piece(1, 0, 3)]]);
});

test('what is taller than a side has one to itself, and says it is too long', () => {
  expect(sidesOf(whole(10), whole(2000), whole(10))).toEqual([[piece(0)], [piece(1, 0, 1, true)], [piece(2)], []]);
  expect(sidesOf(whole(ROOM + 1))).toEqual([[piece(0, 0, 1, true)], []]);
  expect(sidesOf(whole(ROOM))).toEqual([[piece(0)], []]);
});

test('Legal holds more', () => {
  const report = { line: LINE, blocks: [table('.'.repeat(60))] };
  expect(fillSides(report, 'letter')[0]).toEqual([piece(0, 0, 47)]);
  expect(fillSides(report, 'legal')[0]).toEqual([piece(0, 0, 60)]);
});

test('two readings of a report are told apart by one more line, though every block keeps its side', () => {
  const reading = (tall: number) => ({ line: LINE, blocks: [whole(tall), table('#..')] });
  const [chrome, mac] = [reading(22), reading(39)];
  expect(fillSides(mac, 'letter')).toEqual(fillSides(chrome, 'letter'));
  expect(tallsApart(tallsOf(mac), tallsOf(chrome))).toEqual(['block 1: 0 39, not 0 22']);
  expect(tallsApart([[17.4]], [[17]])).toEqual([]);
});
