// @ts-check
/* grade-group-rows.js — the phone grader on a pair or group piece whose rows are graded two ways (G4 of
   docs/plans/graded-for-plan.md; docs/decisions/2026-12-02-group-rows-and-student-rows.md; Colin approved the
   board Dec 2). The card has a part headed The Group with the group's rows, marked once and copied to every
   member, then a part per member, headed by their name and the grade the piece gives them (shared/calc.js),
   with the rows graded for each student and the rows they are marked on their own for. A group row's ⋯ has
   "Grade <Name> Separately on <Row>" for each member; that member's row's ⋯ has "Back to Group Grade on <Row>",
   which asks first
   when a mark would move and offers Undo. A piece with neither key looks as it always has.

   Also here, moved from tab-grade.js: Grade Separately and Back to Group Grade for a whole member, and why
   Missing and Excused can't be picked. tab-grade.js draws the rows (configure) and calls in. */
export const MGroupRows = (function () {
  'use strict';

  /** @type {any} */
  var W = window;
  /** @type {any} */
  var _deps = {
    critRow: function () {
      return '';
    },
    tagRow: function () {
      return '';
    },
  };
  function configure(/** @type {any} */ deps) {
    Object.keys(deps || {}).forEach(function (k) {
      _deps[k] = deps[k];
    });
  }

  // Said when the data layer refuses because the piece's rubric is not loaded (it then moves nothing).
  var NOT_LOADED = 'The rubric for this piece has not loaded yet, so nothing was changed. Try again in a moment.';

  function _esc(/** @type {string} */ s) {
    return W.MComponents.esc(s);
  }
  function _st(/** @type {string} */ cid, /** @type {string} */ sid) {
    return (getStudents(cid) || []).find(function (/** @type {any} */ x) {
      return x.id === sid;
    });
  }
  function _first(/** @type {any} */ st) {
    return st ? displayNameFirst(st) || displayName(st) : '';
  }
  function _a(/** @type {string} */ cid, /** @type {string} */ aid) {
    return (getAssessments(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === aid;
    });
  }

  /* True when `a` carries the two keys but its rows can't be worked out (its rubric is not loaded): the group's
     copy then writes no member. G1's own answer (shared/data-group-rows.js _groupRowsBlocked, fail closed). */
  function blocked(/** @type {string} */ cid, /** @type {any} */ a) {
    return !!a && _groupRowsBlocked(cid, a);
  }

  /* Whose rows row `rowId` is on a card: 'each' (graded for each student), or the members apart on it. */
  function _apartOn(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {string[]} */ linked,
    /** @type {string} */ rowId,
  ) {
    return linked.filter(function (m) {
      return isApartOnRow(cid, a, m, rowId);
    });
  }

  /* True on a group's card when a row of the piece is graded for each student or a member is apart on one. */
  function on(/** @type {string} */ cid, /** @type {any} */ a, /** @type {any} */ unit) {
    if (!unit || !unit.view || !a) return false;
    var rows = groupRowIds(cid, a);
    return (
      !!rows &&
      rows.some(function (/** @type {string} */ r) {
        return isRowForEachStudent(cid, a, r) || _apartOn(cid, a, unit.view.linked, r).length > 0;
      })
    );
  }

  /* A row's name: its criterion's, or its competency's. */
  function rowName(/** @type {string} */ cid, /** @type {any} */ a, /** @type {string} */ rowId) {
    var info = scoreKeyInfo(cid, a, rowId);
    return (info && info.label) || '';
  }

  // The ⋯ beside a row: a group row's (no sid) or a member's row they are apart on.
  // html-safe: the name goes through _esc; ids are ours; the icon is fixed markup
  function _moreBtn(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {string} */ rowId,
    /** @type {string} */ sid,
  ) {
    return (
      '<button type="button" class="m-gr-more" data-action="m-gr-row" data-aid="' +
      a.id +
      '" data-row="' +
      rowId +
      '"' +
      (sid ? ' data-sid="' + sid + '"' : '') +
      ' aria-label="' +
      _esc('More for ' + rowName(cid, a, rowId)) +
      '">' +
      W.MComponents.ICONS.more +
      '</button>'
    );
  }

  // One row, drawn for `sid` by tab-grade.js: a rubric criterion, or a competency.
  function _row(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {string} */ sid,
    /** @type {string} */ rowId,
    /** @type {string} */ more,
  ) {
    var st = _st(cid, sid);
    if (!st) return '';
    var rubric = a.rubricId ? getRubricById(cid, a.rubricId) : null;
    if (!rubric) return _deps.tagRow(cid, st, a, rowId, null, more);
    var crit = (rubric.criteria || []).find(function (/** @type {any} */ c) {
      return c && c.id === rowId;
    });
    return crit ? _deps.critRow(cid, st, a, rubric, crit, more) : '';
  }

  /* The grade the piece gives `sid`, as the desktop's Students in This Group says it: the level's word (calc.js
     levelWord, none in a Letter class) and the figure calc.js gives it in the class's grading style ("Proficient
     (3.0)"); Missing or Excused; nothing yet. */
  function _overall(/** @type {string} */ cid, /** @type {any} */ a, /** @type {string} */ sid) {
    var cell = assessmentCellValue(cid, sid, a);
    if (cell.kind === 'status') {
      // A score kept under Missing or Excused follows it (teacher/held-score.js).
      const held = assessmentCellValue(cid, sid, a, true);
      const kept = held.kind !== 'none' && held.kind !== 'dibels' ? ' \u00b7 ' + held.text : '';
      return { text: (cell.status === 'NS' ? 'Missing' : 'Excused') + kept, tone: '' };
    }
    if (cell.kind !== 'level') return { text: '', tone: '' };
    var word = levelWord(cid, cell.level);
    var tone = String(Math.max(1, Math.min(4, roundLevel(cell.level))));
    return { text: word ? word + ' (' + cell.text + ')' : cell.text, tone: tone };
  }

  // A part's head: The Group's faces, or a member's face, name and grade.
  // html-safe: names go through _esc; colours through cssColor; ids are ours
  function _face(/** @type {any} */ st) {
    return (
      '<span class="m-gr-av" style="background:' +
      cssColor(W.MComponents.avatarColor(st.id)) +
      '" aria-hidden="true">' +
      _esc(W.MComponents.avatarInitials(st)) +
      '</span>'
    );
  }
  function _head(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {string[]} */ ids,
    /** @type {string} */ name,
  ) {
    var faces = ids
      .map(function (m) {
        var st = _st(cid, m);
        return st ? _face(st) : '';
      })
      .join('');
    var now = ids.length === 1 && name !== 'The Group' ? _overall(cid, a, ids[0]) : null;
    return (
      '<div class="m-gr-head"><span class="m-gr-faces">' +
      faces +
      '</span><span class="m-gr-name">' +
      _esc(name) +
      '</span>' +
      (now
        ? '<span class="m-gr-overall" data-sid="' +
          ids[0] +
          '" data-tone="' +
          now.tone +
          '">' +
          _esc(now.text) +
          '</span>'
        : '') +
      '</div>'
    );
  }

  /* The card's marks on a split piece: The Group's rows, each drawn for a member not apart on it (the card's own
     first), then each member with rows of their own. `today` (the card's marks as always) when the piece is not
     split; with a sentence above them when its rubric is not loaded. */
  // html-safe: _head, _row and _moreBtn are checked; names go through _esc
  function marks(
    /** @type {string} */ cid,
    /** @type {any} */ st,
    /** @type {any} */ a,
    /** @type {any} */ unit,
    /** @type {string} */ today,
  ) {
    if (unit && unit.view && blocked(cid, a))
      return (
        '<p class="m-gr-note">' +
        _esc(NOT_LOADED.split(',')[0] + ', so levels here are not copied to the group.') +
        '</p>' +
        today
      );
    if (!on(cid, a, unit)) return today;
    var rows = /** @type {string[]} */ (groupRowIds(cid, a));
    var linked = /** @type {string[]} */ (unit.view.linked);
    var order = [st.id].concat(linked.filter((/** @type {string} */ m) => m !== st.id));
    var group = rows
      .filter(r => !isRowForEachStudent(cid, a, r))
      .map(function (/** @type {string} */ r) {
        var apart = _apartOn(cid, a, linked, r);
        var who =
          order.find(m => apart.indexOf(m) < 0 && !isGroupWithheld(cid, m, a.id)) ||
          order.find(m => apart.indexOf(m) < 0);
        return who ? _row(cid, a, who, r, _moreBtn(cid, a, r, '')) : '';
      })
      .join('');
    var html = group ? '<div class="m-gr-part">' + _head(cid, a, linked, 'The Group') + group + '</div>' : '';
    linked.forEach(function (m) {
      var own = rows.filter(r => isRowForEachStudent(cid, a, r) || isApartOnRow(cid, a, m, r));
      var mst = _st(cid, m);
      if (!own.length || !mst) return;
      html +=
        '<div class="m-gr-part m-gr-member' +
        (isGroupWithheld(cid, m, a.id) ? ' is-held' : '') +
        '" data-sid="' +
        m +
        '">' +
        _head(cid, a, [m], displayNameWithLast(mst)) +
        own.map(r => _row(cid, a, m, r, isRowForEachStudent(cid, a, r) ? '' : _moreBtn(cid, a, r, m))).join('') +
        '</div>';
    });
    return html;
  }

  // After any write on the grading screen: each member's grade in their part's head.
  function paint() {
    var ctx = W.MGrade && W.MGrade.moreContext();
    if (!ctx) return;
    document.querySelectorAll('#m-swiper .m-gr-overall').forEach(function (el) {
      var now = _overall(ctx.cid, ctx.a, el.getAttribute('data-sid') || '');
      if (el.textContent !== now.text) el.textContent = now.text;
      el.setAttribute('data-tone', now.tone);
    });
  }

  return {
    configure: configure,
    on: on,
    blocked: blocked,
    marks: marks,
    paint: paint,
    rowName: rowName,
    NOT_LOADED: NOT_LOADED,
    _a: _a,
    _st: _st,
    _first: _first,
    _esc: _esc,
  };
})();

window.MGroupRows = MGroupRows; // bridge until the classic files that read it import it
