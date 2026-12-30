import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toAssessmentId, toChangeId } from '../../../data-api/ids.ts';
import type { GraderActs } from '../model/act.ts';
import {
  boxTicked,
  cellNow,
  commentLeft,
  levelPicked,
  markPicked,
  numberLeft,
  plusMinusPicked,
  rowCommentLeft,
  scoreLeft,
  shownAfter,
  statusPicked,
} from '../model/act.ts';
import { openOn } from '../model/queue.ts';
import { ana, ben, BOX, cell, cy, group, madeDoor, madeMark, madeMarked, madePlace, ROW, single, SIX } from './made.ts';

beforeEach(() => vi.useFakeTimers({ now: Date.parse('2026-12-23T09:00:00') }));
afterEach(() => vi.useRealTimers());

const taking = () => vi.fn(() => ({ saved: true }) as const);

const onLevel = (level: 1 | 2 | 3 | 4, plusMinus: -1 | 0 | 1 = 0): Partial<GraderActs> => ({
  readMark: () => madeMark({ levels: { [ROW]: { level, plusMinus } } }),
  readMarked: () => madeMarked({ keys: { [ROW]: level } }),
});

it('picks a level, and clears the one chosen, with Undo for five seconds (L27, U3)', () => {
  const giveRowLevel = taking();
  expect(levelPicked(cell, ROW, 3, madeDoor({ ...onLevel(2, 1), giveRowLevel }))).toBe(null);
  expect(giveRowLevel).toHaveBeenLastCalledWith(cell, ROW, { level: 3, plusMinus: 0 });
  const lastChange = vi.fn(() => toChangeId('change-1')).mockReturnValueOnce(toChangeId('change-0'));
  expect(levelPicked(cell, ROW, 2, madeDoor({ ...onLevel(2, 1), giveRowLevel, lastChange }))).toEqual({
    words: 'Score cleared',
    lasts: 5000,
    change: 'change-1',
  });
  expect(giveRowLevel).toHaveBeenLastCalledWith(cell, ROW, null);
});

it('says why a level wasn’t cleared, and offers no Undo (U3, M4)', () => {
  const giveRowLevel = () => ({ saved: false, why: 'locked' }) as const;
  expect(levelPicked(cell, ROW, 2, madeDoor({ ...onLevel(2), giveRowLevel }))).toEqual({
    words: 'Not saved. Take off Missing or Excused to change this score.',
    lasts: 6000,
    change: null,
  });
});

it('saves what a rubric’s own level counts as, and nothing for a key it has no level for (L15, T5)', () => {
  const giveRowLevel = taking();
  const door = madeDoor({ readMarking: () => SIX, giveRowLevel });
  levelPicked(cell, ROW, 5, door);
  expect(giveRowLevel).toHaveBeenLastCalledWith(cell, ROW, { level: 3, plusMinus: 1 });
  expect(levelPicked(cell, ROW, 1, door)).toBe(null);
  expect(giveRowLevel).toHaveBeenCalledOnce();
});

it('puts − or + on a level, takes it off when pressed again, and never on one that can’t have it (L28, L29)', () => {
  const giveRowLevel = taking();
  plusMinusPicked(cell, ROW, 1, madeDoor({ ...onLevel(3, -1), giveRowLevel }));
  expect(giveRowLevel).toHaveBeenLastCalledWith(cell, ROW, { level: 3, plusMinus: 1 });
  plusMinusPicked(cell, ROW, 1, madeDoor({ ...onLevel(3, 1), giveRowLevel }));
  expect(giveRowLevel).toHaveBeenLastCalledWith(cell, ROW, { level: 3, plusMinus: 0 });
  plusMinusPicked(cell, ROW, 1, madeDoor({ ...onLevel(4), giveRowLevel }));
  plusMinusPicked(cell, ROW, -1, madeDoor({ ...onLevel(1), giveRowLevel }));
  plusMinusPicked(cell, ROW, -1, madeDoor({ giveRowLevel }));
  expect(giveRowLevel).toHaveBeenCalledTimes(2);
});

it('takes off the mark or the status that is on, and counts a double press once (L25, M1)', () => {
  const [typeComplete, typeStatus] = [taking(), taking()];
  const readMark = () => madeMark({ complete: true, status: 'late' });
  const door = madeDoor({ readMark, typeComplete, typeStatus });
  markPicked(cell, true, door);
  markPicked(cell, false, door);
  expect(typeComplete.mock.calls).toEqual([
    [cell, null],
    [cell, false],
  ]);
  statusPicked(cell, 'late', door);
  statusPicked(cell, 'late', door);
  vi.advanceTimersByTime(300);
  statusPicked(cell, 'late', door);
  statusPicked(cell, 'missing', door);
  expect(typeStatus.mock.calls).toEqual([
    [cell, null],
    [cell, null],
    [cell, 'missing'],
  ]);
});

it('saves the Score box only when it has changed, and says why it can’t, naming the student (L37, L39, L40)', () => {
  const typePoints = taking();
  const readPoints = vi.fn<GraderActs['readPoints']>(() => ({ points: 7, problem: '' }));
  const door = madeDoor({ readPoints, typePoints, readMark: () => madeMark({ points: 7 }) });
  expect(scoreLeft(cell, '7', door)).toBe(null);
  expect(typePoints).not.toHaveBeenCalled();
  expect(readPoints).toHaveBeenLastCalledWith(cell, '7', 'Ben');
  scoreLeft(cell, '', { ...door, readPoints: () => ({ points: null, problem: '' }) });
  expect(typePoints).toHaveBeenCalledExactlyOnceWith(cell, null);
  const problem = 'Ben’s score can’t be over 20.';
  expect(scoreLeft(cell, '99', { ...door, readPoints: () => ({ points: 7, problem }) })).toEqual({
    words: problem,
    lasts: 6000,
    change: null,
  });
  scoreLeft(cell, '7', { ...door, readPoints, readGradeUnits: () => [group('Group 1', ana, ben)] });
  expect(readPoints).toHaveBeenLastCalledWith(cell, '7', 'Group 1');
});

it('saves a comment trimmed, and nothing when it was left as it was (N9)', () => {
  const typeComment = taking();
  const door = madeDoor({ typeComment, readMark: () => madeMark({ comment: 'Good.' }) });
  commentLeft(cell, ' Good. ', door);
  expect(typeComment).not.toHaveBeenCalled();
  commentLeft(cell, ' Better. ', door);
  expect(typeComment).toHaveBeenCalledExactlyOnceWith(cell, 'Better.');
});

it('saves a row’s comment trimmed, each box its own, and nothing when it was left as it was (N3, N5)', () => {
  const giveRowComment = taking();
  const comments = { [ROW]: { comment: 'Add dates.', wentBeyond: '', own: '' } };
  const door = madeDoor({ giveRowComment, readMarked: () => madeMarked({ comments }) });
  rowCommentLeft(cell, ROW, 'comment', ' Add dates. ', door);
  rowCommentLeft(cell, ROW, 'wentBeyond', '  ', door);
  expect(giveRowComment).not.toHaveBeenCalled();
  rowCommentLeft(cell, ROW, 'comment', ' ', door);
  rowCommentLeft(cell, ROW, 'wentBeyond', 'Two sources. ', door);
  expect(giveRowComment.mock.calls).toEqual([
    [cell, ROW, 'comment', ''],
    [cell, ROW, 'wentBeyond', 'Two sources.'],
  ]);
});

it('says why a save was refused, but leaves a full device to the sync dot (M4, U7)', () => {
  const refused = (why: 'locked' | 'no room' | 'not allowed') => {
    const answer = () => ({ saved: false, why }) as const;
    const door = madeDoor({ typeTick: answer, typeReading: answer });
    expect(numberLeft(cell, 'moy', 'orfWrc', '98', door)).toEqual(boxTicked(cell, ROW, BOX, true, door));
    return boxTicked(cell, ROW, BOX, true, door)?.words ?? '';
  };
  expect(refused('locked')).toBe('Not saved. Take off Missing or Excused to change this score.');
  expect(refused('not allowed')).toMatch(/not change it/);
  expect(refused('no room')).toBe('');
});

it('saves what was typed to the grade the page is on by then, and to nobody once that grade is gone', () => {
  const together = madeDoor({ readGradeUnits: () => [group('Group 1', ana, ben, cy)] });
  const place = openOn(madePlace({ studentId: ana.id }), ana.id, together);
  expect(cellNow(place, together)).toEqual({ ...cell, studentId: ana.id });
  // Ana is graded separately from another device while a comment for the group is half typed.
  const anaLeft = madeDoor({ readGradeUnits: () => [single(ana), group('Group 1', ben, cy)] });
  expect(cellNow(place, anaLeft)?.studentId).toBe(ben.id);
  // Cy is put in a pair while a comment for Cy alone is half typed: saved, it would be copied to Ana.
  const alone = openOn(madePlace({ studentId: cy.id }), cy.id, madeDoor());
  expect(cellNow(alone, madeDoor({ readGradeUnits: () => [group('Pair 1', cy, ana)] }))).toBe(null);
});

it('after an undo shows whose grade came back, and stays for a change to other work', () => {
  const place = madePlace({ studentId: ben.id });
  const back = { ...cell, studentId: ana.id, rowId: null };
  expect(shownAfter(place, { cell: back })).toBe(ana.id);
  expect(shownAfter(place, { cell: { ...back, assessmentId: toAssessmentId('quiz') } })).toBe(null);
  expect(shownAfter(place, { cell: null })).toBe(null);
  expect(shownAfter(place, null)).toBe(null);
});
