// @ts-check
/* grader-group-rows.js — the grader's actions for group work graded two ways (docs/plans/graded-for-plan.md, rule 7):
   one member taken apart on one row of the group's, and put back. Each is a pass-through to setApartOnRow
   (shared/data-group-rows-set.js), as every Grader action is to its writer (shared/grader.js), and GradeState hears
   of the save. They sit in a file of their own beside shared/grader.js so the phone (G4) and the desktop grader (G3),
   built at the same time, add them without both editing that file. Loaded right after shared/grader.js. */
(function () {
  'use strict';
  var G = /** @type {any} */ (window).Grader;
  var heard = function (
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ what,
  ) {
    /** @type {any} */ (window).GradeState.afterSave(cid, sid, aid, what);
  };

  /* `sid` is marked on their own for row `rowId` of `aid` (the board's "Grade <Name> Separately" on the row's ⋯).
     No score changes. False when nothing changed. */
  G.gradeSeparatelyOnRow = function (
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {string} */ sid,
    /** @type {string} */ rowId,
  ) {
    var out = setApartOnRow(cid, aid, sid, rowId, true);
    heard(cid, sid, aid, 'gradeSeparately');
    return out;
  };

  /* `sid` takes the group's mark on row `rowId` again (Back to Group Grade on the row), from the member
     backToGroupOnRowSource names, or keeps their own when no one holds one. False when nothing changed. */
  G.backToGroupOnRow = function (
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {string} */ sid,
    /** @type {string} */ rowId,
  ) {
    var out = setApartOnRow(cid, aid, sid, rowId, false);
    heard(cid, sid, aid, 'backToGroupGrade');
    return out;
  };
})();
