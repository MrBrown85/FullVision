import { expect, it } from 'vitest';
import { fitRow, noteColumns } from '../model/rowFit.ts';

const stacks = { across: 760, units: 3, upcoming: 2, questions: 0, hasReturn: false };

it('fills the window to 12 px above its foot, and is never under 420 px tall (D1)', () => {
  const row = { top: 250, bulletins: 'strip', inbox: 'fill', stacks } as const;
  expect(fitRow({ ...row, windowHeight: 900 })).toMatchObject({ height: 638, inboxHeight: 570, bulletinsHeight: 56 });
  expect(fitRow({ ...row, windowHeight: 600 }).height).toBe(420);
  expect([noteColumns(500), noteColumns(752)]).toEqual([2, 3]);
});
