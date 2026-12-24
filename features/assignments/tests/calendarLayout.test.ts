import { expect, it } from 'vitest';
import { dayOf } from '../../../data-api/dayNumbers.ts';
import { lanesOf, monthGrid, shapeOf, weekRows } from '../model/calendarLayout.ts';
import { madePiece } from './made.ts';

const grid = monthGrid('2026-12');
const week = dayOf('2026-11-29') ?? 0;

it('shows six weeks from a Sunday, three rows to a week, and moves no other bar while one is dragged (X6 X18 Y9)', () => {
  expect([grid.start, grid.end - grid.start]).toEqual([week, 41]);
  const pieces = ['a', 'b', 'c', 'd'].map(title => madePiece('2026-12-01', '2026-12-03', { title }));
  expect(weekRows(pieces, week, false)).toMatchObject({ hidden: 1, rows: 3 });
  expect(weekRows(pieces, week, true)).toMatchObject({ hidden: 0, rows: 4 });
  const had = lanesOf(pieces, grid.start);
  const dragged = pieces.map((each, at) => (at ? each : { ...each, a: each.a + 7, d: (each.d ?? 0) + 7 }));
  const after = weekRows(dragged, week, true, pieces[0]?.id ?? null, had).placed;
  expect(after.map(({ lane }) => lane)).toEqual([1, 2, 3]);
});

it('stripes short late work to its last day, and fades long late work after one day (X14 X15)', () => {
  const close = (iso: string) => ({ late: 'until' as const, close: dayOf(iso), until: dayOf(iso) });
  const kinds = (more: ReturnType<typeof close>) =>
    shapeOf(madePiece('2026-11-30', '2026-12-02', more), week, grid.end).parts.map(({ kind }) => kind);
  expect(kinds(close('2026-12-04'))).toEqual(['due', 'late']);
  expect(kinds(close('2026-12-20'))).toEqual(['due', 'fade']);
});
