import { expect, it } from 'vitest';
import { toPageId } from '../../../data-api/ids.ts';
import type { WorkView } from '../../../data-api/workView.ts';
import { layWork, turnedOn, zoomPicked, zoomStepped } from '../model/workLaid.ts';

function viewOf(changed: Partial<WorkView> = {}) {
  let view: WorkView = { fit: 'width', zoom: 100, place: null, isSmall: false, beside: null, over: null, ...changed };
  return {
    readWorkView: () => view,
    keepWorkView: (to: Partial<WorkView>) => {
      view = { ...view, ...to };
    },
  };
}
const page = (id: string, turn = 0) => ({ page: toPageId(id), shape: 0.75, turn });
const at = {
  pane: { width: 800, height: 700 },
  barHeight: 40,
  covered: 0,
  pages: [page('one'), page('two', 90)],
  writings: 0,
  opened: null,
};

it('lays the pages out at the fit and the zoom kept, turned or not (D2, D15)', () => {
  const laid = layWork(at, viewOf());
  expect(laid.pages.map(({ sheet }) => sheet)).toEqual([
    { width: 752, height: 1003 },
    { width: 752, height: 564 },
  ]);
  expect(laid.choices.find(({ isOn }) => isOn)?.name).toBe('Fit Width');
  // The whole page keeps clear of a rubric over the work, and Fit Width goes under it.
  expect([layWork({ ...at, covered: 400 }, viewOf()).covered, laid.spare.width]).toEqual([0, 0]);
  expect(layWork({ ...at, covered: 400 }, viewOf({ fit: 'page' })).covered).toBe(400);
});

it('keeps a zoom and a fit, but not a page opened from Side by Side (D5, D6, D8)', () => {
  const view = viewOf({ fit: 'all' });
  expect(zoomStepped(true, { fit: 'width', zoom: 100 }, view)).toEqual({ fit: 'width', zoom: 125 });
  expect(view.readWorkView()).toMatchObject({ fit: 'all', zoom: 125 });
  expect(zoomPicked('page', 2, { fit: 'width', zoom: 125 }, view)).toBe(null);
  expect(view.readWorkView()).toMatchObject({ fit: 'page', zoom: 100 });
  expect(turnedOn(270)).toBe(360);
});
