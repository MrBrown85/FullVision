// @ts-check
/* grade-group-moves.js — moving a member of a pair or group in and out of the group's grade on the phone: for the
   whole piece (Grade Separately, Back to Group Grade; moved here from tab-grade.js) and for one row (G4 of
   docs/plans/graded-for-plan.md, rule 7). A row of the group's has ⋯ with "Grade <Name> Separately on <Row>" for each
   member; a member's row they are apart on has ⋯ with Back to Group Grade on <Row> (the desktop's words, G3). Putting a member back can move a mark,
   so it asks first, naming what moves, and the toast after it offers Undo (Colin, Nov 16). Taking a member apart
   moves no mark and asks nothing. When the data layer refuses because the piece's rubric is not loaded, a toast
   says so. The rows themselves are drawn by grade-group-rows.js; the writes go through the Grader
   (shared/grader.js, Grader.apartOnRow on a row). */
import type { Assessment } from '../data-api/assessments.ts';
import {
  backToGroup as rejoin,
  backToGroupOnRow,
  gradeRowSeparately,
  gradeSeparately as separate,
  readGroupOf,
  readGroupSource,
} from '../data-api/groupRows.ts';
import { toClassId, toRowId } from '../data-api/ids.ts';
import type { Student } from '../data-api/students.ts';
import { lastChange, undoChange } from '../data-api/undo.ts';
import { rowBackQuestion } from '../features/grader/model/rowBack.ts';
import { cellOf, firstNameOf, pieceAt, studentAt } from './grade-shared.ts';

export const MGroupMoves = (function () {
  'use strict';

  const W = window;
  const R = W.MGroupRows;
  const MC = W.MComponents;

  function _redraw(cid: string, aid: string) {
    W.MGrade.refreshSwiper(cid, aid);
  }
  function _refused(cid: string, aid: string) {
    if (R.blocked(cid, { id: aid })) MC.showToast(R.NOT_LOADED, { low: true });
  }

  /* ── The whole piece ────────────────────────────────────────── */

  function gradeSeparately(cid: string, aid: string, sid: string) {
    MC.dismissSheet();
    separate(cellOf(cid, sid, aid));
    MC.haptic();
    _redraw(cid, aid);
  }

  /* What Back to Group Grade replaces: the whole grade; on a split piece only the group's rows (and the Overall
     Comment, which is the group's), named. */
  function _replaced(cid: string, a: Assessment, st: Student, who: string) {
    const split = R.split(cid, a.id);
    const name = firstNameOf(st);
    const known = split && !split.isUnknown ? split : null;
    const theirs = known ? a.rows.filter(({ id }) => !R.isTheirs(known!, st.id, id)) : a.rows;
    if (theirs.length === a.rows.length)
      return name + '’s own levels, comments and Overall Comment will be replaced by ' + who + '’s.';
    return theirs.length
      ? name +
          '’s levels and comments on ' +
          _list(theirs.map(row => row.name)) +
          ', and the Overall Comment, will be replaced by ' +
          who +
          '’s.'
      : name + '’s Overall Comment will be replaced by ' + who + '’s.';
  }
  function _list(names: string[]) {
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  // Back to Group Grade asks first: it replaces the member's own grade.
  // html-safe: the sentence goes through _esc; ids are ours; labels are fixed words
  function confirmBackToGroup(cid: string, aid: string, sid: string) {
    const a = pieceAt(cid, aid);
    const st = studentAt(cid, sid);
    const group = a && st && readGroupOf(toClassId(cid), st.id, a.id);
    if (!a || !st || !group) return;
    // Nobody to copy from: nothing is replaced, so nothing to ask.
    if (!readGroupSource(toClassId(cid), st.id, a.id)) return backToGroup(cid, aid, sid);
    MC.presentSheet(
      '<div class="m-group-sheet">' +
        '<div class="m-group-sheet-title is-question">Back to Group Grade?</div>' +
        '<p class="m-group-sheet-text">' +
        R._esc(_replaced(cid, a, st, group.name)) +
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
  function backToGroup(cid: string, aid: string, sid: string) {
    MC.dismissSheet();
    if (!rejoin(cellOf(cid, sid, aid))) _refused(cid, aid);
    MC.haptic();
    _redraw(cid, aid);
  }

  /* ── One row ────────────────────────────────────────────────── */

  /* A row's ⋯, as the phone's other ⋯ sheets: the row's name, then on a group row "Grade <Name> Separately on
     <Row>" for each member who is not apart on it, or on a member's row "Back to Group Grade on <Row>" (the
     desktop's words, G3). */
  // html-safe: names go through _esc; ids are ours; labels are fixed words
  function openRow(btn: Element) {
    const ctx = W.MGrade.moreContext();
    const aid = btn.getAttribute('data-aid') || '';
    const row = btn.getAttribute('data-row') || '';
    const sid = btn.getAttribute('data-sid') || '';
    if (!ctx || ctx.a.id !== aid || !ctx.unit.view) return;
    const cid = ctx.cid;
    const ids = ' data-aid="' + aid + '" data-row="' + row + '"';
    const item = function (action: string, m: string, label: string) {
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
    const name = R.rowName(cid, ctx.a, row);
    let html = '<div class="m-group-sheet-title">' + R._esc(name) + '</div>';
    if (sid) html += item('m-gr-back', sid, 'Back to Group Grade on ' + name);
    else
      ctx.unit.view.linked.forEach(function (m) {
        const st = studentAt(cid, m);
        const split = R.split(cid, aid);
        if (st && !(split && R.isApart(split, m, toRowId(row))))
          html += item('m-gr-apart', m, 'Grade ' + st.name + ' Separately on ' + name);
      });
    MC.presentSheet('<div class="m-more-sheet m-gr-sheet">' + html + '</div>', { half: true });
  }

  function apart(cid: string, aid: string, sid: string, row: string) {
    MC.dismissSheet();
    if (!gradeRowSeparately(cellOf(cid, sid, aid), toRowId(row))) return _refused(cid, aid);
    MC.haptic();
    _redraw(cid, aid);
  }

  /* Back to Group Grade on one row: asks first when the group's mark would change what `sid` holds there, naming the
     piece and what moves (features/grader/model/rowBack.ts). */
  function back(cid: string, aid: string, sid: string, row: string) {
    MC.dismissSheet();
    const a = pieceAt(cid, aid);
    const st = studentAt(cid, sid);
    if (!a || !st) return;
    const asks = rowBackQuestion(cellOf(cid, sid, aid), toRowId(row), a.title);
    const go = () => _back(cid, aid, st as Student, row);
    if (!asks) return go();
    const { title, message, yes } = asks;
    const opener = document.querySelector('#m-swiper .m-gr-more[data-row="' + row + '"][data-sid="' + sid + '"]');
    // After the sheet that offered it has gone, so the question is not shut with it.
    setTimeout(function () {
      MC.confirmSheet(title, message, yes, go, opener as HTMLElement | null);
    }, 240);
  }
  function _back(cid: string, aid: string, st: Student, row: string) {
    const cell = cellOf(cid, st.id, aid);
    if (!backToGroupOnRow(cell, toRowId(row))) return _refused(cid, aid);
    const change = lastChange(cell.classId);
    MC.haptic();
    _redraw(cid, aid);
    MC.showToast(st.name + ' Back to Group Grade on ' + R.rowName(cid, { id: aid }, row), {
      low: true,
      // Apart on the row again with what they held. Said plainly when it can't be done.
      onUndo: function () {
        if (change && undoChange(change)) return _redraw(cid, aid);
        if (R.blocked(cid, { id: aid })) return _refused(cid, aid);
        MC.showToast('Undo could not put ' + firstNameOf(st) + '’s mark back, so nothing was changed.', { low: true });
      },
    });
  }

  document.addEventListener('click', function (e) {
    const hit = e.target instanceof Element ? e.target.closest('[data-action]') : null;
    if (!hit) return;
    const target: Element = hit;
    const action = target.getAttribute('data-action');
    const at = function (k: string) {
      return target.getAttribute('data-' + k) || '';
    };
    const ctx = action && action.indexOf('m-gr-') === 0 ? W.MGrade.moreContext() : null;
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
  };
})();

window.MGroupMoves = MGroupMoves; // bridge until the classic files that read it import it
