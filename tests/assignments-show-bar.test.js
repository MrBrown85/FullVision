/**
 * The Show bar on the Assignments page (teacher/assign-show.ts; Colin,
 * Nov 16): Submitted, To Grade and Not In each list only the assessments
 * they count, and inside each card only the students they count. They only
 * filter (Colin, Nov 17): "shouldn't open or close tabs or assignment tabs,
 * just filter out and in what's available". Every card keeps the open or
 * closed the teacher gave it, through every change and back to All. A
 * second click lets go and puts back the scroll.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { U, seedClass, clearClass, closePages } from './helpers/pin-save-paths.js';

const CID = U(1);
const LAB = U(31); // Students Send Photos: 0-4 sent (3 graded, 4 returned)
const TALK = U(32); // group work, one per group: 0-2 are a group; 0 and 5 sent
const QUIZ = U(33); // takes no work, nothing in
const Q = U(41);
const UNIT = U(61);
const IDS = Array.from({ length: 8 }, (_, i) => U(100 + i));
let wasDemo;
let wasStyle;

function sub(sid, aid) {
  const at = courseToday(CID) + 'T09:00:00Z';
  return {
    id: 'w' + sid.slice(-3) + aid.slice(-2),
    assessment_id: aid,
    enrollment_id: sid,
    version: 1,
    state: 'sent',
    sent_by: 'student',
    on_paper: false,
    note: null,
    sent_at: at,
    created_at: at,
    files: [
      { id: 'f' + sid.slice(-3) + aid.slice(-2), page: 1, path: 'p.jpg', thumb_path: 'p-t.jpg', sha256: sid + aid },
    ],
  };
}

function seed({ sendWork = true, unit = false } = {}) {
  seedClass(CID, {
    students: IDS.map((id, i) => ({ id, firstName: 'S' + i, lastName: 'L' + i })),
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask questions' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    modules: unit ? [{ id: UNIT, name: 'Unit 1', color: '#6366f1' }] : [],
    assessments: [
      { id: LAB, title: 'Lab', tagIds: [Q], date: '2026-10-20', moduleId: unit ? UNIT : undefined },
      { id: TALK, title: 'Talk', tagIds: [Q], date: '2026-10-21', collaboration: 'group', groups: [IDS.slice(0, 3)] },
      { id: QUIZ, title: 'Quiz', tagIds: [Q], date: '2026-10-22' },
    ],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  saveDemoStudentWork(CID, {
    course: { send_work: sendWork },
    assessments: [
      { id: LAB, students_send: 'photos' },
      { id: TALK, students_send: 'photos', group_work: 'group' },
    ],
    submissions: [...IDS.slice(0, 5).map(sid => sub(sid, LAB)), sub(IDS[0], TALK), sub(IDS[5], TALK)],
  });
  Grader.setLevel(CID, IDS[3], LAB, Q, 3, 0);
  Grader.setLevel(CID, IDS[4], LAB, Q, 2, 0);
  Grader.returnGrades(CID, LAB, [IDS[4]]);
}

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  wasStyle = globalThis.getComputedStyle;
  localStorage.clear();
});
afterEach(() => {
  closePages();
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  globalThis.getComputedStyle = wasStyle;
});

describe('GraderWork.workInIds', () => {
  it("lists the students whose work is in, graded or not, and a group-mate's work counts", () => {
    seed();
    expect(GraderWork.workInIds(CID, LAB, IDS)).toEqual(IDS.slice(0, 5));
    expect(GraderWork.workInIds(CID, TALK, IDS)).toEqual([IDS[0], IDS[1], IDS[2], IDS[5]]);
    expect(GraderWork.workInIds(CID, QUIZ, IDS)).toEqual([]);
    // A group member labelled Missing is left out, as To Grade leaves them.
    setAssignmentStatus(CID, IDS[2], TALK, 'NS');
    expect(GraderWork.workInIds(CID, TALK, IDS)).toEqual([IDS[0], IDS[1], IDS[5]]);
  });
});
