// @ts-check
/* data-markup-student.js — Mark Up as the student sees it: the given marks on their pages, and how many. Moved from
   shared/data-markup.js on 2026-11-30, as text, unchanged, when Write Your Work's comments joined Mark Up's Return
   (shared/data-writing-comments.js) and that file reached its size limit. */

/* The given marks on one student's pages of `aid`, or [] when the student
   sees none: the piece is set not to show them (Students See Your Mark
   Up off) or Missing or Excused is on it. null for a piece not in the class. */
import { _fbReads } from './data-feedback-live.js';
import { _markupAny, _markupKeptMap } from './data-markup.js';
import { _studentWorkCopy, _workPagesInOrder, _workSentIn } from './data-student-work.js';

/** @param {string} cid @param {string} sid @param {string} aid @returns {import('../types/strict/L7-31').StudentMarkupFile[] | null} */
export function _studentMarkupFiles(cid, sid, aid) {
  if (!_assessmentById(cid, aid)) return null;
  if (getAssessmentStudentWork(cid, aid).students_see_markup === false) return [];
  var status = getAssignmentStatus(cid, sid, aid);
  // A piece taken back (2026121701) shows the student none of its marks until the next Return.
  if (status === 'NS' || status === 'EXC' || (getGradeReturn(cid, sid, aid) || {}).taken_back_at) return [];
  var kept = _markupKeptMap(cid);
  /** @type {import('../types/strict/L7-31').StudentMarkupFile[]} */
  var out = [];
  if (!_markupAny(kept)) return out;
  _workSentIn(cid, 'pair', aid, sid).forEach(function (/** @type {unknown} */ s) {
    _workPagesInOrder(s).forEach(function (/** @type {{ id: string }} */ f) {
      var k = f && kept[f.id];
      if (k && k.given) out.push({ file_id: f.id, marks: _studentWorkCopy(k.given), given_at: k.given_at || null });
    });
  });
  return out;
}

/* What the student sees on their pages of `aid` (the student's
   markup(...)): { ok: true, files: [{ file_id, marks, given_at }] }, the
   given copy only. { ok: false, error: 'not_found' } for a piece not in
   the class. A class that keeps no student-page rows: { ok: true, files: [] }. */
/** @param {string} cid @param {string} sid @param {string} aid */
export function getStudentMarkup(cid, sid, aid) {
  if (!_fbReads(cid)) return { ok: true, files: [] };
  var files = _studentMarkupFiles(cid, sid, aid);
  return files ? { ok: true, files: files } : { ok: false, error: 'not_found' };
}

/* "3 notes on your work": feedback(...).marks for one student and piece,
   { pages, notes } over the given marks the student sees, or null when
   there are none (not yet returned with marks, hidden). */
/** @param {string} cid @param {string} sid @param {string} aid */
export function getStudentMarkCounts(cid, sid, aid) {
  if (!_fbReads(cid)) return null;
  var files = (_studentMarkupFiles(cid, sid, aid) || []).filter(function (f) {
    return f.marks && Array.isArray(f.marks.marks) && f.marks.marks.length > 0;
  });
  if (!files.length) return null;
  var notes = 0;
  files.forEach(function (f) {
    f.marks.marks.forEach(function (m) {
      if (m && /** @type {{ type?: string }} */ (m).type === 'note') notes++;
    });
  });
  return { pages: files.length, notes: notes };
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _studentMarkupFiles });

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getStudentMarkup: { get: () => getStudentMarkup, set: value => (getStudentMarkup = value), configurable: true },
  getStudentMarkCounts: {
    get: () => getStudentMarkCounts,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (getStudentMarkCounts = value),
    configurable: true,
  },
});
