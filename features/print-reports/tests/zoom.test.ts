import { expect, it } from 'vitest';
import { scaleFor, sidesAcross, zoomStep } from '../model/zoom.ts';

const pane = { width: 1400, height: 900, paper: 'letter', sides: 6 } as const;

it('never splits a sheet’s front and back, and shows both at once when they can be read (Q2 Q3)', () => {
  expect(sidesAcross(scaleFor('auto', 'one', pane), pane)).toBe(2);
  expect(sidesAcross(scaleFor(50, 'one', pane), pane)).toBe(2);
  expect(sidesAcross(scaleFor('auto', 'one', { ...pane, width: 900 }), { ...pane, width: 900 })).toBe(1);
});

it('steps through the percents and stops at each end (Q4 Q5)', () => {
  expect([zoomStep(1, 'one', 1), zoomStep(1.5, 'one', 1), zoomStep(0.3, 'one', -1)]).toEqual([125, null, null]);
  expect([zoomStep(0.13, 'all', 1), zoomStep(0.13, 'all', -1)]).toEqual([20, null]);
});
