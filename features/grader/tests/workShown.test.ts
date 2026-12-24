import { expect, it } from 'vitest';
import type { StudentWork } from '../../../data-api/studentWork.ts';
import type { GraderReads } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import { ana, cy, group, madeDoor, madePlace, UNKNOWN_ROWS } from './made.ts';

const madeStudentWork = (more: Partial<StudentWork> = {}): StudentWork => ({
  load: 'ready',
  sent: null,
  first: null,
  daysLate: 0,
  due: '',
  isOtherIn: false,
  takesOther: false,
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
  const shown = (is: ReturnType<GraderReads['whatIsIn']>, more: Parameters<typeof madeDoor>[0] = {}) =>
    readGrader(
      madePlace({ studentId: ana.id }),
      madeDoor({
        readGradeUnits: () => [group('Group 1', ana, cy)],
        whatIsIn: ({ studentId }) => (studentId === cy.id ? is : 'nothing'),
        ...more,
      }),
    )?.noWork;
  expect(shown('nothing')).toBe('Nothing handed in.');
  expect(shown('recording')).toMatch('Recordings aren’t here yet.');
  expect(shown('unknown')).toBe('');
  // Work that is here speaks for itself, and so does work that can't be graded here.
  expect(shown('nothing', { readStudentWork: () => madeStudentWork() })).toBe('');
  expect(shown('nothing', { ...UNKNOWN_ROWS })).toBe('');
});
