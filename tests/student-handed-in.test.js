/**
 * "43 of 51 handed in" on the new Student page (data-api/studentPieces.ts): work students send, or a quiz, that nothing
 * has come in for is not counted as in, though nobody has marked it Missing. Sample class; View as Student says Not
 * Handed In Yet of the same work.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { clearClass } from './helpers/pin-save-paths.js';
import { noteChoice } from '../data-api/changes.ts';
import { toAssessmentId, toClassId, toStudentId } from '../data-api/ids.ts';
import { setStatus } from '../data-api/marks.ts';
import { readQuiz } from '../data-api/quizzes.ts';
import { markOnPaper } from '../data-api/rollCall.ts';
import { readOutlook, readPieces } from '../data-api/studentPieces.ts';

const classId = toClassId('sci8');
const ines = toStudentId('st11');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
});
afterEach(() => {
  vi.useRealTimers();
  clearClass('sci8');
  localStorage.clear();
});

it('leaves out work and quizzes nothing has come in for, until it is in or marked Missing', async () => {
  loadDemoClass({ quizzes: true });
  applyDemoStudentPage();
  noteChoice();
  const pieces = readPieces(classId, ines);
  const work = pieces.find(({ title }) => title === 'Plate Boundaries Explainer');
  const quizzes = pieces.filter(({ id, isScored }) => {
    const own = readQuiz(classId, toAssessmentId(id))?.students.find(student => student.id === ines);
    return !isScored && own?.tries.length === 0;
  });
  expect(quizzes.length).toBeGreaterThan(0);
  const { assigned, handedIn } = readOutlook(classId, ines);
  expect(handedIn).toBe(assigned - quizzes.length - 1);

  setStatus({ classId, assessmentId: work.id, studentId: ines }, 'missing');
  expect(readOutlook(classId, ines)).toMatchObject({ missing: 1, handedIn });
  setStatus({ classId, assessmentId: work.id, studentId: ines }, null);
  await markOnPaper(classId, work.id, ines);
  expect(readOutlook(classId, ines)).toMatchObject({ missing: 0, handedIn: handedIn + 1 });
});
