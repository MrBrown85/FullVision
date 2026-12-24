import { expect, it } from 'vitest';
import { edgePressed, edgeSaid, edgeStepped, rubricWidth, widthAt } from '../model/divider.ts';

const KEPT = { isSmall: false, beside: null, over: null };
const BESIDE = { place: 'beside', total: 1416 } as const;
const OVER = { place: 'over', total: 1416 } as const;

it('is 42% of the window, or small, and leaves the work its room (E2, E5)', () => {
  expect(rubricWidth(KEPT, BESIDE)).toBe(605);
  expect(rubricWidth({ ...KEPT, isSmall: true }, BESIDE)).toBe(464);
  expect(rubricWidth(KEPT, { place: 'beside', total: 1000 })).toBe(460);
  expect([widthAt(100, BESIDE), widthAt(2000, BESIDE), widthAt(2000, OVER)]).toEqual([400, 876, 1040]);
});

it('goes to the size further off, and forgets the width it was dragged to (E4)', () => {
  expect(edgePressed(KEPT, BESIDE)).toEqual({ isSmall: true, beside: null });
  expect(edgePressed({ ...KEPT, beside: 700 }, BESIDE)).toEqual({ isSmall: true, beside: null });
  expect(edgePressed({ ...KEPT, isSmall: true, over: 420 }, OVER)).toEqual({ isSmall: false, over: null });
});

it('keeps a width for each place, and says it (E11, T13, T19)', () => {
  expect(edgeStepped({ ...KEPT, over: 700 }, BESIDE, 'ArrowLeft')).toEqual({ beside: 621 });
  expect(edgeStepped({ ...KEPT, over: 700 }, OVER, 'ArrowRight')).toEqual({ over: 684 });
  expect(edgeSaid({ ...KEPT, over: 700 }, OVER).words).toBe('Dragged, 700 pixels');
  expect(edgeSaid(KEPT, BESIDE).words).toBe('Large, 605 pixels');
});
