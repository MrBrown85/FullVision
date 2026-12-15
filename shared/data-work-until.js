// @ts-check
/* shared/data-work-until.js: when a piece stops taking late work.

   Two rules, each the server's, read here so Demo Mode, the form and the
   teacher's view of the student page agree with what students get.

   1. A last day for sending never falls before the due date. Until a day
      before the piece's due date reads, and is saved, as Keep Accepting (Yes,
      Marked Late), as the server stores it
      (migrations/2026120201_until_not_before_due.sql). Moving a due date past
      the last day had closed work before it was due: Colin's Social Studies
      10, Dec 1, where pieces set Until Nov 12 were moved to due Jan 31 and
      students got "Hand this one in on paper".

   2. Until End of Term (after_due 'term',
      migrations/2026120204_late_until_end_of_term.sql): late work is taken up
      to the last day of the class's reporting term that holds the due date.
      No day is stored: it is worked out here each time, so it follows the due
      date and the class's terms. With no due date, or a due date in no term,
      the piece is Keep Accepting (termLastDay, lateWorkWindow).

   afterDueChoices and afterDueTermDay are the form's row, "Can Students Send
   After <due>?" (teacher/assign-form-work.js). The Quiz card asks through the
   same row without Until End of Term: four answers do not fit its side. The
   server takes 'term' for a quiz all the same, and a quiz that holds it is
   read by the same rule.

   Used by shared/data-student-work.js (getAssessmentStudentWork,
   saveAssessmentStudentWork, _studentWorkWindow). Loaded before it. */

/**
 * `w` ({ after_due, accept_until, ... }) with Until a day before the due date made Keep Accepting. Changed and given back.
 * @template {{ after_due?: string, accept_until?: string | null }} T
 * @param {string} cid @param {string} aid @param {T} w @returns {T}
 */
export function untilNotBeforeDue(cid, aid, w) {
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

/**
 * The last day of the class's reporting term that holds `day`, as the server's public._term_last_day reads it;
 * '' with no day, no terms, or no term holding it.
 * @param {string} cid @param {string | null | undefined} day @returns {string}
 */
export function termLastDay(cid, day) {
  var d = day ? String(day).slice(0, 10) : '';
  var term = d && typeof reportingTermOn === 'function' ? reportingTermOn(cid, d) : null;
  return term && term.ends_on ? String(term.ends_on).slice(0, 10) : '';
}

/**
 * Whether a piece (or a quiz) takes work today and the day it closes, as the server's _work_window and
 * _quiz_window work it out from the due date and the late-work setting.
 * @param {string} cid @param {string | null | undefined} due the due date, or none
 * @param {{ after_due?: string, accept_until?: string | null }} settings @param {string} today the class's day
 * @returns {{ closes_on: string | null, open: boolean }}
 */
export function lateWorkWindow(cid, due, settings, today) {
  var after = settings.after_due;
  var d = due ? String(due).slice(0, 10) : '';
  if (after === 'until') {
    var last = settings.accept_until ? String(settings.accept_until).slice(0, 10) : '';
    return { closes_on: last || null, open: !!last && today <= last };
  }
  if (after === 'stop') return { closes_on: d || null, open: !d || today <= d };
  // Until End of Term: its term's last day; with none, Keep Accepting.
  var ends = after === 'term' ? termLastDay(cid, d) : '';
  return { closes_on: ends || null, open: !ends || today <= ends };
}

/**
 * The choices of "Can Students Send After <due>?", in the order they are shown. Until End of Term is offered when
 * one of the class's terms holds the due date, and stays while it is the choice made.
 * @param {string} cid @param {string} due @param {string} chosen @param {string} until the day Until shows
 * @param {string} [keepLabel] the Quiz card's word for the first choice
 * @param {boolean} [noTerm] the Quiz card: Until End of Term is left out
 * @returns {{ value: string, label: string }[]}
 */
export function afterDueChoices(cid, due, chosen, until, keepLabel, noTerm) {
  var list = [{ value: 'keep', label: keepLabel || 'Yes, Marked Late' }];
  var term = !noTerm && (chosen === 'term' || !!termLastDay(cid, due));
  if (term) list.push({ value: 'term', label: 'Until End of Term' });
  list.push({ value: 'until', label: 'Until ' + formatShortDate(until) });
  list.push({ value: 'stop', label: 'No' });
  return list;
}

/**
 * What the row says beside Until End of Term when it is the choice made: the day it closes, or that no term
 * holds the due date. { day } or { none: true }; null for any other choice.
 * @param {string} cid @param {string} due @param {string} chosen
 * @returns {{ day?: string, none?: boolean } | null}
 */
export function afterDueTermDay(cid, due, chosen) {
  if (chosen !== 'term') return null;
  var ends = termLastDay(cid, due);
  return ends ? { day: ends } : { none: true };
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { untilNotBeforeDue, lateWorkWindow, afterDueChoices, afterDueTermDay });

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  termLastDay: { get: () => termLastDay, set: value => (termLastDay = value), configurable: true },
});
