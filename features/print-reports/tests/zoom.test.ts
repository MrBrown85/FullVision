import { expect, it } from 'vitest';
import { scaleFor, sidesAcross } from '../model/zoom.ts';

const pane = { width: 1400, height: 900, paper: 'letter', sides: 6 } as const;

it('never splits a sheet’s front and back, and shows both at once when they can be read (Q2 Q3)', () => {
  expect(sidesAcross(scaleFor('auto', 'one', pane), pane)).toBe(2);
  expect(sidesAcross(scaleFor(50, 'one', pane), pane)).toBe(2);
  expect(sidesAcross(scaleFor('auto', 'one', { ...pane, width: 900 }), { ...pane, width: 900 })).toBe(1);
});
