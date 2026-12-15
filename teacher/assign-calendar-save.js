// @ts-check
/* ── assign-calendar-save.js — saving a piece's dates (B2) ─────────────
   One piece's date assigned, due date and Late Work, saved through
   moveAssessmentDates (shared/data-assessment-dates.js): it sends the two
   writes (update_assessment, set_assessment_student_work) in the order the
   server accepts, under one outbox key.

   Only what a change changes is sent (diff): a date assigned the piece
   never had stays missing unless the teacher sets that date, and a Late
   Work setting nobody changed is never written, shown or not. Undo sends
   the same fields back, and only while the piece still holds what the
   change left (matches); a piece changed since, in the form or Bulk Edit,
   is left alone.

   Dates here are the calendar's days (assign-calendar-layout.js):
   { a, d, late, until }; a is null for a piece with no date assigned. */
export const AssignCalendarSave = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  /** @param {number | null} n */
  function _iso(n) {
    return n == null ? '' : G.AssignCalendarLayout.isoOf(n);
  }

  /* What the piece holds now, as stored. */
  /** @param {string} cid @param {string} aid */
  function stored(cid, aid) {
    var L = G.AssignCalendarLayout;
    var a = (G.getAssessments(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === aid;
    });
    if (!a) return null;
    var w = typeof G.getAssessmentStudentWork === 'function' ? G.getAssessmentStudentWork(cid, aid, true) : {};
    return {
      a: L.dayOf(String(a.date || a.dateAssigned || a.date_assigned || '').slice(0, 10)),
      d: L.dayOf(String(a.dueDate || a.due_date || '').slice(0, 10)),
      late: String(w.after_due || 'keep'),
      until: w.after_due === 'until' ? L.dayOf(w.accept_until || '') : null,
    };
  }

  /* The fields that go from `from` to `to`, as moveAssessmentDates takes
     them. keepA: leave the date assigned out (it was never stored and the
     teacher did not set it). */
  /** @param {any} from @param {any} to @param {boolean} [keepA] */
  function diff(from, to, keepA) {
    /** @type {Record<string, any>} */
    var f = {};
    if (!keepA && to.a !== from.a) f.dateAssigned = _iso(to.a);
    if (to.d !== from.d) f.dueDate = to.d == null ? null : _iso(to.d);
    if (to.late !== from.late || to.until !== from.until) {
      f.afterDue = to.late;
      f.acceptUntil = to.late === 'until' ? _iso(to.until) : null;
    }
    return f;
  }

  /* Whether the piece still holds what `fields` set. */
  /** @param {string} cid @param {string} aid @param {Record<string, any>} fields */
  function matches(cid, aid, fields) {
    var s = stored(cid, aid);
    if (!s) return false;
    var now = diff({ a: null, d: null, late: '', until: null }, s);
    return Object.keys(fields).every(function (k) {
      return (now[k] == null ? null : now[k]) === (fields[k] == null || fields[k] === '' ? null : fields[k]);
    });
  }

  /* What a piece holds after `to` is saved: an Until day before the due
     date becomes Yes, Marked Late, as the server's trigger (and
     moveAssessmentDates) make it, whether Late Work is shown or not. */
  /** @param {{ a: number | null, d: number | null, late: string, until: number | null }} to */
  function after(to) {
    if (to.late === 'until' && to.d != null && to.until != null && to.until < to.d)
      return { a: to.a, d: to.d, late: 'keep', until: null };
    return to;
  }

  /** @param {string} cid @param {string} aid @param {Record<string, any>} fields @returns {Promise<boolean>} */
  function write(cid, aid, fields) {
    if (!Object.keys(fields).length) return Promise.resolve(true);
    return G.moveAssessmentDates(cid, aid, fields);
  }

  return { stored: stored, diff: diff, matches: matches, write: write, after: after };
})();

window.AssignCalendarSave = AssignCalendarSave; // bridge until the classic files that read it import it
