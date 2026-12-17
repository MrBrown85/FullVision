// @ts-check
/* grader-group-rows-back.js — Back to Group Grade on one row, in the desktop grader (G3; rule 7 of
   docs/plans/graded-for-plan.md): whether it asks, what its question says, and what Undo puts back; and the
   whole-student Back to Group Grade's sentence on a piece whose rows split.
   Whether anything would move is G1's answer: the member the mark comes from is backToGroupOnRowSource's, and the
   two are compared with _groupRowValue (shared/data-group-rows-set.js; level, + or −, comment, Went Beyond, the
   row's ticks). The sentence names each thing that moves, in the phone's words (teacher-mobile/
   grade-group-row-back.js, G4), and the question names the row and the piece (docs/design.md, "Ask first and offer
   Undo"). Undo takes the member apart again and puts back what they held, writing their comment and Went Beyond
   explicitly ('' when they had none): a level's save sends those as null, which keeps the server's. */
export const GraderRowBack = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  // The two text fields the group's mark brings, with the words the question uses for them.
  /** @typedef {import('../types/strict/L0-07').L007RowCtx} RowCtx */
  /** @typedef {import('../types/strict/L0-07').L007RowHeld} RowHeld */

  /** @type {string[][]} */
  var TEXTS = [
    ['critNote', 'comment'],
    ['critBeyond', 'Went Beyond note'],
  ];

  /* What `sid` holds on row `rowId`: a copy of the entry and the row's ticked boxes, sorted. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {string} rowId @returns {RowHeld} */
  function _held(cid, a, sid, rowId) {
    var e = (getScores(cid)[sid] || []).find(function (/** @type {any} */ x) {
      return x && x.assessmentId === a.id && x.tagId === rowId;
    });
    var ticks = getRubricCheckIds(cid, sid, a.id).filter(function (/** @type {string} */ id) {
      return _groupCheckRow(cid, a, id) === rowId;
    });
    return { entry: e ? structuredClone(e) : null, ticks: ticks.sort() };
  }
  /* A held mark's level in words: "Developing +", or a rubric's own column ("5 Proficient"); '' for none. */
  /** @param {string} cid @param {FvAssessment} a @param {RowHeld} h */
  function _level(cid, a, h) {
    var e = h.entry;
    if (!e || !isScoreEntered(a, e)) return '';
    var six = W.GraderRowKinds.scaled(cid, a);
    return six
      ? W.RubricScale.label(six, W.RubricScale.fromStored(six, e.score, e.mod))
      : scoreLevelText(e.score, e.mod);
  }

  /* The member the group's mark comes from when it would change what `sid` holds on the row; null when putting them
     back moves nothing (then it is not asked). */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {string} rowId */
  function source(cid, a, sid, rowId) {
    var from = backToGroupOnRowSource(cid, a.id, sid, rowId);
    if (!from || _groupRowValue(cid, a, sid, rowId) === _groupRowValue(cid, a, from, rowId)) return null;
    return from;
  }

  /* The question's sentence, a clause for each thing that moves: "Jordan’s Developing on Simulation becomes Group
     2’s Proficient. Jordan takes Group 2’s comment there." '' when nothing moves. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {string} rowId */
  function sentence(cid, a, sid, rowId) {
    var from = source(cid, a, sid, rowId);
    var st = W.GraderGroupRows.student(cid, sid);
    if (!from || !st) return '';
    var mine = _held(cid, a, sid, rowId);
    var theirs = _held(cid, a, from, rowId);
    var first = displayNameFirst(st);
    var group = collabGroupLabel(getCollabGroupOf(a, sid));
    var named = false;
    var at = function () {
      if (named) return ' there';
      named = true;
      return ' on ' + W.GraderGroupRows.rowName(cid, a, rowId);
    };
    /** @type {string[]} */
    var out = [];
    var was = _level(cid, a, mine);
    var now = _level(cid, a, theirs);
    if (was && now && was !== now) out.push(first + '’s ' + was + at() + ' becomes ' + group + '’s ' + now + '.');
    if (!was && now) out.push(first + ' takes ' + group + '’s ' + now + at() + '.');
    if (was && !now) out.push(first + '’s ' + was + at() + ' is cleared, as ' + group + ' has no level there.');
    TEXTS.forEach(function (t) {
      var m = (mine.entry && mine.entry[t[0]]) || '';
      var g = (theirs.entry && theirs.entry[t[0]]) || '';
      if (m === g) return;
      if (m && g) out.push(first + '’s ' + t[1] + at() + ' is replaced by ' + group + '’s.');
      else if (g) out.push(first + ' takes ' + group + '’s ' + t[1] + at() + '.');
      else out.push(first + '’s ' + t[1] + at() + ' is cleared, as ' + group + ' has none.');
    });
    if (mine.ticks.join() !== theirs.ticks.join())
      out.push(
        theirs.ticks.length
          ? first + '’s ticked boxes' + at() + ' become ' + group + '’s.'
          : first + '’s ticked boxes' + at() + ' are cleared, as ' + group + ' has none.',
      );
    return out.join(' ') || first + '’s mark' + at() + ' becomes ' + group + '’s.';
  }
  /* The question, naming the row and the piece (the phone asks the same). */
  /** @param {string} cid @param {FvAssessment} a @param {string} rowId */
  function title(cid, a, rowId) {
    return (
      'Back to Group Grade on ' +
      W.GraderGroupRows.rowName(cid, a, rowId) +
      ' in ' +
      (a.title || 'This Assignment') +
      '?'
    );
  }

  /* Undo: `sid` apart on the row again, holding `mine` (_held before they went back): comment and Went Beyond
     written first, '' when they had none, so the server is told; then the row's ticks. The level is put back by the
     caller's Grader.undo. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid @param {string} rowId @param {RowHeld} mine */
  function _restore(cid, a, sid, rowId, mine) {
    Grader.apartOnRow(cid, a.id, sid, rowId, true);
    var crit = !!_rubricCriterionById(cid, a, rowId);
    var was = mine.entry || {};
    W.GraderRowNotes.saveNote(cid, a, sid, rowId, crit ? 'work' : 'tag', was.critNote || '');
    if (crit) W.GraderRowNotes.saveNote(cid, a, sid, rowId, 'beyond', was.critBeyond || '');
    var ticks = _held(cid, a, sid, rowId).ticks;
    mine.ticks.forEach(function (/** @type {string} */ id) {
      if (ticks.indexOf(id) < 0) Grader.setTick(cid, sid, a.id, id, true);
    });
    ticks.forEach(function (/** @type {string} */ id) {
      if (mine.ticks.indexOf(id) < 0) Grader.setTick(cid, sid, a.id, id, false);
    });
  }

  /* Back to Group Grade on one row, from the line's ⋯ (`c` is GraderRowActs' grader context): asked first when it
     moves anything; Undo puts them apart again as they were. */
  /** @param {RowCtx} c @param {string} sid @param {string} rowId */
  function back(c, sid, rowId) {
    var A = W.GraderRowActs;
    c.g.rowsMenu = null;
    var aid = c.a.id;
    var name = A.nameOf(c.cid, sid, true);
    var go = function () {
      var before = structuredClone(getScores(c.cid));
      var mine = _held(c.cid, c.a, sid, rowId);
      if (!Grader.apartOnRow(c.cid, aid, sid, rowId, false)) {
        c.g.rowsNotice = name + ' could not go back to the group’s grade. Close the grader and try again.';
        return A.redraw('.gf-refused');
      }
      c.g.rowsNotice = '';
      refreshSidebarGrades(sid);
      A.redraw(null);
      var row = W.GraderGroupRows.rowName(c.cid, c.a, rowId);
      A.offerUndo(c.cid, name + ' Back to Group Grade on ' + row, before, function () {
        _restore(c.cid, _assessmentById(c.cid, aid) || c.a, sid, rowId, mine);
      });
    };
    var words = sentence(c.cid, c.a, sid, rowId);
    if (!words) return go();
    showConfirm(title(c.cid, c.a, rowId), words, 'Back to Group Grade', 'primary', go);
  }

  /* The rows `sid` is apart on, by name, in the rubric's order. */
  /** @param {string} cid @param {FvAssessment} a @param {string} sid */
  function _apartRows(cid, a, sid) {
    /** @type {any} */
    var split = _groupRowSplit(cid, a);
    var mine = (split && !split.unknown && split.apart[sid]) || {};
    return (groupRowIds(cid, a) || [])
      .filter(function (/** @type {string} */ id) {
        return !!mine[id];
      })
      .map(function (/** @type {string} */ id) {
        return W.GraderGroupRows.rowName(cid, a, id);
      });
  }
  /* The whole-student Back to Group Grade's sentence (AssignGraderParts): on a piece whose rows split, the rows
     Graded Individually and the rows `sid` is apart on stay their own. */
  /** @param {string} cid @param {FvAssessment} a @param {string} first @param {string} label @param {string} [sid] */
  function backWords(cid, a, first, label, sid) {
    var today = first + '’s own levels, comments and Overall Comment will be replaced by ' + label + '’s.';
    if (!W.GraderGroupRows.on(cid, a)) return today;
    /** @type {any} */
    var split = _groupRowSplit(cid, a);
    var each = !!split && !split.unknown && Object.keys(split.each).length > 0;
    var apart = sid ? _apartRows(cid, a, sid) : [];
    var rows = apart.length > 1 ? apart.slice(0, -1).join(', ') + ' and ' + apart[apart.length - 1] : apart[0] || '';
    var where = rows ? rows + ', where ' + first + ' is graded separately,' : '';
    var stay =
      each && where
        ? 'Rows graded for each student, and ' + where + ' stay '
        : each
          ? 'Rows graded for each student stay '
          : where
            ? where.slice(0, -1) + (apart.length > 1 ? ', stay ' : ', stays ')
            : '';
    return (
      first +
      '’s levels and comments on the group’s rows, and Overall Comment, will be replaced by ' +
      label +
      '’s.' +
      (stay ? ' ' + stay + first + '’s own.' : '')
    );
  }

  return { back: back, backWords: backWords, sentence: sentence, title: title };
})();

window.GraderRowBack = GraderRowBack; // bridge until the classic files that read it import it
