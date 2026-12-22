import { expect, it } from 'vitest';
import {
  fittedNames,
  fittedTitles,
  inView,
  namesWithin,
  rowHeight,
  scrolledTo,
  titleAt,
  titlesWithin,
} from '../model/gridSize.ts';

it('fits the names from 200 px to 320 or a third of the grid, and drags them from 140 to 480', () => {
  expect([150, 208.4, 500].map(longest => fittedNames(longest, 1440))).toEqual([200, 209, 320]);
  expect(fittedNames(500, 720)).toBe(240);
  expect([100, 260.4, 900].map(namesWithin)).toEqual([140, 260, 480]);
});

it('fits the titles from 100 px to 170, or 120 in a short window, and drags them from 80 to 400', () => {
  expect([20, 150, 400].map(longest => fittedTitles(longest, false))).toEqual([100, 141, 170]);
  expect(fittedTitles(400, true)).toBe(120);
  expect([10, 200, 900].map(titlesWithin)).toEqual([80, 200, 400]);
  expect([rowHeight(false), rowHeight(true)]).toEqual([40, 32]);
});

it('finds a slanted title along its slant, not in the box above its column', () => {
  expect(titleAt(10, 0, 3)).toBe(0);
  expect(titleAt(110, 100, 3)).toBe(0);
  expect(titleAt(150, 100, 3)).toBe(1);
  expect(titleAt(50, 100, 3)).toBeNull();
  expect(titleAt(144, 0, 3)).toBeNull();
});

it('draws what is in view and four more each side, and never past the ends', () => {
  expect(inView(0, 480, 48, 100)).toEqual({ from: 0, to: 14 });
  expect(inView(960, 480, 48, 100)).toEqual({ from: 16, to: 34 });
  expect(inView(4600, 480, 48, 100)).toEqual({ from: 91, to: 100 });
});

it('scrolls only as far as a cell needs', () => {
  expect(scrolledTo(3, 0, 480, 48)).toBe(0);
  expect(scrolledTo(12, 0, 480, 48)).toBe(144);
  expect(scrolledTo(2, 400, 480, 48)).toBe(96);
});
