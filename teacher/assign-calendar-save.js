// @ts-check
/* ── assign-calendar-save.js — saving a piece's dates (B2) ─────────────
   One piece's date assigned, due date and Late Work, as the calendar shows
   them (assign-calendar-rules.js: { a, d, late, until }, days as whole
   numbers), saved through moveAssessmentDates
   (shared/data-assessment-dates.js): it sends the two writes
   (update_assessment, set_assessment_student_work) in the order the server
   accepts, under one outbox key. Every change in the calendar and every
   Undo sends the piece's whole snapshot, so an Undo puts back exactly what
   was there. A Late Work value the calendar does not name ('term', or one
   added later) is sent back as it was. */
/** @type {any} */ (window).AssignCalendarSave = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  /** @param {number | null} n */
  function _iso(n) {
    return n == null ? '' : G.AssignCalendarLayout.isoOf(n);
  }

  /* The snapshot moveAssessmentDates takes. */
  /** @param {{ a: number, d: number | null, late: string, until: number | null }} to */
  function fields(to) {
    return {
      dateAssigned: _iso(to.a),
      dueDate: to.d == null ? null : _iso(to.d),
      afterDue: to.late,
      acceptUntil: to.late === 'until' ? _iso(to.until) : null,
    };
  }

  /** @param {string} cid @param {string} aid @param {any} to @returns {Promise<boolean>} */
  function write(cid, aid, to) {
    return G.moveAssessmentDates(cid, aid, fields(to));
  }

  return { write: write, fields: fields };
})();
