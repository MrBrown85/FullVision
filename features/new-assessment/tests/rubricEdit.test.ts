import { expect, it } from 'vitest';
import { toLinkedTagId } from '../../../data-api/ids.ts';
import {
  levelsOf,
  stepsFor,
  withLevel,
  withLevelNamed,
  withoutLevel,
  withStep,
} from '../../../data-api/rubricLevels.ts';
import { toClassId } from '../../../data-api/ids.ts';
import type { RubricRow } from '../../../data-api/wholeRubric.ts';
import { sixPointRubric } from '../../../data-api/rubricStarts.ts';
import {
  canTakeBack,
  movesPast,
  newRubric,
  pointsAt,
  pointsNote,
  tagsTaken,
  tidied,
  weightFrom,
  withBox,
  withCompetencyRow,
  withDuplicate,
  withNewRow,
  withoutRow,
  withPoints,
  withRow,
  withStyle,
  withTag,
} from '../model/rubricEdit.ts';
import { openMadeClasses } from '../../../tests/helpers/made-class.ts';

const [plan, ask] = [toLinkedTagId('plan'), toLinkedTagId('ask')];
const words = { 4: 'All', 3: 'Most', 2: 'Some', 1: 'Few' };
const blank = newRubric();
const rowAt = (rubric: typeof blank, at: number): RubricRow => {
  const row = rubric.rows[at];
  if (!row) throw new Error('no such row');
  return row;
};
const first = rowAt(blank, 0);

it('takes the place of a first row nobody touched, and of no other (Q13)', () => {
  const one = withCompetencyRow(blank, { tagId: plan, name: 'Plan', words });
  expect(one.rows.map(({ name }) => name)).toEqual(['Plan']);
  const typed = withRow(blank, first.id, row => ({ ...row, words }));
  expect(withCompetencyRow(typed, { tagId: plan, name: 'Plan', words }).rows).toHaveLength(2);
});

it('keeps a competency on the whole rubric or on a row, never both (Q15)', () => {
  const whole = withTag(blank, null, plan, true);
  expect(tagsTaken(whole, first.id)).toEqual([plan]);
  expect(tagsTaken(withTag(whole, first.id, ask, true), null)).toEqual([plan, ask]);
});

it('reads a weight and points as they count (Q17, Q18)', () => {
  expect(['0', '2.5', '', '-1', 'x'].map(weightFrom)).toEqual([0, 2.5, 1, 1, 1]);
  const five = withPoints(first, 4, '5');
  expect([4, 3].map(level => pointsAt(five, level))).toEqual([5, 3]);
  expect(withPoints(five, 4, '').points).toBeNull();
});

it('duplicates a row with ids of its own, and never takes off the last (Q19, Q20)', () => {
  const boxed = withRow(blank, first.id, row => withBox(row, 4));
  const [a, b] = withDuplicate(boxed, first.id).rows;
  expect(b?.name).toBe('Criterion 1 (Copy)');
  expect(b?.id).not.toBe(a?.id);
  expect(b?.boxes[0]?.id).not.toBe(a?.boxes[0]?.id);
  expect(withoutRow(blank, first.id)).toBe(blank);
});

it('keeps nothing left empty, and names what has no name (Q7, Q21)', () => {
  const written = withRow(withNewRow(blank), first.id, row => withBox({ ...row, name: ' ' }, 4));
  const kept = tidied(written, ' Lab ');
  expect(kept.name).toBe('Lab');
  expect(rowAt(kept, 0)).toMatchObject({ name: 'Criterion 1', boxes: [] });
});

it('keeps what was typed when the style changes, but not levels of its own on Single-Point (Q3)', () => {
  const typed = withRow(blank, first.id, row => ({ ...row, words }));
  const own = withLevelNamed(typed, 4, 'Superior');
  expect(own.levels).toHaveLength(4);
  const single = withStyle(own, 'single_point');
  expect(single.levels).toBeNull();
  expect(rowAt(single, 0).words).toEqual(words);
});

it('moves words and boxes with their level (R1 to R3, R6)', async () => {
  await openMadeClasses({ id: 'sci8', fields: { levelOrder: 'asc' }, students: [] });
  const typed = withRow(blank, first.id, row => ({ ...withBox(row, 4), words }));
  const five = withLevel(toClassId('sci8'), typed, { k: 1, isAfter: false });
  expect(five.levels?.map(({ name }) => name)).toEqual([
    'New Level',
    'Emerging',
    'Developing',
    'Proficient',
    'Extending',
  ]);
  expect(rowAt(five, 0).words).toEqual({ 2: 'Few', 3: 'Some', 4: 'Most', 5: 'All' });
  expect(rowAt(five, 0).boxes[0]?.level).toBe(5);
  const back = withoutLevel(five, 5);
  expect(rowAt(back, 0).boxes).toEqual([]);
  expect(withLevelNamed(withLevelNamed(blank, 4, 'Top'), 4, 'Extending').levels).toBeNull();
});

it('says when new points move grades already given, and only on a row with scores (U3)', () => {
  const now = withRow(blank, first.id, row => withPoints(row, 4, '5'));
  expect(pointsNote(blank, now, { [first.id]: 3 })).toMatch(/^Top value changed for “Criterion 1” \(4 to 5 points\)\./);
  expect(pointsNote(blank, now, {})).toBe('');
});

it('asks before past grades move, and only then, and offers Undo only while every score is there', () => {
  const twoRows = withNewRow(blank);
  const words = withRow(twoRows, first.id, row => ({ ...row, words: { ...row.words, 3: 'Clear' } }));
  const heavier = withRow(twoRows, first.id, row => ({ ...row, weight: 2 }));
  expect([movesPast(twoRows, words, 5), movesPast(twoRows, heavier, 0), movesPast(twoRows, heavier, 5)]).toEqual([
    false,
    false,
    true,
  ]);
  const taller = withLevel(toClassId('sci8'), blank, { k: 4, isAfter: true });
  expect([movesPast(blank, taller, 5), movesPast(taller, withoutLevel(taller, 1), 5)]).toEqual([false, true]);
  const shorter = withoutRow(twoRows, first.id);
  expect(canTakeBack(twoRows, heavier, { [first.id]: 3 })).toBe(true);
  expect(canTakeBack(twoRows, shorter, { [first.id]: 3 })).toBe(false);
  expect(canTakeBack(twoRows, shorter, {})).toBe(true);
});

it('a level of its own counts only as a step between its neighbours, and says which (R4 R7)', () => {
  const six = sixPointRubric('');
  const shown = levelsOf(toClassId('sci8'), six).map(({ k, name, countsAs }) => [k, name, countsAs]);
  expect(shown.sort(([a], [b]) => Number(b) - Number(a))).toEqual([
    [6, 'Superior', 'Extending'],
    [5, 'Proficient', 'Proficient +'],
    [4, 'Competent', 'Proficient'],
    [3, 'Barely Adequate', 'Developing'],
    [2, 'Inadequate', 'Emerging +'],
    [1, 'Unacceptable', 'Emerging'],
  ]);
  expect(stepsFor(six, 3).map(({ name }) => name)).toEqual([
    'Developing −',
    'Developing',
    'Developing +',
    'Proficient −',
  ]);
  const moved = levelsOf(toClassId('sci8'), withStep(six, 3, '2:1')).find(({ k }) => k === 3);
  expect(moved?.countsAs).toBe('Developing +');
});
