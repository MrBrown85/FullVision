/**
 * Progress Reports and the rubric handout in a class that holds grades
 * (student page build plan, S2-F1): "A family never sees a draft, and the
 * teacher is asked, not surprised."
 *
 * 1. The plan's test: a class with one draft prints the returned number on
 *    a report and the all-work number on the grade sheet.
 * 2. A class with drafts is printed and every report output is searched
 *    for the drafts' values: none is there until it is returned, and the
 *    teacher's own Print Grades and Export still hold them.
 * 3. What Print asks about (teacher/drafts-before-print.ts): the count and
 *    the names equal what Return Them returns, a pair's partner included;
 *    nothing is asked in a class that does not hold grades.
 *
 * Demo Mode's Science 8, with its student page on and Return Grades set to
 * When I Return Them, graded through the one grader like a teacher would.
 */
import './setup.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';

const HELD = { student_page_enabled: true, return_grades: 'on_return' };

let base = null;
function freshClass(config) {
  if (!base) {
    const cid = loadDemoClass();
    const ls = {};
    for (let i = 0; i < localStorage.length; i++) ls[localStorage.key(i)] = localStorage.getItem(localStorage.key(i));
    base = { cid, ls, cache: structuredClone(_cache) };
  }
  localStorage.clear();
  Object.keys(base.ls).forEach(k => localStorage.setItem(k, base.ls[k]));
  Object.keys(base.cache).forEach(k => (_cache[k] = structuredClone(base.cache[k])));
  _returnedSets = {};
  clearProfCache();
  const cid = base.cid;
  saveCourseConfig(cid, Object.assign({}, getCourseConfig(cid), config || {}));
  return cid;
}

/* A student and a piece of work with a level scale and no grade for them
   yet, and the key a level goes under. Every Demo cell has a grade or a
   status, so one with only a status has it taken off first. */
function ungradedCell(cid, not) {
  for (const st of sortStudents(getStudents(cid), 'lastName')) {
    for (const a of getAssessments(cid)) {
      if (isPointsScored(a) || isDibelsScored(a) || (not && not.sid === st.id && not.aid === a.id)) continue;
      if ((getScores(cid)[st.id] || []).some(e => e.assessmentId === a.id)) continue;
      const rubric = a.rubricId ? getRubricById(cid, a.rubricId) : null;
      const key = rubric ? ((rubric.criteria || [])[0] || {}).id : (a.tagIds || [])[0];
      if (!key) continue;
      if (getAssignmentStatus(cid, st.id, a.id)) Grader.setStatus(cid, st.id, a.id, null);
      return { sid: st.id, aid: a.id, key };
    }
  }
  return null;
}

describe('reports in a class that holds grades', { timeout: 120000 }, () => {
  let wasDemo;
  beforeAll(() => {
    wasDemo = window.isDemoMode;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
  });
  afterAll(() => {
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  // A student with a returned points score on a quiz (not Complete/Incomplete).
  const pointsCell = cid => {
    for (const a of getAssessments(cid).filter(x => isPointsScored(x) && !isCompletionScored(x))) {
      const st = sortStudents(getStudents(cid), 'lastName').find(s => getPointsScore(cid, s.id, a.id) > 1);
      if (st) return [st.id, a.id];
    }
    return [];
  };
  const rowOn = (cid, sid, aid) =>
    GradeReport.rows(
      cid,
      getStudents(cid).find(s => s.id === sid),
      GradeReport.options({ ungraded: true }),
    ).find(r => r.id === aid);
  const sheetCell = (cid, sid, aid) => {
    const col = { id: aid, assessment: getAssessments(cid).find(a => a.id === aid), outOf: null };
    return GradesPrint.cellText(cid, sid, col, { scoresAs: 'points' }).text;
  };

  it('a Note for the Report is given to a report only once that piece’s grade has been returned (ruling 11)', () => {
    const cid = freshClass(HELD);
    const cell = ungradedCell(cid);
    const note = () =>
      ReportScores.withReportScores('progress', () => ReportScores.getScoreReportNote(cid, cell.sid, cell.aid));
    // Graded and noted: a draft, so the note is not on a report.
    Grader.setLevel(cid, cell.sid, cell.aid, cell.key, 3, 0);
    Grader.setReportNote(cid, cell.sid, cell.aid, 'ZZNOTE linked the poster to the Act');
    expect(GradeState.stateOf(cid, cell.sid, cell.aid)).toBe('draft');
    expect(note()).toBe('');
    // Returned: it is.
    Grader.returnGrades(cid, cell.aid, [cell.sid]);
    expect(note()).toBe('ZZNOTE linked the poster to the Act');
    // The teacher's own reader always had it.
    expect(getScoreReportNote(cid, cell.sid, cell.aid)).toBe('ZZNOTE linked the poster to the Act');
  });

  it('a note changed while a regrade is open waits with its grade: reports keep the returned one until the Return (E3)', () => {
    const cid = freshClass(HELD);
    const cell = ungradedCell(cid);
    const note = () =>
      ReportScores.withReportScores('progress', () => ReportScores.getScoreReportNote(cid, cell.sid, cell.aid));
    Grader.setLevel(cid, cell.sid, cell.aid, cell.key, 2, 0);
    Grader.setReportNote(cid, cell.sid, cell.aid, 'ZZOLD explains the cycle');
    Grader.returnGrades(cid, cell.aid, [cell.sid]);
    expect(note()).toBe('ZZOLD explains the cycle');
    // A note changed with no regrade open is not a draft: it prints at once.
    Grader.setReportNote(cid, cell.sid, cell.aid, 'ZZOLD explains the cycle well');
    expect(note()).toBe('ZZOLD explains the cycle well');
    // A regrade, then the note changed twice: reports keep the note the returned grade went out with.
    Grader.setLevel(cid, cell.sid, cell.aid, cell.key, 3, 0);
    expect(GradeState.stateOf(cid, cell.sid, cell.aid)).toBe('draft');
    Grader.setReportNote(cid, cell.sid, cell.aid, 'ZZNEW now names the stages');
    Grader.setReportNote(cid, cell.sid, cell.aid, 'ZZNEW now names every stage');
    expect(note()).toBe('ZZOLD explains the cycle well');
    expect(getScoreReportNote(cid, cell.sid, cell.aid)).toBe('ZZNEW now names every stage');
    // Returned: the new note prints.
    Grader.returnGrades(cid, cell.aid, [cell.sid]);
    expect(note()).toBe('ZZNEW now names every stage');
    // The next regrade keeps its own returned note, not the old hold.
    Grader.setLevel(cid, cell.sid, cell.aid, cell.key, 4, 0);
    expect(note()).toBe('ZZNEW now names every stage');
    Grader.setReportNote(cid, cell.sid, cell.aid, '');
    expect(note()).toBe('ZZNEW now names every stage');
  });

  it('GradeState.heldNote counts a held note only for the returned date it was kept with (E3)', () => {
    const at = '2026-11-01T10:00:00Z';
    const draft = { is_draft: true, returned_at: at, returned_copy: { v: 1, value: 2 } };
    expect(GradeState.heldNote(draft)).toEqual({ held: false });
    const held = GradeState.afterNote(draft, 'Kept');
    expect(GradeState.heldNote(held)).toEqual({ held: true, note: 'Kept' });
    expect(GradeState.afterNote(held, 'Newer')).toBe(held);
    expect(GradeState.heldNote(GradeState.afterNote(draft, ''))).toEqual({ held: true, note: '' });
    expect(GradeState.heldNote(Object.assign({}, held, { returned_at: '2026-11-02T10:00:00Z' }))).toEqual({
      held: false,
    });
    expect(GradeState.heldNote(Object.assign({}, held, { is_draft: false }))).toEqual({ held: false });
    expect(GradeState.afterNote({ is_draft: false, returned_at: at }, 'x')).toEqual({
      is_draft: false,
      returned_at: at,
    });
  });
});

/* ── What Print asks about ───────────────────────────────────── */
