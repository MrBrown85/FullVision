// @ts-check
/* shared/data-work-until.js: a last day for sending never falls before the due date.

   Until a day before the piece's due date reads, and is saved, as Keep
   Accepting (Yes, Marked Late), as the server stores it
   (migrations/2026120201_until_not_before_due.sql). Moving a due date past
   the last day had closed work before it was due: Colin's Social Studies 10,
   Dec 1, where pieces set Until Nov 12 were moved to due Jan 31 and students
   got "Hand this one in on paper".

   Used by shared/data-student-work.js (getAssessmentStudentWork,
   saveAssessmentStudentWork). Loaded before it. */

/**
 * `w` ({ after_due, accept_until, ... }) with Until a day before the due date made Keep Accepting. Changed and given back.
 * @template {{ after_due?: string, accept_until?: string | null }} T
 * @param {string} cid @param {string} aid @param {T} w @returns {T}
 */
function untilNotBeforeDue(cid, aid, w) {
  if (!w || w.after_due !== 'until' || !w.accept_until) return w;
  var a = (getAssessments(cid) || []).find(function (/** @type {any} */ x) {
    return x && x.id === aid;
  });
  var due = a && (a.dueDate || a.due_date) ? String(a.dueDate || a.due_date).slice(0, 10) : '';
  if (due && String(w.accept_until).slice(0, 10) < due) {
    w.after_due = 'keep';
    w.accept_until = null;
  }
  return w;
}
