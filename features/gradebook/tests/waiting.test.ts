import { expect, it } from 'vitest';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { kindsWaiting, nextShow, onlyWaiting, showChoices, showNow } from '../model/waiting.ts';
import { madeAssessment, madeStudent } from './made.ts';

const [mia, teddy] = [madeStudent('mia'), madeStudent('teddy')];
const [lab, quiz] = [madeAssessment('lab'), madeAssessment('quiz')];
const count = (total: number, students: string[], assessments: string[]) => ({
  total,
  students: students.map(toStudentId),
  assessments: assessments.map(toAssessmentId),
});
const WAITING: Waiting = { toGrade: count(1, ['mia', 'teddy'], ['lab']), toReturn: count(0, [], []), questions: null };
const NONE: Waiting = { toGrade: null, toReturn: null, questions: null };

it('offers All and only what has something waiting', () => {
  expect(showChoices(WAITING, 'all').map(({ name, count: n }) => [name, n])).toEqual([
    ['All', null],
    ['To Grade', 1],
  ]);
  expect(showChoices(NONE, 'all')).toEqual([]);
});

it('says what a press will do, and what it did', () => {
  const tip = (now: 'all' | 'toGrade') => showChoices(WAITING, now)[1]?.tip;
  expect(tip('all')).toBe('Show only the students and assessments with work waiting to grade.');
  expect(tip('toGrade')).toBe('Showing only the work waiting to grade. Click to show everything.');
});

it('lets one choice go for another, and lets it go on a second press', () => {
  expect(nextShow('all', 'toGrade')).toBe('toGrade');
  expect(nextShow('toGrade', 'questions')).toBe('questions');
  expect(nextShow('toGrade', 'toGrade')).toBe('all');
});

it('goes back to All once nothing of the kind is left', () => {
  expect(showNow(WAITING, 'toGrade')).toBe('toGrade');
  expect(showNow(WAITING, 'toReturn')).toBe('all');
  expect(showNow(NONE, 'toGrade')).toBe('all');
});

it('leaves only the students and assessments waiting', () => {
  const one: Waiting = { ...NONE, toGrade: count(1, ['mia'], ['quiz']) };
  expect(onlyWaiting(one, 'toGrade', [mia, teddy], [lab, quiz])).toEqual({ students: [mia], assessments: [quiz] });
  expect(onlyWaiting(one, 'all', [mia, teddy], [lab, quiz])).toEqual({
    students: [mia, teddy],
    assessments: [lab, quiz],
  });
});

it('names the kinds of work one student has waiting', () => {
  expect(kindsWaiting(WAITING, toStudentId('mia'))).toEqual(['toGrade']);
  expect(kindsWaiting(WAITING, toStudentId('sam'))).toEqual([]);
});
