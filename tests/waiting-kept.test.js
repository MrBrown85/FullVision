/**
 * What waits in a class (data-api/waiting.ts) is worked out once and kept until the class changes. Demo Mode's class, read,
 * changed and read again: an answer kept past a change is a wrong mark on screen.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { appScript } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { readAssessments } from '../data-api/assessments.ts';
import { setLevel } from '../data-api/marks.ts';
import { returnGrades } from '../data-api/returns.ts';
import { readStudents } from '../data-api/students.ts';
import { readCellWaiting, readWaiting } from '../data-api/waiting.ts';

const cid = 'sci8';
const wasDemo = window.isDemoMode;

beforeAll(() => {
  runInThisContext(appScript('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
  window.isDemoMode = () => true;
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
  saveCourseConfig(cid, { ...getCourseConfig(cid), student_page_enabled: true, return_grades: 'on_return' });
  setCourseSendWork(cid, { send_work: true });
});
afterAll(() => (window.isDemoMode = wasDemo));

it('reads again when work is handed in, graded and returned', async () => {
  const students = readStudents(cid, 'lastName').map(s => s.id);
  const pieces = readAssessments(cid);
  const ids = pieces.map(a => a.id);
  const isFree = (a, sid) =>
    !isScoreLocked(cid, sid, a.id) &&
    !getStudentSubmission(cid, sid, a.id) &&
    !getScores(cid)[sid]?.some(e => e.assessmentId === a.id);
  const takesWork = a => getAssessmentStudentWork(cid, a.id).students_send !== 'nothing';
  const piece = pieces.find(a => takesWork(a) && students.some(sid => isFree(a, sid)));
  const student = students.find(sid => isFree(piece, sid));

  const read = () => {
    const { toGrade, toReturn } = readWaiting(cid, students, ids);
    const cell = readCellWaiting(cid, student, piece.id);
    return { toGrade: toGrade.total, toReturn: toReturn.total, cell: [cell.toGrade, cell.draft, cell.cameIn?.how] };
  };
  const before = read();
  expect(before.cell).toEqual([false, false, undefined]);

  await markStudentWorkOnPaper(cid, piece.id, [student]);
  _invalidateAndRerender(); // as work that comes in from the server says so
  expect(read()).toEqual({ ...before, toGrade: before.toGrade + 1, cell: [true, false, 'paper'] });

  setLevel({ classId: cid, studentId: student, assessmentId: piece.id }, piece.rows[0].id, { level: 3, plusMinus: 0 });
  expect(read()).toEqual({ ...before, toReturn: before.toReturn + 1, cell: [false, true, 'paper'] });

  returnGrades(cid, piece.id, [student]);
  expect(read()).toEqual({ ...before, cell: [false, false, 'paper'] });
});
