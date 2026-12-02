// @ts-check
/* ── assign-calendar-save.js — saving a piece's dates (B2) ─────────────
   One piece's date assigned, due date and late work, from what it was
   (`from`) to what the calendar shows (`to`), as days
   (assign-calendar-rules.js: { a, d, late, until }).

   The two writes (the dates through update_assessment, the late work
   through set_assessment_student_work) must reach the server in the order
   it accepts, or a move can be refused or lose its Until day. The shared
   moveAssessmentDates (Bulk Edit's, shared/data-assessment-dates.js) does
   that under one outbox key; every calendar change goes through it. Until
   it is on main the same order is kept here: moving later, the late work
   first (its Until day is never before the old due date); moving earlier,
   the dates first. */
/** @type {any} */ (window).AssignCalendarSave = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  /** @param {number | null} n */
  function _iso(n) {
    return n == null ? '' : G.AssignCalendarLayout.isoOf(n);
  }

  /* What the writes say, as the shared function takes it. */
  /** @param {{ a: number, d: number | null, late: string, until: number | null }} to */
  function fields(to) {
    return {
      date: _iso(to.a),
      due: _iso(to.d),
      after_due: to.late,
      accept_until: to.late === 'until' ? _iso(to.until) : null,
    };
  }

  /** @param {any} from @param {any} to */
  function _lateChanged(from, to) {
    return from.late !== to.late || from.until !== to.until;
  }

  /** @param {string} cid @param {string} aid @param {any} f */
  function _dates(cid, aid, f) {
    var list = G.getAssessments(cid);
    var a = list.find(function (/** @type {any} */ x) {
      return x && x.id === aid;
    });
    if (!a) return;
    a.date = f.date;
    a.dateAssigned = f.date;
    a.dueDate = f.due || undefined;
    G.saveAssessments(cid, list);
  }

  /** @param {string} cid @param {string} aid @param {any} f */
  function _late(cid, aid, f) {
    var w = G.getAssessmentStudentWork(cid, aid, true);
    G.saveAssessmentStudentWork(
      cid,
      aid,
      Object.assign({}, w, { after_due: f.after_due, accept_until: f.accept_until }),
    );
  }

  /** @param {string} cid @param {string} aid @param {any} from @param {any} to */
  function write(cid, aid, from, to) {
    var f = fields(to);
    var late = _lateChanged(from, to) || (to.late === 'until' && to.until !== from.until);
    var dates = from.a !== to.a || from.d !== to.d;
    if (typeof G.moveAssessmentDates === 'function') {
      return G.moveAssessmentDates(cid, aid, late ? f : { date: f.date, due: f.due });
    }
    var later = to.d != null && (from.d == null || to.d > from.d);
    if (late && later) _late(cid, aid, f);
    if (dates) _dates(cid, aid, f);
    if (late && !later) _late(cid, aid, f);
  }

  return { write: write, fields: fields };
})();
