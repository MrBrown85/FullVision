// @ts-check
/* crit-own.js — the phone's Line for One Student (Nov 24 2026): on a pair or
   group's card, a line under a rubric criterion's comment for one member
   alone (rubric_score.own_comment; the desktop's is teacher/crit-comment.js).
   tab-grade.js draws it through html, and passes its taps, typing and
   leaving here. */
import { readGroupOf } from '../data-api/groupRows.ts';
import { type RowId, type StudentId, toRowId } from '../data-api/ids.ts';
import { giveRowComment, readBoxes } from '../data-api/marking.ts';
import { type Cell, readMark } from '../data-api/marks.ts';
import { isOwnRow } from '../data-api/rowsApart.ts';
import type { Student } from '../data-api/students.ts';
import { cellOf, firstNameOf, studentAt } from './grade-shared.ts';

const _said = (cell: Cell, rowId: RowId) => readBoxes(cell.classId, cell.studentId, cell.assessmentId).rows[rowId];
/** The comment under a criterion, '' for none. */
export const _critComment = (cell: Cell, rowId: RowId): string => _said(cell, rowId)?.comment || '';
const _ownLine = (cell: Cell, rowId: RowId): string => _said(cell, rowId)?.own || '';

export const MCritOwn = (function () {
  'use strict';

  // What tab-grade.js lends (configure, at its load).
  type CritOwnDeps = {
    syncReturnBar: (scrolled?: boolean) => void;
    fit: (el: HTMLElement) => void;
    timers: Record<string, number>;
  };
  let _deps: CritOwnDeps = { syncReturnBar: function () {}, fit: function () {}, timers: {} };
  function configure(deps: CritOwnDeps) {
    _deps = deps;
  }
  function _esc(s: string) {
    return window.MComponents.esc(s);
  }

  /* On pair or group work, a line under the criterion's comment for one
     member alone (rubric_score.own_comment, as the desktop's Line for One
     Student): it prints only on their sheet and shows only on their page,
     and the group's grade is never copied over it. On a group's card the
     members who take its grade (not Missing or Excused) each have a name
     under the comment; tapped, it opens that member's box. */
  function _critOwnMembers(cell: Cell, rowId: RowId): { group: boolean; own?: boolean; ids: readonly StudentId[] } {
    const group = readGroupOf(cell.classId, cell.studentId, cell.assessmentId);
    if (!group || group.separate.includes(cell.studentId)) return { group: false, ids: [cell.studentId] };
    // A row that is the member's own (graded for each student, or they are
    // apart on it; grade-group-rows.js): the line is theirs alone.
    if (isOwnRow(cell, rowId)) return { group: false, own: true, ids: [cell.studentId] };
    const separate = group.separate;
    return {
      group: true,
      // Not a member apart on this row: their line is in their own part, under their own row.
      ids: group.members.filter(function (m) {
        const theirs = { ...cell, studentId: m };
        return !separate.includes(m) && !readMark(theirs).locked && !isOwnRow(theirs, rowId);
      }),
    };
  }
  // Whether anyone whose line shows on this row has one.
  function _hasLines(cell: Cell, rowId: RowId) {
    return _critOwnMembers(cell, rowId).ids.some(function (m) {
      return !!_ownLine({ ...cell, studentId: m }, rowId);
    });
  }
  /* One member's box: named "<Name> Only", or not named on a row that is the
     member's own (their part of a group's split card already names them). */
  // html-safe: names and lines go through MC.esc; ids are ids; the rest is fixed markup.
  function _critOwnBoxHtml(st: Student | null, cell: Cell, rowId: RowId, text: string, own: boolean) {
    return (
      '<label class="m-crit-own"' +
      (text ? '' : ' hidden') +
      '>' +
      (own ? '' : '<span class="m-crit-own-label">' + _esc((st ? st.name : '') + ' Only') + '</span>') +
      '<textarea class="m-crit-own-input" rows="1" maxlength="500" placeholder="' +
      _esc('Only on ' + firstNameOf(st) + '\u2019s sheet and page') +
      '" data-sid="' +
      cell.studentId +
      '" data-aid="' +
      cell.assessmentId +
      '" data-critid="' +
      rowId +
      '">' +
      _esc(text) +
      '</textarea></label>'
    );
  }
  // html-safe: names and lines go through MC.esc; ids are ids; _critOwnBoxHtml is checked; the rest is fixed markup.
  function _critOwnHtml(cell: Cell, rowId: RowId) {
    const who = _critOwnMembers(cell, rowId);
    let html = '';
    let buttons = '';
    let any = false;
    who.ids.forEach(function (m) {
      const st = studentAt(cell.classId, m);
      const theirs = { ...cell, studentId: m };
      const text = _ownLine(theirs, rowId);
      if (text) any = true;
      if (!text && !who.group && !who.own) return;
      html += _critOwnBoxHtml(st, theirs, rowId, text, !!who.own);
      if (who.group)
        buttons +=
          '<button type="button" class="m-crit-own-btn" data-action="m-grade-crit-own" data-own="' +
          m +
          '"' +
          (text ? ' hidden' : '') +
          '>' +
          _esc(firstNameOf(st)) +
          '</button>';
    });
    if (!html) return '';
    const open = any || !!_critComment(cell, rowId);
    return (
      '<div class="m-crit-own-wrap' +
      (who.own ? ' is-own' : '') +
      '"' +
      (open ? '' : ' hidden') +
      '>' +
      html +
      (buttons
        ? '<div class="m-crit-each"><span class="m-crit-each-label">Line for One Student</span>' + buttons + '</div>'
        : '') +
      '</div>'
    );
  }
  // A member's name tapped: their box opens, the cursor in it.
  function openCritOwn(btn: HTMLElement) {
    const wrap: HTMLElement | null = btn.closest('.m-crit-own-wrap');
    const box: HTMLTextAreaElement | null =
      wrap && wrap.querySelector('.m-crit-own-input[data-sid="' + btn.dataset.own + '"]');
    if (!box) return;
    (box.closest('.m-crit-own') as HTMLElement).hidden = false;
    btn.hidden = true;
    box.focus();
  }
  /* The comment button on a member's own row (grade-group-rows.js): it opens
     their line, the cursor in it. False on any other row. */
  function openOwnRow(btn: HTMLElement) {
    const group: HTMLElement | null = btn.closest('.m-crit-group');
    const wrap: HTMLElement | null = group && group.querySelector('.m-crit-own-wrap.is-own');
    const box: HTMLTextAreaElement | null = wrap && wrap.querySelector('.m-crit-own-input');
    if (!box) return false;
    (wrap as HTMLElement).hidden = false;
    (box.closest('.m-crit-own') as HTMLElement).hidden = false;
    box.focus();
    return true;
  }
  function _saveCritOwn(cid: string, el: HTMLTextAreaElement) {
    const key = 'own:' + el.dataset.sid + ':' + el.dataset.aid + ':' + el.dataset.critid;
    clearTimeout(_deps.timers[key]);
    delete _deps.timers[key];
    const cell = cellOf(cid, el.dataset.sid as string, el.dataset.aid as string);
    const rowId = toRowId(el.dataset.critid);
    const said = _said(cell, rowId);
    const text = el.value.trim();
    if (!said || text === said.own) return;
    giveRowComment(cell, rowId, 'own', text);
    const group = el.closest('.m-crit-group');
    const btn = group && group.querySelector('.m-crit-comment-btn');
    const card: HTMLElement | null = el.closest('.m-swiper-card');
    if (btn && card) {
      // Whose row it is: the member's own on a group's split card, else the card's.
      const theirs = cellOf(cid, ((group as Element).getAttribute('data-sid') || card.dataset.sid)!, cell.assessmentId);
      btn.classList.toggle('is-on', !!_critComment(theirs, rowId) || _hasLines(theirs, rowId));
    }
    _deps.syncReturnBar();
  }
  // Left empty: back behind the member's name.
  function _closeEmptyCritOwn(el: HTMLTextAreaElement) {
    if (el.value.trim()) return;
    const label: HTMLElement | null = el.closest('.m-crit-own');
    const wrap: HTMLElement | null = el.closest('.m-crit-own-wrap');
    if (wrap && wrap.classList.contains('is-own')) return void (wrap.hidden = true);
    const btn: HTMLElement | null = wrap && wrap.querySelector('.m-crit-own-btn[data-own="' + el.dataset.sid + '"]');
    if (!btn) return;
    (label as HTMLElement).hidden = true;
    btn.hidden = false;
  }

  // Typed in: saves a moment after the last key.
  function input(cid: string, el: HTMLTextAreaElement) {
    _deps.fit(el);
    const key = 'own:' + el.dataset.sid + ':' + el.dataset.aid + ':' + el.dataset.critid;
    clearTimeout(_deps.timers[key]);
    _deps.timers[key] = setTimeout(function () {
      _saveCritOwn(cid, el);
    }, 800);
  }

  return {
    configure: configure,
    html: _critOwnHtml,
    hasLines: _hasLines,
    open: openCritOwn,
    openOwnRow: openOwnRow,
    save: _saveCritOwn,
    closeEmpty: _closeEmptyCritOwn,
    input: input,
  };
})();

window.MCritOwn = MCritOwn; // bridge until the classic files that read it import it
