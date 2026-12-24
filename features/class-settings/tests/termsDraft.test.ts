import { expect, it } from 'vitest';
import type { Term } from '../../../data-api/classes.ts';
import { toClassId } from '../../../data-api/ids.ts';
import {
  addTerm,
  chooseYearPart,
  datesFrom,
  editTerms,
  isOwnDates,
  newTerms,
  pickDatesFrom,
  pickOfClass,
  classPicked,
  pressAlso,
  removeTerm,
  startTerms,
  startTermsWith,
  typeTerm,
  useDates,
} from '../model/termsDraft.ts';

const today = '2026-10-20';
const none = { saved: [], today };
const typed: readonly Term[] = [{ number: 1, name: 'Autumn', starts: '2026-09-08', ends: '2026-12-18' }];

it('starts with no school picked and nothing to save (X3)', () => {
  const draft = startTerms(none);
  expect(draft).toMatchObject({ terms: [], part: 'full', isOpen: false, isChanged: false });
  expect(datesFrom(draft)).toBe('');
  expect(datesFrom(startTerms({ saved: typed, today }))).toBe('own');
});

it('makes four terms of your own when there are none, and copies the class’s when there are (X9)', () => {
  expect(newTerms(startTerms(none), none)).toMatchObject({ start: 'quarters', isOwn: true, isChanged: true });
  expect(newTerms(startTerms(none), none).terms).toHaveLength(4);
  const from = { saved: typed, today };
  expect(newTerms(startTerms(from), from)).toMatchObject({ terms: typed, start: 'current', isChanged: false });
});

it('cuts a layout to a semester and keeps its numbers (X7, X8)', () => {
  const four = startTermsWith(startTerms(none), 'quarters', none);
  const second = chooseYearPart(four, 's2', today);
  expect(second.terms.map(({ number }) => number)).toEqual([3, 4]);
  expect(chooseYearPart(second, 'full', today).terms).toHaveLength(4);
  const own = startTerms({ saved: typed, today });
  expect(chooseYearPart(own, 's2', today)).toBe(own);
  expect(chooseYearPart(startTerms(none), 's2', today)).toMatchObject({ part: 's2', isChanged: false });
});

it('adds a term from the day after the last, six at most, and removes and renames one (X11)', () => {
  let draft = addTerm(startTerms({ saved: typed, today }));
  expect(draft.terms[1]).toEqual({ number: null, name: 'Term 2', starts: '2026-12-19', ends: '' });
  for (let i = 0; i < 6; i += 1) draft = addTerm(draft);
  expect(draft.terms).toHaveLength(6);
  expect(removeTerm(draft, 0).terms).toHaveLength(5);
  expect(typeTerm(draft, 0, 'name', 'Fall').terms[0]?.name).toBe('Fall');
});

it('takes a school’s dates only when told to, and opens typed ones as your own (X4, X22)', () => {
  const picked = pickDatesFrom(startTerms(none), 'grandviewheights');
  expect(picked.terms).toEqual([]);
  expect(useDates(picked, today)).toMatchObject({ isChanged: true, isOwn: false });
  expect(isOwnDates(useDates(picked, today))).toBe(false);
  expect(editTerms(startTerms({ saved: typed, today }))).toMatchObject({ isOwn: true, isOpen: true });
  const other = startTermsWith(startTerms(none), 'blank', none);
  expect(useDates(other, today)).toBe(other);
});

it('gives the terms to another class on a press, and not on a second (X16)', () => {
  const other = toClassId('c2');
  const once = pressAlso(startTerms(none), other);
  expect(once).toMatchObject({ also: [other], isChanged: false });
  expect(pressAlso(once, other).also).toEqual([]);
  expect(classPicked(pickOfClass(other))).toBe(other);
  expect(classPicked('grandviewheights')).toBeNull();
});
