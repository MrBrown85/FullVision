/**
 * Three ways the rebuilt app lost or hid a teacher's work, each run through the page rules and the real data layer: an
 * Undo offered for a Clear Score that cleared nothing, a Return hidden by a Take Back still waiting, and an observation
 * refused once its student or its work had the server's id.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readClassObservations } from '../data-api/classObservations.ts';
import { readCellShown } from '../data-api/grades.ts';
import { setPoints } from '../data-api/marks.ts';
import { isTakingBack, returnGrades } from '../data-api/returns.ts';
import { typeLevel, typePoints } from '../data-api/typed.ts';
import { toldBack } from '../features/gradebook/model/act.ts';
import { cellChose, cellMenuAt, returnConfirmed } from '../features/gradebook/model/menuActs.ts';
import { draftAdded, keyOf, openDraft } from '../features/observations/model/draft.ts';

const FIELDS = ['learningMaps', 'rubrics', 'rubricChecks', 'categories', 'students', 'assessments', 'statuses'];
let count = 0;
let cid;

beforeEach(() => {
  vi.useFakeTimers();
  cid = 'lost' + count++;
  const tag = id => ({ id: 'sec' + id, subject: 'SUB', name: id, tags: [{ id, code: id, label: id }] });
  const made = {
    learningMaps: { subjects: [{ id: 'SUB', name: 'Science' }], sections: ['T1', 'T2'].map(tag) },
    rubrics: [],
    rubricChecks: {},
    categories: [],
    students: ['s0', 's1'].map(id => ({ id, firstName: 'Kid', lastName: id })),
    assessments: [
      { id: 'essay', title: 'Essay', scoreMode: 'proficiency', tagIds: ['T1'], date: '2026-10-01' },
      { id: 'quiz', title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: ['T1'], date: '2026-10-02' },
    ],
    statuses: {},
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    scores: {},
  };
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem: 'proficiency' };
  for (const field of [...FIELDS, 'courseConfigs', 'scores']) {
    _cache[field][cid] = made[field];
    _saveCourseField(field, cid, made[field]);
  }
});
afterEach(() => {
  vi.useRealTimers();
  _clearCourseLocalState(cid);
  delete COURSES[cid];
  window._idRekeys = {}; // the next class has the same made-up ids
});

const cell = (assessmentId, studentId = 's0') => ({ classId: cid, studentId, assessmentId });
/** The work measures another competency now, as Edit Assessment Details saves it. */
const measures = (id, tagIds) =>
  saveAssessments(
    cid,
    getAssessments(cid).map(piece => (piece.id === id ? { ...piece, tagIds } : piece)),
  );
const clearLine = at => cellMenuAt(at)[0].find(({ id }) => id === 'clear');

it('Clear Score on a dash offers no Undo, so another student’s mark stays', () => {
  typeLevel(cell('essay'), 3);
  measures('essay', ['T2']);
  expect(readCellShown(cid, 's0', 'essay').kind).toBe('none');
  typePoints(cell('quiz', 's1'), 7);
  const { told } = cellChose(cell('essay'), 'clear');
  if (told) toldBack(told);
  expect(getPointsScore(cid, 's1', 'quiz')).toBe(7);
  expect(told).toBeNull();
});

it('Clear Score is grey on a dash that hides a level on a competency the work no longer has', () => {
  typeLevel(cell('essay'), 3);
  expect(clearLine(cell('essay')).off).toBe('');
  measures('essay', ['T2']);
  expect(clearLine(cell('essay')).off).toBe('There is no score to clear.');
});

it('Clear Score that leaves the score there says nothing, and offers no Undo of what was done before', () => {
  typePoints(cell('quiz'), 7);
  measures('quiz', ['T2']);
  // As on today's page, points given under the old competency still show, and Clear Score does not reach them.
  expect(clearLine(cell('quiz')).off).toBe('');
  expect(cellChose(cell('quiz'), 'clear').told).toBeNull();
  expect(getPointsScore(cid, 's0', 'quiz')).toBe(7);
});

it('Clear Score that clears one offers that one back, whatever was done before it', () => {
  typePoints(cell('quiz', 's1'), 7);
  typeLevel(cell('essay'), 3);
  const { told } = cellChose(cell('essay'), 'clear');
  expect(told.words).toBe('Score cleared for Kid s0');
  expect(readCellShown(cid, 's0', 'essay').kind).toBe('none');
  toldBack(told);
  expect(readCellShown(cid, 's0', 'essay').level).toBe(3);
  expect(getPointsScore(cid, 's1', 'quiz')).toBe(7);
});

const stateOf = sid => GradeState.stateOf(cid, sid, 'quiz');

it('a grade returned while its Take Back waits stays returned', () => {
  setPoints(cell('quiz'), 5);
  returnGrades(cid, 'quiz', ['s0']);
  cellChose(cell('quiz'), 'takeBack');
  setPoints(cell('quiz'), 9);
  returnConfirmed({ classId: cid, assessmentId: 'quiz', shown: ['s0', 's1'] });
  expect(isTakingBack(cid, 'quiz', 's0')).toBe(false);
  vi.advanceTimersByTime(7000);
  expect(stateOf('s0')).toBe(GradeState.RETURNED);
});

it('a Return of someone else’s grade leaves a waiting Take Back to finish', () => {
  setPoints(cell('quiz'), 5);
  returnGrades(cid, 'quiz', ['s0']);
  cellChose(cell('quiz'), 'takeBack');
  setPoints(cell('quiz', 's1'), 6);
  returnConfirmed({ classId: cid, assessmentId: 'quiz', shown: ['s0', 's1'] });
  vi.advanceTimersByTime(7000);
  expect([stateOf('s0'), stateOf('s1')]).toEqual([GradeState.DRAFT, GradeState.RETURNED]);
});

it.each([
  ['its student', 'student', 's0'],
  ['its assessment', 'assessment', 'quiz'],
])('adds an observation when %s got the server’s id while the box was open', (_, kind, id) => {
  const about = { classId: cid, studentIds: ['s0', 's1'], workId: 'quiz', canChange: true };
  const draft = { ...openDraft(about, null), text: 'Helped a friend !concern' };
  _rekey(cid, kind, id, 'server-' + id);
  const sent = draftAdded(draft, []);
  expect(sent.added).toBe('added');
  const [first, work] = kind === 'student' ? ['server-s0', 'quiz'] : ['s0', 'server-quiz'];
  expect(sent.toFlag.map(student => student.id)).toEqual([first, 's1']);
  expect(
    readClassObservations(cid)
      .map(each => each.studentId)
      .toSorted(),
  ).toEqual([first, 's1'].toSorted());
  expect(getQuickObs(cid)[first][0].assignmentContext.assessmentId).toBe(work);
});

it('finds a half-written observation again after its student got the server’s id', () => {
  const about = { classId: cid, studentIds: ['s0'], workId: null, canChange: false };
  const kept = { ...openDraft(about, null), text: 'Helped' };
  _rekey(cid, 'student', 's0', 'server-s0');
  const now = { ...about, studentIds: ['server-s0'] };
  expect(keyOf(about)).toBe(keyOf(now));
  expect(openDraft(now, kept)).toMatchObject({ text: 'Helped', studentIds: ['server-s0'] });
});
