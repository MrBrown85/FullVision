/**
 * A mark typed for one student has the new screens work out that student's cells again and nobody else's; every wider
 * change still has them work out the whole class (shared/data-heard.ts, data-api/changes.ts).
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { appScript } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { readAssessments } from '../data-api/assessments.ts';
import { markBlankCells } from '../data-api/blanks.ts';
import { keptForStudent, noteChoice } from '../data-api/changes.ts';
import { readCellShown } from '../data-api/grades.ts';
import { setLevel, setStatus } from '../data-api/marks.ts';
import { readOverall } from '../data-api/overall.ts';
import { readStudents } from '../data-api/students.ts';
import { typeLevel } from '../data-api/typed.ts';
import { undoLast } from '../data-api/undo.ts';
import { hearData } from '../shared/data-heard.ts';

const cid = 'sci8';
const wasDemo = window.isDemoMode;
const worked = vi.fn();
const read = keptForStudent((classId, studentId) => worked(studentId));
let students, piece, cell, heard;

/** Who the screens work out again after `change`. */
async function readAgain(change) {
  students.forEach(sid => read(cid, sid));
  worked.mockClear();
  heard = [];
  await change();
  students.forEach(sid => read(cid, sid));
  return worked.mock.calls.map(([sid]) => sid);
}

beforeAll(() => {
  runInThisContext(appScript('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
  window.isDemoMode = () => true;
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
  saveCourseConfig(cid, { ...getCourseConfig(cid), student_page_enabled: true, return_grades: 'on_return' });
  hearData((what, who) => what === 'data' && heard?.push(who));
  students = readStudents(cid, 'lastName').map(s => s.id);
  piece = readAssessments(cid).find(a => a.scoring === 'levels' && !a.onRubric && !a.together);
  const studentId = students.find(sid => !isScoreLocked(cid, sid, piece.id));
  cell = { classId: cid, studentId, assessmentId: piece.id };
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T17:05:00Z') });
  setLevel(cell, piece.rows[0].id, { level: 1, plusMinus: 0 });
});
afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
});

it('works out one student again after a typed mark', async () => {
  const others = students.filter(sid => sid !== cell.studentId);
  const seen = others.map(sid => [readCellShown(cid, sid, piece.id), readOverall(cid, sid)]);
  const was = [readCellShown(cid, cell.studentId, piece.id).text, readOverall(cid, cell.studentId).sortsBy];

  expect(await readAgain(() => typeLevel(cell, 4))).toEqual([cell.studentId]);
  expect(new Set(heard)).toEqual(new Set([cell.studentId]));
  expect(readCellShown(cid, cell.studentId, piece.id).text).not.toBe(was[0]);
  expect(readOverall(cid, cell.studentId).sortsBy).not.toBe(was[1]);
  others.forEach((sid, i) => {
    expect(readCellShown(cid, sid, piece.id)).toBe(seen[i][0]);
    expect(readOverall(cid, sid)).toBe(seen[i][1]);
  });
});

it('works out both when two students are marked before the next look', async () => {
  const [one, two] = students.filter(sid => !isScoreLocked(cid, sid, piece.id));
  const change = () => [one, two].forEach(studentId => setStatus({ ...cell, studentId }, 'late'));
  expect(await readAgain(change)).toEqual([one, two]);
  [one, two].forEach(studentId => setStatus({ ...cell, studentId }, null));
});

it.each([
  ['a change from another device', () => _persistLoadedField(cid, 'scores', structuredClone(getScores(cid)))],
  ['a refresh of the class', () => _invalidateAndRerender()],
  ['an undo', () => undoLast(cid)],
  ['a bulk mark', () => readAssessments(cid).some(({ id }) => markBlankCells(cid, id, students, 'excused') > 0)],
  ['a class switched to', () => switchActiveCourse(cid)],
  ['a term switched to', () => noteChoice()],
  ['a new setting of the class', () => saveCourseConfig(cid, { ...getCourseConfig(cid) })],
  [
    'the first mark in a new quarter hour, when a day may have ended',
    () => {
      vi.setSystemTime(new Date('2026-12-22T17:16:00Z'));
      typeLevel(cell, 3);
    },
  ],
])('works out the whole class again after %s', async (_, change) => {
  // With the student page off there are no drafts, whose rows are told of apart from the mark.
  saveCourseConfig(cid, { ...getCourseConfig(cid), student_page_enabled: false });
  typeLevel(cell, 2);
  expect(await readAgain(change)).toEqual(students);
});
