/**
 * Revisions on the teacher's desktop (S11-F1, S11-F3; the boards "Teacher:
 * Return for Revision" and "Teacher: Grading a Revision, Both Versions"),
 * and what the one grader makes of them (shared/grader.ts).
 *
 * 1. The counts: a revision sent in is To Grade again, one being graded is
 *    To Return, one asked for and not in is neither (it went back: Returned).
 * 2. Return N Graded and Return leave out work out for revision until the
 *    revision is graded. The grade is always kept: Hide is not offered
 *    (Colin, Nov 11: "Take hide out and we'll work on it later.").
 * 3. The grader: Return for Revision and its sheet, the Revising row and
 *    Take Back, the revision's work line, New and First, the Revision card,
 *    "Was Developing + on the Oct 30 version", and Before and After with
 *    the board's worked example, 2.7 · 67% before and 3.0 · 75% after.
 * 4. Off (Send Work off, or signed in): nothing new shows and nothing new
 *    is written.
 *
 * Demo Mode's data layer does the work (shared/data.ts, "Revisions"); these
 * tests go through it, never a stand-in.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, closePages } from './helpers/pin-save-paths.js';

const CID = U(1);
const PIECE = U(31); // 2.6 The Conscription Crisis
const SUPPORT = U(41); // Support and Opposition
const LETTER = U(42); // Letter to the Editor
const JORDAN = U(100);
const HANNAH = U(101);
const FIX = 'Add a third reason from Bourassa to the letter.';
const NOTE = 'I added how conscription split families in Quebec as the third reason.';
const PAGES = [{ path: 'revised-letter-1.jpg', thumb_path: 'revised-letter-1-thumb.jpg' }];
let wasDemo;
let n = 0;
const k = () => 'key-' + ++n;

function seed({ holds = true, sendWork = true } = {}) {
  seedClass(CID, {
    students: [
      { id: JORDAN, firstName: 'Jordan', lastName: 'Reyes' },
      { id: HANNAH, firstName: 'Hannah', lastName: 'Berg' },
    ],
    learningMaps: {
      subjects: [],
      sections: [
        {
          id: U(51),
          name: 'Conscription',
          tags: [
            { id: SUPPORT, label: 'Support and Opposition', text: 'Explain who supported and opposed it' },
            { id: LETTER, label: 'Letter to the Editor', text: 'Argue a position with reasons' },
          ],
        },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [
      {
        id: PIECE,
        title: '2.6 The Conscription Crisis',
        tagIds: [SUPPORT, LETTER],
        date: '2026-10-20',
        dueDate: '2026-10-30',
      },
    ],
    courseConfigs: holds ? { student_page_enabled: true, return_grades: 'on_return' } : { student_page_enabled: true },
  });
  COURSES[CID].gradingSystem = 'both';
  saveDemoStudentWork(CID, {
    course: { send_work: sendWork },
    assessments: [{ id: PIECE, students_send: 'photos' }],
    submissions: [
      {
        id: 'sub-jordan-v1',
        assessment_id: PIECE,
        enrollment_id: JORDAN,
        version: 1,
        state: 'sent',
        sent_by: 'student',
        on_paper: false,
        is_late: false,
        note: 'I wasn’t sure if my headline counted as a reason.',
        sent_at: '2026-10-30T18:00:00.000Z',
        created_at: '2026-10-30T17:58:00.000Z',
        files: [{ id: 'f1', page: 1, path: 'letter-1.jpg', thumb_path: 'letter-1-thumb.jpg' }],
      },
    ],
  });
}

const at = iso => vi.setSystemTime(new Date(iso));
// Jordan's first version, graded and returned: Developing + and Proficient, 2.7 · 67%.
function gradeFirstVersion() {
  at('2026-11-01T18:00:00.000Z');
  Grader.setLevel(CID, JORDAN, PIECE, SUPPORT, 3, 0);
  Grader.setLevel(CID, JORDAN, PIECE, LETTER, 2, 1);
  Grader.setLevel(CID, HANNAH, PIECE, SUPPORT, 4, 0);
  Grader.setLevel(CID, HANNAH, PIECE, LETTER, 3, 0);
  Grader.returnGrades(CID, PIECE, [JORDAN, HANNAH]);
}
function ask(more = {}) {
  at('2026-11-02T18:00:00.000Z');
  return Grader.returnForRevision(
    CID,
    JORDAN,
    PIECE,
    { what_to_fix: FIX, revise_by: '2026-11-10', criterion_ids: [], ...more },
    k(),
  );
}
function sendRevision() {
  at('2026-11-09T18:00:00.000Z');
  return sendStudentRevision(CID, JORDAN, PIECE, PAGES, NOTE, JORDAN);
}
const row = () => getGradeReturn(CID, JORDAN, PIECE);
const state = sid => GraderWork.workStateOf(CID, PIECE, sid);

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  vi.useFakeTimers({ toFake: ['Date'] });
  localStorage.clear();
});
afterEach(() => {
  closePages();
  vi.useRealTimers();
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  clearProfCache();
});

describe('the counts ask revisionWorkState first', () => {
  it('revising is Returned (neither To Grade nor To Return); revised is To Grade; grading is To Return', async () => {
    seed();
    gradeFirstVersion();
    expect(state(JORDAN)).toBe('returned');
    expect((await ask()).result).toBe('made');
    expect(state(JORDAN)).toBe('returned');
    expect(GraderWork.workCounts(CID, PIECE)).toMatchObject({ tograde: 0, toreturn: 0, returned: 2, revised: 0 });
    sendRevision();
    expect(state(JORDAN)).toBe('tograde');
    expect(GraderWork.workCounts(CID, PIECE)).toMatchObject({ tograde: 1, toreturn: 0, returned: 1, revised: 1 });
    expect(GraderWork.classWorkCounts(CID)).toMatchObject({ tograde: 1, revised: 1 });
    Grader.setLevel(CID, JORDAN, PIECE, LETTER, 3, 0);
    expect(state(JORDAN)).toBe('toreturn');
    expect(GraderWork.workCounts(CID, PIECE)).toMatchObject({ tograde: 0, toreturn: 1, revised: 0 });
  });
});

describe('Return N Graded leaves out work out for revision', () => {
  it('a regrade before the revision is in waits; once the revision is in and graded, it returns', async () => {
    seed();
    gradeFirstVersion();
    await ask();
    expect(getRevisionRequest(CID, JORDAN, PIECE)).toMatchObject({ keep_grade: true, grade_hidden: false });
    Grader.setLevel(CID, JORDAN, PIECE, SUPPORT, 4, 0);
    // GradeState alone would count the change as a draft to return.
    expect(GradeState.draftsIn(CID, PIECE, [JORDAN, HANNAH])).toEqual([JORDAN]);
    expect(GraderWork.draftsIn(CID, PIECE, [JORDAN, HANNAH])).toEqual([]);
    expect(GraderWork.draftsReturned(CID, PIECE, [JORDAN, HANNAH])).toEqual([]);
    expect(Grader.returnGrades(CID, PIECE, [JORDAN, HANNAH]).returned).toBe(0);
    expect(row().is_draft).toBe(true);
    Grader.setLevel(CID, JORDAN, PIECE, SUPPORT, 3, 0);
    // The revision in, not graded yet: still left out.
    sendRevision();
    expect(GraderWork.draftsIn(CID, PIECE, [JORDAN])).toEqual([]);
    // Graded: its grade is the one returned.
    at('2026-11-10T16:00:00.000Z');
    Grader.setLevel(CID, JORDAN, PIECE, LETTER, 3, 0);
    expect(GraderWork.draftsIn(CID, PIECE, [JORDAN, HANNAH])).toEqual([JORDAN]);
    expect(Grader.returnGrades(CID, PIECE, [JORDAN]).returned).toBe(1);
    expect(getRevisionRequest(CID, JORDAN, PIECE).state).toBe('returned');
    expect(state(JORDAN)).toBe('returned');
  });

  it('Grader.returnForRevision keeps the grade even when asked to hide it', async () => {
    seed();
    gradeFirstVersion();
    const made = await ask({ keep_grade: false });
    expect(made).toMatchObject({ result: 'made', hidden: false });
    expect(GradeState.stateOf(CID, JORDAN, PIECE)).toBe('returned');
    const out = await Grader.cancelRevision(CID, JORDAN, PIECE, made.request.id, k());
    expect(out).toMatchObject({ result: 'cancelled', unhidden: false });
    expect(GraderWork.revisionStateOf(CID, JORDAN, PIECE)).toBeNull();
  });
});
