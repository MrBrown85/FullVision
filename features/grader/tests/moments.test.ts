import { expect, it } from 'vitest';
import type { RowId } from '../../../data-api/ids.ts';
import { toMomentId, toRowId } from '../../../data-api/ids.ts';
import type { Moment } from '../../../data-api/recordings.ts';
import {
  lastRow,
  levelMarked,
  momentAdded,
  momentsKept,
  momentWritten,
  partAt,
  standsNow,
  timeFor,
  timeTyped,
  whereNow,
} from '../model/moments.ts';
import { madePart, ROW } from './made.ts';

const OTHER = toRowId('row-other');
const moment = (id: string, at: number, rowId: RowId | null = null, text = 'Slow down.'): Moment => ({
  id: toMomentId(id),
  at,
  rowId,
  text,
});
const [fresh, later] = [toMomentId('fresh'), toMomentId('later')];

it('keeps comments in time order, and saves none with neither words nor a criterion (J23 J27)', () => {
  const all = momentAdded([moment('b', 9000)], moment('a', 4000.4));
  expect(all.map(({ id, at }) => [id, at])).toEqual([
    ['a', 4000],
    ['b', 9000],
  ]);
  const emptied = momentWritten(momentAdded(all, moment('c', 5000, ROW)), toMomentId('a'), ' ');
  expect(momentsKept(momentWritten(emptied, toMomentId('c'), '')).map(({ id }) => id)).toEqual(['c', 'b']);
});

it('marks a criterion with one moment, and keeps one that words were typed into (J30)', () => {
  const first = levelMarked([], ROW, 3000, fresh);
  expect(timeFor(first, ROW)).toBe(3000);
  const again = levelMarked(first, ROW, 8000, fresh);
  expect(again).toHaveLength(1);
  expect(timeFor(again, ROW)).toBe(8000);
  const [mark] = again;
  const typed = mark ? momentWritten(again, mark.id, 'Here.') : [];
  const third = levelMarked(typed, ROW, 12_000, later);
  expect(third.map(({ id, text }) => [id === later, text])).toEqual([
    [true, 'Here.'],
    [false, ''],
  ]);
  expect(timeFor(third, ROW)).toBe(12_000);
  expect(timeFor(third, OTHER)).toBe(null);
});

it('starts the next comment on the criterion of the last tagged one (J21)', () => {
  expect(lastRow([moment('a', 1, ROW), moment('b', 2, OTHER), moment('c', 3)])).toBe(OTHER);
  expect(lastRow([moment('c', 3)])).toBe(null);
});

it('reads a time as it is typed, and nothing else (J33)', () => {
  expect(['2:14', '1:02:10', ' 95 ', '0:00'].map(timeTyped)).toEqual([134_000, 3_730_000, 95_000, 0]);
  expect(['2:61', 'two', '', '1:2:3:4', '-5'].map(timeTyped)).toEqual([null, null, null, null, null]);
});

it('moves a comment with its part when it is sent again, or to the start of the part done again (J36 J37)', () => {
  const first = [madePart('one', 10_000), madePart('two', 20_000)];
  const now = [madePart('new', 4000), madePart('two', 20_000), madePart('three', 5000)];
  expect(standsNow(first, now)).toEqual(['redone', 'same', 'added']);
  expect(whereNow(7000, first, now)).toBe(0);
  expect(whereNow(12_000, first, now)).toBe(6000);
  expect([partAt(now, 3999), partAt(now, 4000), partAt(now, 29_000)]).toEqual([0, 1, 2]);
});
