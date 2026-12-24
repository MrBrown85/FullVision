import { expect, it } from 'vitest';
import type { WorkView } from '../../../data-api/workView.ts';
import { edgeDropped, edgeNudged, edgeSwapped, overSwapped, readEdge } from '../model/edgeKept.ts';

it('keeps a width beside the work and another over it (E1, E4, E11, T13)', () => {
  let view: WorkView = { fit: 'width', zoom: 100, place: null, isSmall: false, beside: null, over: null };
  const door = {
    readWorkView: () => view,
    keepWorkView: (to: Partial<WorkView>) => {
      view = { ...view, ...to };
    },
  };
  const now = () => readEdge(1400, door);
  expect(now()).toMatchObject({ isOver: false, width: 598, least: 400, most: 860 });
  edgeDropped(1400, 2000, door);
  expect(now().width).toBe(860);
  edgeNudged(1400, false, door);
  expect(now().width).toBe(844);
  overSwapped(door);
  expect(now()).toMatchObject({ isOver: true, width: 598 });
  overSwapped(door);
  edgeSwapped(1400, door);
  expect(now()).toMatchObject({ isSmall: true, width: 464 });
});
