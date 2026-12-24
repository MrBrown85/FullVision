import { expect, it } from 'vitest';
import type { StudentWork } from '../../../data-api/studentWork.ts';
import { readGrader } from '../model/grader.ts';
import { ana, madeDoor, madePlace, UNKNOWN_ROWS } from './made.ts';

const madeStudentWork = (more: Partial<StudentWork> = {}): StudentWork => ({
  load: 'ready',
  sent: null,
  first: null,
  daysLate: 0,
  due: '',
  hasRecording: false,
  takesRecording: false,
  isTogether: false,
  ...more,
});

it('says in the grading that work didn’t load, where it has no side', () => {
  const shown = (more: Parameters<typeof madeDoor>[0]) => readGrader(madePlace(), madeDoor(more))?.workFailed;
  expect(shown({ didWorkFail: () => true })).toBe('Work Didn’t Load');
  expect(shown({})).toBe('');
  expect(shown({ didWorkFail: () => true, readStudentWork: () => madeStudentWork({ load: 'failed' }) })).toBe('');
});

it('says nothing was handed in where the page kept room for work, once that is known', () => {
  const shown = (isListHere: boolean, more: Parameters<typeof madeDoor>[0] = {}) =>
    readGrader(madePlace({ studentId: ana.id }), madeDoor({ isListHere: () => isListHere, ...more }))?.noWork;
  expect(shown(true)).toBe('Nothing handed in.');
  expect(shown(false)).toBe('');
  // Work that is here speaks for itself, and so does work that can't be graded here.
  expect(shown(true, { readStudentWork: () => madeStudentWork() })).toBe('');
  expect(shown(true, { ...UNKNOWN_ROWS })).toBe('');
});
