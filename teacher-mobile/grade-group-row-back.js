// @ts-check
/* grade-group-row-back.js — Back to Group Grade on one row on the phone (G4 of docs/plans/graded-for-plan.md, rule
   7): whether it asks, what its question says, and what Undo puts back. Whether anything would move is G1's answer,
   not the phone's: the member the mark comes from is backToGroupOnRowSource's, and the two are compared with
   _groupRowValue (shared/data-group-rows-set.js), the comparison the copy itself makes (level, + or −, comment,
   Went Beyond, the row's ticks). The question names the row and the piece, and its sentence each thing that moves
   (docs/design.md, "Ask first and offer Undo"). Undo takes the member apart again and puts back what they held, telling the server to clear a
   comment or Went Beyond note they did not have: a level's save sends those as null, which keeps the server's.
   grade-group-moves.js opens the menu and the question. */
import { RubricScale } from '../shared/rubric-scale.js';

export const MGroupRowBack = (function () {
  'use strict';
  var W = /** @type {any} */ (window);
  var R = W.MGroupRows;

  // The two text fields the group's mark brings, with the words the question uses for them.
  var TEXTS = [
    ['critNote', 'comment'],
    ['critBeyond', 'Went Beyond note'],
  ];

  /* What `sid` holds on row `row`: a copy of the entry and the row's ticked boxes (G1's _groupCheckRow). */
  function held(/** @type {string} */ cid, /** @type {any} */ a, /** @type {string} */ sid, /** @type {string} */ row) {
    var e = (getScores(cid)[sid] || []).find(function (/** @type {any} */ x) {
      return x && x.assessmentId === a.id && x.tagId === row;
    });
    var ticks = getRubricCheckIds(cid, sid, a.id).filter(function (/** @type {string} */ id) {
      return _groupCheckRow(cid, a, id) === row;
    });
    return { entry: e ? JSON.parse(JSON.stringify(e)) : null, ticks: ticks.sort() };
  }

  /* The member the group's mark comes from when it would change what `sid` holds on the row; null when putting
     them back moves nothing (then it is not asked). */
  function source(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {string} */ sid,
    /** @type {string} */ row,
  ) {
    var from = backToGroupOnRowSource(cid, a.id, sid, row);
    if (!from || _groupRowValue(cid, a, sid, row) === _groupRowValue(cid, a, from, row)) return null;
    return from;
  }

  function _level(/** @type {string} */ cid, /** @type {any} */ a, /** @type {any} */ h) {
    var e = h.entry;
    if (!e || !isScoreEntered(a, e)) return '';
    var rubric = a.rubricId ? getRubricById(cid, a.rubricId) : null;
    var six = W.RubricScale && RubricScale.has(rubric) ? rubric : null;
    return six ? RubricScale.label(six, RubricScale.fromStored(six, e.score, e.mod)) : scoreLevelText(e.score, e.mod);
  }

  /* The question's sentence, one clause for each thing that moves: "Noor’s Developing on Simulation becomes Group
     1’s Proficient. Noor takes Group 1’s comment there." The question's title names the piece (title()). */
  function sentence(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {any} */ st,
    /** @type {string} */ row,
    /** @type {any} */ mine,
    /** @type {any} */ theirs,
  ) {
    var first = R._first(st);
    var group = collabGroupLabel(getCollabGroupOf(a, st.id));
    var named = false;
    var at = function () {
      if (named) return ' there';
      named = true;
      return ' on ' + R.rowName(cid, a, row);
    };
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

  /* An id as the server now knows it, when it was re-keyed while Undo waited (shared/data.js _resolveKnownId). */
  function _now(/** @type {string} */ kind, /** @type {string} */ id) {
    return typeof _resolveKnownId === 'function' ? _resolveKnownId(kind, id) || id : id;
  }

  /* Undo: `sid` is apart on the row again and holds `mine` (held() before they went back). False when the Grader
     refused; the caller says so. */
  function restore(
    /** @type {string} */ cid,
    /** @type {string} */ aid0,
    /** @type {string} */ sid0,
    /** @type {string} */ row0,
    /** @type {any} */ mine,
  ) {
    var aid = _now('assessment', aid0);
    var sid = _now('student', sid0);
    var row = _now('tag', _now('criterion', row0));
    var a = R._a(cid, aid);
    if (!a || !W.Grader.apartOnRow(cid, aid, sid, row, true)) return false;
    var rubric = a.rubricId ? getRubricById(cid, a.rubricId) : null;
    var crit = ((rubric && rubric.criteria) || []).some(function (/** @type {any} */ c) {
      return c && c.id === row;
    });
    var was = mine.entry || {};
    // Their own comment and Went Beyond note first, each written through the Grader, '' when they had none, so the
    // server is told (as the desktop's Undo does, G3).
    TEXTS.forEach(function (t) {
      var text = was[t[0]] || '';
      if (t[0] === 'critBeyond') {
        if (crit) W.Grader.setWentBeyond(cid, sid, aid, row, text);
      } else if (crit) W.Grader.setCriterionComment(cid, sid, aid, row, text);
      else W.Grader.setCompetencyComment(cid, sid, aid, row, text);
    });
    // Then the level, as it was: on copies, so the list in memory changes only through the Grader's save.
    var before = JSON.parse(JSON.stringify(getScores(cid)));
    var after = JSON.parse(JSON.stringify(before));
    var entry = mine.entry ? Object.assign({}, mine.entry, { assessmentId: aid, tagId: row }) : null;
    if (entry) entry.id = sid + ':' + aid + ':' + row;
    after[sid] = (after[sid] || [])
      .filter(function (/** @type {any} */ e) {
        return !(e && e.assessmentId === aid && e.tagId === row);
      })
      .concat(entry ? [entry] : []);
    W.Grader.undoOnPhone(cid, sid, aid, before, after);
    var ticks = held(cid, a, sid, row).ticks;
    var want = mine.ticks.map(function (/** @type {string} */ id) {
      return _now('check', id);
    });
    want.forEach(function (/** @type {string} */ id) {
      if (ticks.indexOf(id) < 0) W.Grader.setTick(cid, sid, aid, id, true);
    });
    ticks.forEach(function (/** @type {string} */ id) {
      if (want.indexOf(id) < 0) W.Grader.setTick(cid, sid, aid, id, false);
    });
    return true;
  }
  /* The question, naming the row and the piece, in the desktop's words (G3). */
  function title(/** @type {string} */ cid, /** @type {any} */ a, /** @type {string} */ row) {
    return 'Back to Group Grade on ' + R.rowName(cid, a, row) + ' in ' + (a.title || 'This Assignment') + '?';
  }

  return { held: held, source: source, title: title, sentence: sentence, restore: restore };
})();

window.MGroupRowBack = MGroupRowBack; // bridge until the classic files that read it import it
