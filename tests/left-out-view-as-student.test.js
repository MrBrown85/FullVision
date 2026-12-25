/**
 * View as Student in the new app never shows a piece to a student left out of it (data-api/leftOut.ts), as their own page
 * doesn't. The rule is Colin's: "A student left out by Choose Students is fully left out: they don't see the work"
 * (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 3), and one who already has something on it keeps
 * it (Dec 24, with migrations/2026122402_left_out_students.sql). tests/db/left-out-routes.mjs asks the same of the server.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';
import { isLeftOut } from '../data-api/leftOut.ts';
import { StudentView } from '../shared/student-view.ts';

const CID = 'lo-class';
const [AVA, BEN] = ['lo-ava', 'lo-ben'];
// What Ben, left out of all of them, has on each.
const PIECES = ['nothing', 'half-sent', 'returned', 'missing', 'excused', 'sent', 'revising', 'quiz-sent'];
const work = (assessment_id, state) => ({
  id: `w-${assessment_id}`,
  assessment_id,
  enrollment_id: BEN,
  state,
  version: 1,
  sent_by: 'student',
  sent_at: '2026-10-06T17:00:00Z',
  files: [],
});
const keep = (name, value) => localStorage.setItem(`gb-${name}-${CID}`, JSON.stringify(value));

let wasDemo;
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  const about = { date: '2026-10-05', type: 'summative', weight: 1, tagIds: [], scoreMode: 'points', maxPoints: 10 };
  seedClass(CID, {
    students: [
      { id: AVA, firstName: 'Ava', lastName: 'Lee' },
      { id: BEN, firstName: 'Ben', lastName: 'Ray' },
    ],
    assessments: PIECES.map(id => ({ ...about, id, title: id, excludedStudents: [BEN] })),
    scores: { [BEN]: [{ id: 's1', assessmentId: 'returned', tagId: 'returned', score: 8, date: '2026-10-06' }] },
    gradeReturns: { returned: { [BEN]: { is_draft: false, returned_at: '2026-10-07T17:00:00Z' } } },
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    statuses: { [`${BEN}:missing`]: 'NS', [`${BEN}:excused`]: 'EXC' },
  });
  keep('student-work', {
    course: { send_work: true },
    submissions: [work('half-sent', 'sending'), work('sent', 'sent')],
  });
  keep('student-feedback', {
    revisions: {
      r1: { id: 'r1', assessment_id: 'revising', enrollment_id: BEN, state: 'open', created_at: '2026-10-07' },
    },
  });
  keep('quiz-tries', { 'quiz-sent': { [BEN]: { tries: [{ attempt_id: 't1', number: 1, sent_at: '2026-10-06' }] } } });
  StudentView.leaveOut(isLeftOut);
});
afterEach(() => {
  StudentView.leaveOut(() => false);
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

const seenBy = sid => StudentView.reply(CID, sid).assessments.map(({ id }) => id);

it('shows a student left out only what they have something on, and a chosen one everything', () => {
  expect(seenBy(BEN).sort()).toEqual(['missing', 'quiz-sent', 'returned', 'revising', 'sent']);
  expect(seenBy(AVA).sort()).toEqual([...PIECES].sort());
});
