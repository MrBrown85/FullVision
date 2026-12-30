/**
 * S12-F2: grading group work (the board "Teacher: Grading Group Work").
 * On a One per Group piece one member sends for the group: the grader shows
 * the group's work on one pane, Students in This Group and Change One
 * Student, and the one counting function (GraderWork.workCounts) counts a
 * group once. The plan's test: To Grade 4 means four groups; a member
 * graded separately returns on their own; a missing or excused member is
 * left out, as today.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, closePages } from './helpers/pin-save-paths.js';

const CID = U(1);
const PIECE = U(31);
const Q = U(41);
// Twelve students in four groups of three; the first of each sends.
const S = Array.from({ length: 12 }, (_, i) => U(101 + i));
const GROUPS = [S.slice(0, 3), S.slice(3, 6), S.slice(6, 9), S.slice(9, 12)];
const NAMES = ['Priya', 'Ava', 'Leo', 'Bea', 'Cal', 'Dee', 'Eli', 'Fay', 'Gus', 'Hal', 'Ida', 'Jo'];
let wasDemo;

function seed({ groupWork = 'group', sendWork = true } = {}) {
  seedClass(CID, {
    students: S.map((id, i) => ({ id, firstName: NAMES[i], lastName: String.fromCharCode(65 + i) + 'son' })),
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Manor', tags: [{ id: Q, label: 'Manor Layout', text: 'Lay it out' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [
      { id: PIECE, title: 'Manor', tagIds: [Q], date: '2026-11-03', collaboration: 'group', groups: GROUPS },
    ],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  saveDemoStudentWork(CID, {
    course: { send_work: sendWork },
    assessments: [{ id: PIECE, students_send: 'photos', group_work: groupWork }],
    submissions: GROUPS.map((g, i) => ({
      id: 'w' + i,
      assessment_id: PIECE,
      enrollment_id: g[0],
      version: 1,
      state: 'sent',
      sent_by: 'student',
      sent_at: '2026-11-03T18:0' + i + ':00Z',
      note: i === 0 ? 'Leo drew the cottages.' : null,
      files: [1, 2].map(n => ({ id: 'g' + i + 'p' + n, page: n, path: 'lab-p' + n + '.jpg', sha256: 'h' + i + n })),
    })),
  });
}

beforeEach(() => {
  // Work sent Nov 3, 2026 reads without its year inside that school year;
  // the clock is set there. The test failed on the real clock from Aug 1, 2027.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T19:00:00Z'));
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
});
afterEach(() => {
  closePages();
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  vi.useRealTimers();
});

describe('the one count', () => {
  it('To Grade 4 means four groups', () => {
    seed();
    const c = GraderWork.workCounts(CID, PIECE);
    expect([c.tograde, c.groups, c.notin]).toEqual([4, 4, 0]);
    // Every member is to grade: none who sent nothing is Not In.
    expect(c.ids.tograde.length).toBe(12);
    expect(GraderWork.classWorkCounts(CID).tograde).toBe(4);
  });

  it('on Each Student the members who sent nothing are Not In, as before', () => {
    seed({ groupWork: 'each' });
    const c = GraderWork.workCounts(CID, PIECE);
    expect(c.ids.notin.length).toBe(8);
  });

  it('a member graded separately counts and returns on their own', () => {
    seed();
    Grader.gradeSeparately(CID, PIECE, S[2]);
    expect(GraderWork.workCounts(CID, PIECE).tograde).toBe(5);
    Grader.setLevel(CID, S[2], PIECE, Q, 2);
    let c = GraderWork.workCounts(CID, PIECE);
    expect([c.tograde, c.toreturn]).toEqual([4, 1]);
    expect(c.ids.toreturn).toEqual([S[2]]);
    Grader.returnGrades(CID, PIECE, [S[2]]);
    c = GraderWork.workCounts(CID, PIECE);
    expect([c.tograde, c.toreturn, c.returned]).toEqual([4, 0, 1]);
    expect(c.ids.returned).toEqual([S[2]]);
  });

  it('a member marked Missing or Excused is left out; the group still counts once', () => {
    seed();
    Grader.setStatus(CID, S[1], PIECE, 'NS');
    Grader.setStatus(CID, S[4], PIECE, 'EXC');
    const c = GraderWork.workCounts(CID, PIECE);
    expect([c.tograde, c.notin]).toEqual([4, 0]);
    expect(c.ids.tograde).not.toContain(S[1]);
    expect(c.ids.tograde).not.toContain(S[4]);
  });

  it('the group’s own pages are not "the same photo" as a group-mate’s', () => {
    seed();
    expect(GraderWork.samePhotoAs(CID, PIECE, S[1])).toEqual([]);
  });
});
