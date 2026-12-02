// @ts-check
/* grader-group-rows.js — Grader.apartOnRow for the phone (G4 of docs/plans/graded-for-plan.md, rule 7) until the
   desktop grader's slice (G3, PR 2240) is on main: G3 adds the same action, by the same name and signature, to
   shared/grader.js. When main carries it, this file and its registrations go (the pull request says so). A
   pass-through to setApartOnRow (shared/data-group-rows-set.js), and GradeState hears of the save, as every Grader
   action does (shared/grader.js _saved). Loaded right after shared/grader.js; it never replaces one there. */
(function () {
  'use strict';
  var G = /** @type {any} */ (window).Grader;
  if (G.apartOnRow) return;

  /* `sid` apart on one row (on), or back with the group on it (off; graded-for-plan.md, rule 7). */
  G.apartOnRow = function (
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {string} */ sid,
    /** @type {string} */ rowId,
    /** @type {boolean} */ on,
  ) {
    var out = setApartOnRow(cid, aid, sid, rowId, on);
    /** @type {any} */ (window).GradeState.afterSave(cid, sid, aid, 'apartOnRow');
    return out;
  };
})();
