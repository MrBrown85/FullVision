import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readBlocks } from '../../../data-api/blocks.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { setPoints } from '../../../data-api/marks.ts';
import { takeBackGrades } from '../../../data-api/returns.ts';
import { undoChange } from '../../../data-api/undo.ts';
import {
  askTakeBack,
  blockReturned,
  cardReturned,
  readCardReturn,
  readOneReturn,
  takenBack,
} from '../model/returning.ts';
import { openMade } from './made.ts';

const quiz = toAssessmentId('points');
const avery = toStudentId('s1');
let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
  vi.useFakeTimers();
  setPoints({ classId, assessmentId: quiz, studentId: avery }, 8);
  setPoints({ classId, assessmentId: quiz, studentId: toStudentId('s2') }, 6);
});
afterAll(() => void vi.useRealTimers());
const standsOf = (studentId = avery) => readOneReturn(classId, quiz, studentId)?.words;

it('a block’s Return goes after six seconds, and not at all once undone (H12 H14)', () => {
  const block = readBlocks(classId, quiz).find(({ studentId }) => studentId === avery);
  if (!block) throw new Error('No block.');
  const told = blockReturned(classId, quiz, block, 'Avery');
  expect(told).toMatchObject({ words: 'Returning to Avery', lasts: 6000 });
  if (told?.change) undoChange(told.change);
  vi.advanceTimersByTime(7000);
  expect(standsOf()).toBe('Saved. Not returned yet.');
  blockReturned(classId, quiz, block, 'Avery');
  vi.advanceTimersByTime(5900);
  expect(standsOf()).toBe('Saved. Not returned yet.');
  vi.advanceTimersByTime(200);
  expect(standsOf()).toMatch(/^Returned/);
});

it('a Return still waiting goes when another is pressed, so neither grade stays back (H13)', () => {
  takenBack(classId, quiz);
  const [first, second] = readBlocks(classId, quiz);
  if (!first || !second) throw new Error('No blocks.');
  blockReturned(classId, quiz, first, 'Avery');
  blockReturned(classId, quiz, second, 'Blake');
  expect(standsOf()).toMatch(/^Returned/);
  expect(standsOf(second.studentId)).toBe('Saved. Not returned yet.');
  vi.advanceTimersByTime(6100);
  expect(standsOf(second.studentId)).toMatch(/^Returned/);
  takeBackGrades(classId, quiz, [second.studentId]);
});

it('a card’s Return names who still waits, and Take Back names who has theirs (H5 H6 E18)', () => {
  expect(readCardReturn(classId, quiz)?.label).toBe('Return 1 Graded');
  expect(readCardReturn(classId, quiz)?.question.message).toContain('Blake');
  cardReturned(classId, quiz);
  expect(readCardReturn(classId, quiz)).toBeNull();
  expect(askTakeBack(classId, quiz)).toMatchObject({ title: 'Take Back 2 Grades?', isDanger: true });
  takenBack(classId, quiz);
  expect(readCardReturn(classId, quiz)?.label).toBe('Return 2 Graded');
});
