import { expect, it } from 'vitest';
import {
  fittedNames,
  columnsInView,
  fittedTitles,
  namesWithin,
  rowHeight,
  rowsInView,
  scrolledTo,
  sizesOf,
  titleAt,
  titlesWithin,
} from '../model/gridSize.ts';

it('fits the names from 200 px to 320 or a third of the grid, and drags them from 140 to 480', () => {
  expect([150, 208.4, 500].map(longest => fittedNames(longest, 1440, false))).toEqual([200, 209, 320]);
  expect(fittedNames(500, 720, false)).toBe(240);
  expect([fittedNames(150, 1440, true), fittedNames(260, 1440, true), fittedNames(150, 1100, true)]).toEqual([
    240, 260, 200,
  ]);
  expect([100, 260.4, 900].map(namesWithin)).toEqual([140, 260, 480]);
});

it('fits the titles from 100 px to 170, or 120 in a short window, and drags them from 80 to 400 (C10)', () => {
  expect([20, 150, 400].map(longest => fittedTitles(longest, false))).toEqual([100, 141, 170]);
  expect(fittedTitles(400, true)).toBe(120);
  expect([10, 200, 900].map(titlesWithin)).toEqual([80, 200, 400]);
  expect([rowHeight(false, false), rowHeight(false, true)]).toEqual([40, 32]);
  expect([rowHeight(true, false), rowHeight(true, true)]).toEqual([48, 40]);
});

it('finds a slanted title along its slant, not in the box above its column', () => {
  const ends = [48, 112, 160];
  expect(titleAt(10, 0, ends)).toBe(0);
  expect(titleAt(110, 100, ends)).toBe(0);
  expect(titleAt(150, 100, ends)).toBe(1);
  expect(titleAt(205, 100, ends)).toBe(1);
  expect(titleAt(50, 100, ends)).toBeNull();
  expect(titleAt(160, 0, ends)).toBeNull();
});

it('draws what is in view and four more each side, and never past the ends', () => {
  expect(rowsInView(0, 480, 48, 100)).toEqual({ from: 0, to: 14 });
  expect(rowsInView(960, 480, 48, 100)).toEqual({ from: 16, to: 34 });
  expect(rowsInView(4600, 480, 48, 100)).toEqual({ from: 91, to: 100 });
  const columns = Array.from({ length: 30 }, (_, i) => ({ left: i * 100, width: 100 }));
  expect(columnsInView(columns, 0, 450)).toEqual({ from: 0, to: 9 });
  expect(columnsInView(columns, 1050, 450)).toEqual({ from: 6, to: 19 });
  expect(columnsInView(columns, 2700, 450)).toEqual({ from: 23, to: 30 });
  expect(columnsInView([], 0, 450)).toEqual({ from: 0, to: 0 });
});

it('scrolls only as far as a cell needs', () => {
  expect(scrolledTo({ left: 144, width: 48 }, 0, 480)).toBe(0);
  expect(scrolledTo({ left: 576, width: 48 }, 0, 480)).toBe(144);
  expect(scrolledTo({ left: 96, width: 48 }, 400, 480)).toBe(96);
});

it('sizes the grid from what a screen measured, and keeps an edge where it was dragged', () => {
  const measured = {
    longestName: 208.4,
    longestTitle: 150,
    gridWidth: 1440,
    isShort: false,
    isTall: false,
    namesKept: null,
    titlesKept: null,
  };
  expect(sizesOf(measured)).toEqual({ names: 209, titles: 141, titleRoom: 141 * 1.414 - 40, row: 40, edge: 2 });
  expect(sizesOf({ ...measured, namesKept: 900, titlesKept: 60 })).toMatchObject({ names: 480, titles: 80 });
  expect(sizesOf({ ...measured, isShort: true, isTall: true })).toMatchObject({ names: 240, titles: 120, row: 40 });
});
