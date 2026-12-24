import { expect, it } from 'vitest';
import {
  fitNow,
  gridOf,
  pageSize,
  roomToMove,
  rowsWidth,
  turned,
  zoomChoices,
  zoomChosen,
  zoomNow,
  zoomOn,
  zoomStep,
} from '../model/view.ts';

const ROOM = { width: 800, height: 600 };

it('steps the zoom, and stops at each end (D6)', () => {
  expect([zoomStep(100, 1), zoomStep(200, 1), zoomStep(300, 1)]).toEqual([125, 300, null]);
  expect([zoomStep(100, -1), zoomStep(50, -1)]).toEqual([75, null]);
  expect([zoomNow(125), zoomNow(110)]).toEqual([125, 100]);
});

it('lists the fits, the percents and the zoom that is on, and a fit chosen is 100% of it (D7, D8)', () => {
  expect(zoomChoices(125, 2).map(({ name }) => name)).toEqual([
    'Fit Width',
    'Whole Page',
    'Side by Side',
    '50%',
    '100%',
    '125%',
    '150%',
    '200%',
    '300%',
  ]);
  expect([zoomOn('page', 100), zoomOn('page', 125)]).toEqual(['page', '125']);
  expect([zoomChosen('page', 1), zoomChosen('150', 1)]).toEqual([{ fit: 'page', zoom: 100 }, { zoom: 150 }]);
  expect(fitNow('all', 1)).toBe('page');
});

it('fits a page in the room, turned too, and puts pages side by side (D2, D4, D15)', () => {
  const tall = (fit: 'width' | 'page' | 'all', turn = 0, pages = 1) =>
    pageSize({ fit, zoom: 100 }, ROOM, 0.5, turn, pages);
  expect(tall('width').sheet).toEqual({ width: 800, height: 1600 });
  expect(tall('page').sheet).toEqual({ width: 300, height: 600 });
  expect(tall('page', turned(0))).toEqual({
    sheet: { width: 800, height: 400 },
    page: { width: 400, height: 800 },
  });
  expect(pageSize({ fit: 'page', zoom: 200 }, ROOM, 0.5, 0, 1).sheet.width).toBe(600);
  expect([1, 3, 4, 6, 9].map(pages => gridOf(pages))).toEqual([
    { across: 1, down: 1 },
    { across: 3, down: 1 },
    { across: 2, down: 2 },
    { across: 3, down: 2 },
    { across: 4, down: 3 },
  ]);
  expect(rowsWidth([100, 120])).toBe(252);
});

it('gives the work room to move only past 100% (D11)', () => {
  expect([roomToMove(100, ROOM).width, roomToMove(125, ROOM).width]).toEqual([0, 400]);
});
