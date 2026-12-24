/**
 * Whose questions a class's Dashboard shows (J1, J7): its own first, then those of the teacher's other classes, each
 * with its own class's name (docs/decisions/2026-12-23-how-the-other-pages-work.md, "The Dashboard", 3). None comes from
 * an archived class, or one with Reflect on Feedback off.
 */
import { CID, useDemoClass } from './helpers/demo-class.js';
import { afterEach, expect, it } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readToGradeView } from '../features/dashboard/model/inbox.ts';

useDemoClass();
const OTHER = 'art9';
afterEach(() => {
  _clearCourseLocalState(OTHER);
  delete COURSES[OTHER];
});

/** One question, asked in `cid` by a student of its own, and nothing else asked there. */
function ask(cid, student, piece, question) {
  const row = { id: 'q-' + cid, assessment_id: piece, enrollment_id: student, question, makes_sense: 'not_sure' };
  const reflections = { [piece]: { [student]: { ...row, answer: null, sent_at: '2026-12-01T18:00:00Z' } } };
  localStorage.setItem('gb-student-feedback-' + cid, JSON.stringify({ reflections }));
}

/** What the page shows of each question. */
const shown = cid => {
  noteChoice();
  return readToGradeView(cid, '0').questions.map(q => [q.classId, q.className, q.student, q.title, q.words]);
};

it('shows a class its own questions first, and another class’s only under that class’s name (J1 J7)', () => {
  COURSES[OTHER] = { id: OTHER, name: 'Art 9', gradingSystem: 'proficiency' };
  saveStudents(OTHER, [{ id: 'zed', firstName: 'Zed', lastName: 'Zane', designations: [] }]);
  saveAssessments(OTHER, [{ id: 'pot', title: 'Clay Pot', date: '2026-11-20', scoreMode: 'proficiency', tagIds: [] }]);
  setStudentPageSwitch(OTHER, true, 'on_return');
  const reflect = (cid, isOn) => saveCourseConfig(cid, { ...getCourseConfig(cid), reflect_on_feedback: isOn });
  for (const cid of [CID, OTHER]) reflect(cid, true);
  ask(CID, 'st3', 'sci8a4', 'What is a phase change?');
  ask(OTHER, 'zed', 'pot', 'Why did it crack?');

  const science = [
    ...[CID, expect.stringContaining('Science 8')],
    ...[displayName(getStudents(CID).find(({ id }) => id === 'st3')), 'KMT & States of Matter Lab'],
    'What is a phase change?',
  ];
  const art = [OTHER, 'Art 9', 'Zed Zane', 'Clay Pot', 'Why did it crack?'];
  expect(shown(CID)).toEqual([science, art]);
  expect(shown(OTHER)).toEqual([art, science]);

  reflect(OTHER, false);
  expect(shown(CID)).toEqual([science]);
  reflect(OTHER, true);
  COURSES[OTHER].archived = true;
  expect(shown(CID)).toEqual([science]);
});
