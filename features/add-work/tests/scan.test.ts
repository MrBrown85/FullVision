// Cutting a scan. A wrong cut puts one student's page in another's work.
import { expect, it, vi } from 'vitest';
import type { Scan } from '../model/scan.ts';
import {
  blankKept,
  blanksLeftOut,
  newScan,
  onePageFewer,
  onePageMore,
  pageMoved,
  perStudentSet,
  pieceNamed,
  piecesGone,
  runsOf,
} from '../model/scan.ts';
import { maple } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({ MOST_PAGES: 30 }));

const pages = (count: number) => Array.from({ length: count }, () => false);
const cuts = (scan: Scan | null) =>
  scan && runsOf(scan).map(({ kept }) => kept.map(at => scan.sheets[at]?.no).join(' '));

it('starts at an even share, or at one page, and the last piece takes what is left (J1 J3)', () => {
  expect(cuts(newScan(pages(6), 3))).toEqual(['1 2', '3 4', '5 6']);
  expect(newScan(pages(7), 3).perStudent).toBe(1);
  expect(cuts(perStudentSet(newScan(pages(5), 5), 2))).toEqual(['1 2', '3 4', '5']);
  expect(cuts(perStudentSet(newScan(pages(32), 0), 40))?.length).toBe(2);
});

it('gives a piece one page more or fewer, and cuts every piece after it again (J4 J5)', () => {
  const scan = newScan(pages(8), 4);
  expect(cuts(onePageMore(scan, 1))).toEqual(['1 2', '3 4 5', '6 7', '8']);
  expect(cuts(onePageFewer(scan, 1))).toEqual(['1 2', '3', '4 5', '6 7', '8']);
  expect(onePageFewer(newScan(pages(2), 2), 0).sheets).toEqual(newScan(pages(2), 2).sheets);
});

it('leaves blank backs out before it cuts, and puts one kept back in its own piece (K1 K2 K3)', () => {
  const scan = newScan([false, true, false, true], 2);
  expect(cuts(scan)).toEqual(['1', '3']);
  expect(cuts(blankKept(scan, 2, true))).toEqual(['1 2', '3']);
  expect(cuts(blanksLeftOut(scan, false))).toEqual(['1 2', '3 4']);
  expect(cuts(newScan([true, true], 2))).toEqual([]);
});

it('moves a page to the end of another piece, and takes the name off one that lost its first page (M3 M5)', () => {
  const scan = pieceNamed(newScan(pages(6), 3), 1, maple);
  const moved = pageMoved(scan, 3, 0);
  expect(cuts(moved)).toEqual(['1 2 3', '4', '5 6']);
  expect([...(moved?.names ?? [])]).toEqual([[4, null]]);
  expect(cuts(pageMoved(scan, 6, 1))).toEqual(['1 2', '3 4 6', '5']);
  expect(cuts(pageMoved(newScan(pages(2), 2), 1, 1))).toEqual(['2 1']);
  expect(pageMoved(newScan(pages(31), 0), 1, 0)).toBeNull();
});

it('lets pieces go whole, and never names the rest from the class list (O2 O3)', () => {
  const scan = { ...newScan([false, true, false, true, false, true], 3), isInListOrder: true };
  const left = piecesGone(scan, [1]);
  expect([cuts(left), left.sheets.map(({ no }) => no), left.isInListOrder]).toEqual([['1', '5'], [1, 2, 5, 6], false]);
});
