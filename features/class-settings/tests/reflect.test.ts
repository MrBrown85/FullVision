import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import { closingProblem, notAnsweredSaid } from '../model/reflect.ts';

const students = Array.from({ length: 9 }, (_, at): PageStudent => {
  const [firstName, lastName] = [`S${at}`, 'Osei'];
  const said = { sent: 0, late: 0, questions: [], reflections: null };
  const id = toStudentId(firstName);
  return { ...said, id, firstName, lastName, name: firstName, grade: 'class', seesGrade: false, isPaused: false };
});
const reflection = (answered: readonly string[]): Reflection => ({
  id: 'r',
  kind: 'custom',
  title: '',
  about: '',
  report: null,
  grade: null,
  state: 'open',
  stateWords: '',
  untilWords: '',
  closes: '',
  questions: [],
  familyWords: '',
  answered: answered.map(toStudentId),
  hasAnswers: answered.length > 0,
  checkIn: null,
});

it('names six who have not answered, then how many more (L8)', () => {
  expect(notAnsweredSaid(reflection(['S0']), students)).toBe('S1 O., S2 O., S3 O., S4 O., S5 O., S6 O. and 2 more');
  expect(notAnsweredSaid(reflection([]), students)).toBe('All 9 students');
});

it('refuses a closing date gone by, and none is fine (L9)', () => {
  expect(closingProblem('2026-10-01', '2026-10-02')).not.toBe('');
  expect(closingProblem('', '2026-10-02')).toBe('');
});
