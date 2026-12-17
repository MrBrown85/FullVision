// @ts-check
/* grade-group-moves.js — moving a member of a pair or group in and out of the group's grade on the phone: for the
   whole piece (Grade Separately, Back to Group Grade; moved here from tab-grade.js) and for one row (G4 of
   docs/plans/graded-for-plan.md, rule 7). A row of the group's has ⋯ with "Grade <Name> Separately on <Row>" for each
   member; a member's row they are apart on has ⋯ with Back to Group Grade on <Row> (the desktop's words, G3). Putting a member back can move a mark,
   so it asks first, naming what moves, and the toast after it offers Undo (Colin, Nov 16). Taking a member apart
   moves no mark and asks nothing. When the data layer refuses because the piece's rubric is not loaded, a toast
   says so. The rows themselves are drawn by grade-group-rows.js; the writes go through the Grader
   (shared/grader.js, Grader.apartOnRow on a row). */
export const MGroupMoves = (function () {
  'use strict';

  /** @type {any} */
  var W = window;
  var R = W.MGroupRows;
  var B = W.MGroupRowBack;
  var MC = W.MComponents;

  function _redraw(/** @type {string} */ cid, /** @type {string} */ aid) {
    W.MGrade.refreshSwiper(cid, aid);
  }
  function _refused(/** @type {string} */ cid, /** @type {any} */ a) {
    if (R.blocked(cid, a)) MC.showToast(R.NOT_LOADED, { low: true });
  }

  /* ── The whole piece ────────────────────────────────────────── */

  function gradeSeparately(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
    MC.dismissSheet();
    W.Grader.gradeSeparately(cid, aid, sid);
    MC.haptic();
    _redraw(cid, aid);
  }

  /* What Back to Group Grade replaces: the whole grade; on a split piece only the group's rows (and the Overall
     Comment, which is the group's), named. */
  function _replaced(/** @type {string} */ cid, /** @type {any} */ a, /** @type {any} */ st, /** @type {any} */ group) {
    var who = collabGroupLabel(group);
    var rows = groupRowIds(cid, a);
    var mine = (rows || []).filter(function (/** @type {string} */ r) {
      return isRowForEachStudent(cid, a, r) || isApartOnRow(cid, a, st.id, r);
    });
    if (!mine.length)
      return R._first(st) + '’s own levels, comments and Overall Comment will be replaced by ' + who + '’s.';
    var theirs = /** @type {string[]} */ (rows)
      .filter(function (/** @type {string} */ r) {
        return mine.indexOf(r) < 0;
      })
      .map(function (/** @type {string} */ r) {
        return R.rowName(cid, a, r);
      });
    return theirs.length
      ? R._first(st) +
          '’s levels and comments on ' +
          _list(theirs) +
          ', and the Overall Comment, will be replaced by ' +
          who +
          '’s.'
      : R._first(st) + '’s Overall Comment will be replaced by ' + who + '’s.';
  }
  function _list(/** @type {string[]} */ names) {
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  // Back to Group Grade asks first: it replaces the member's own grade.
  // html-safe: the sentence goes through _esc; ids are ours; labels are fixed words
  function confirmBackToGroup(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
    var a = R._a(cid, aid);
    var st = R._st(cid, sid);
    var group = getCollabGroupOf(a, sid);
    if (!st || !group) return;
    // Nobody to copy from: nothing is replaced, so nothing to ask.
    if (!backToGroupGradeSource(cid, aid, sid)) return backToGroup(cid, aid, sid);
    MC.presentSheet(
      '<div class="m-group-sheet">' +
        '<div class="m-group-sheet-title is-question">Back to Group Grade?</div>' +
        '<p class="m-group-sheet-text">' +
        R._esc(_replaced(cid, a, st, group)) +
        '</p>' +
        '<button class="m-group-sheet-btn" data-action="m-grade-rejoin-yes" data-sid="' +
        sid +
        '" data-aid="' +
        aid +
        '">Back to Group Grade</button>' +
        '<button class="m-group-sheet-btn m-group-sheet-cancel" data-action="m-sheet-cancel">Cancel</button>' +
        '</div>',
      { half: true },
    );
  }
  function backToGroup(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
    MC.dismissSheet();
    W.Grader.backToGroupGrade(cid, aid, sid);
    var a = R._a(cid, aid);
    if (isGradedSeparately(a, sid)) _refused(cid, a);
    MC.haptic();
    _redraw(cid, aid);
  }

  /* ── One row ────────────────────────────────────────────────── */

  /* A row's ⋯, as the phone's other ⋯ sheets: the row's name, then on a group row "Grade <Name> Separately on
     <Row>" for each member who is not apart on it, or on a member's row "Back to Group Grade on <Row>" (the
     desktop's words, G3). */
  // html-safe: names go through _esc; ids are ours; labels are fixed words
  function openRow(/** @type {Element} */ btn) {
    var ctx = W.MGrade.moreContext();
    var aid = btn.getAttribute('data-aid') || '';
    var row = btn.getAttribute('data-row') || '';
    var sid = btn.getAttribute('data-sid') || '';
    if (!ctx || ctx.a.id !== aid || !ctx.unit.view) return;
    var cid = ctx.cid;
    var ids = ' data-aid="' + aid + '" data-row="' + row + '"';
    var item = function (/** @type {string} */ action, /** @type {string} */ m, /** @type {string} */ label) {
      return (
        '<button type="button" class="m-more-btn" data-action="' +
        action +
        '" data-sid="' +
        m +
        '"' +
        ids +
        '>' +
        R._esc(label) +
        '</button>'
      );
    };
    var name = R.rowName(cid, ctx.a, row);
    var html = '<div class="m-group-sheet-title">' + R._esc(name) + '</div>';
    if (sid) html += item('m-gr-back', sid, 'Back to Group Grade on ' + name);
    else
      ctx.unit.view.linked.forEach(function (/** @type {string} */ m) {
        var st = R._st(cid, m);
        if (st && !isApartOnRow(cid, ctx.a, m, row))
          html += item('m-gr-apart', m, 'Grade ' + displayNameWithLast(st) + ' Separately on ' + name);
      });
    MC.presentSheet('<div class="m-more-sheet m-gr-sheet">' + html + '</div>', { half: true });
  }

  function apart(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {string} */ sid,
    /** @type {string} */ row,
  ) {
    MC.dismissSheet();
    if (!W.Grader.apartOnRow(cid, aid, sid, row, true)) return _refused(cid, R._a(cid, aid));
    MC.haptic();
    _redraw(cid, aid);
  }

  /* Back to Group Grade on one row: asks first when the group's mark would change what `sid` holds there (G1's
     answers, through grade-group-row-back.js), naming the piece and what moves. */
  function back(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {string} */ sid,
    /** @type {string} */ row,
  ) {
    MC.dismissSheet();
    var a = R._a(cid, aid);
    var st = R._st(cid, sid);
    if (!a || !st) return;
    var mine = B.held(cid, a, sid, row);
    var from = B.source(cid, a, sid, row);
    var go = function () {
      _back(cid, a, st, row, mine);
    };
    if (!from) return go();
    var opener = document.querySelector('#m-swiper .m-gr-more[data-row="' + row + '"][data-sid="' + sid + '"]');
    // After the sheet that offered it has gone, so the question is not shut with it.
    setTimeout(function () {
      MC.confirmSheet(
        B.title(cid, a, row),
        B.sentence(cid, a, st, row, mine, B.held(cid, a, from, row)),
        'Back to Group Grade',
        go,
        opener,
      );
    }, 240);
  }
  function _back(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {any} */ st,
    /** @type {string} */ row,
    /** @type {any} */ mine,
  ) {
    if (!W.Grader.apartOnRow(cid, a.id, st.id, row, false)) return _refused(cid, a);
    MC.haptic();
    _redraw(cid, a.id);
    MC.showToast(displayNameWithLast(st) + ' Back to Group Grade on ' + R.rowName(cid, a, row), {
      low: true,
      onUndo: function () {
        _undoBack(cid, a.id, st, row, mine);
      },
    });
  }
  /* Undo: apart on the row again with what they held. Said plainly when it can't be done. */
  function _undoBack(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {any} */ st,
    /** @type {string} */ row,
    /** @type {any} */ mine,
  ) {
    var a = R._a(cid, aid);
    if (!B.restore(cid, aid, st.id, row, mine)) {
      if (a && R.blocked(cid, a)) return _refused(cid, a);
      return MC.showToast('Undo could not put ' + R._first(st) + '’s mark back, so nothing was changed.', {
        low: true,
      });
    }
    _redraw(cid, aid);
  }

  /* ── Missing and Excused ────────────────────────────────────── */

  /* Why Missing and Excused can't be picked for `sid` (grade-look.js's ⋯ sheet), or '': the piece's rubric is not
     loaded; a member has levels or comments on rows of their own; one student has a score or comment. */
  // html-safe: names go through _esc; the rest is fixed markup
  function statusHint(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {string} */ sid,
    /** @type {boolean} */ single,
  ) {
    var say = function (/** @type {string} */ text) {
      return '<div class="m-more-hint">' + R._esc(text) + '</div>';
    };
    if (isLinkedGroupMember(cid, a.id, sid) && R.blocked(cid, a))
      return say(R.NOT_LOADED.split(',')[0] + ', so Missing and Excused can’t be set yet.');
    if (single) return ''; // no grey sentence: Missing and Excused are greyed out while a score or comment is there
    // G1's answer decides; the sentence names the member's own rows that hold something.
    if (!_ownGroupRowsHeld(cid, a.id, sid)) return '';
    var first = R._first(R._st(cid, sid));
    var names = (groupRowIds(cid, a) || [])
      .filter(function (/** @type {string} */ r) {
        return (isRowForEachStudent(cid, a, r) || isApartOnRow(cid, a, sid, r)) && _rowHeld(cid, a, sid, r);
      })
      .map(function (/** @type {string} */ r) {
        return R.rowName(cid, a, r);
      });
    if (!names.length) return say('Clear ' + first + '’s own rows to mark Missing or Excused.');
    return say('Clear ' + first + '’s ' + _list(names) + ' to mark Missing or Excused.');
  }
  /* A row that holds something of `sid`'s that keeps Missing and Excused off: a level, a comment, a Went Beyond
     note or a line of their own (as G1's _ownGroupRowsHeld reads each row). */
  function _rowHeld(
    /** @type {string} */ cid,
    /** @type {any} */ a,
    /** @type {string} */ sid,
    /** @type {string} */ r,
  ) {
    var e = B.held(cid, a, sid, r).entry;
    return !!e && (isScoreEntered(a, e) || !!e.critNote || !!e.critBeyond || !!e.critOwn);
  }

  document.addEventListener('click', function (e) {
    var hit = e.target instanceof Element ? e.target.closest('[data-action]') : null;
    if (!hit) return;
    /** @type {Element} */
    var target = hit;
    var action = target.getAttribute('data-action');
    var at = function (/** @type {string} */ k) {
      return target.getAttribute('data-' + k) || '';
    };
    var ctx = action && action.indexOf('m-gr-') === 0 ? W.MGrade.moreContext() : null;
    if (action === 'm-gr-row') return openRow(target);
    if (!ctx) return;
    if (action === 'm-gr-apart') return apart(ctx.cid, at('aid'), at('sid'), at('row'));
    if (action === 'm-gr-back') return back(ctx.cid, at('aid'), at('sid'), at('row'));
  });

  return {
    gradeSeparately: gradeSeparately,
    confirmBackToGroup: confirmBackToGroup,
    backToGroup: backToGroup,
    openRow: openRow,
    statusHint: statusHint,
  };
})();

window.MGroupMoves = MGroupMoves; // bridge until the classic files that read it import it
