// @ts-check
/* ── assign-calendar-actions.js — what the calendar's menus do (B3) ────
   The bar's menu and the day's menu (drawn by AssignCalendarMenu) and the
   foot's hidden pieces and No Due Date, and what each item does: every
   one a change on the line, with Undo (AssignCalendarEdit.push), except
   Open, Duplicate and Delete…, which are the card menu's own actions. */
import type { CalendarPiece } from './assign-calendar-layout.ts';
export const AssignCalendarActions = (function () {
  'use strict';

  var G = window as any;

  function _M() {
    return G.AssignCalendarMenu;
  }
  function _E() {
    return G.AssignCalendarEdit;
  }
  function _st() {
    return G.AssignCalendar.state();
  }
  function _piece(aid: string) {
    return (
      _st().pieces.filter(function (p: CalendarPiece) {
        return p.id === aid;
      })[0] || null
    );
  }
  function _assessment(cid: string, aid: string) {
    return (G.getAssessments(cid) || []).find(function (a: FvAssessment) {
      return a && a.id === aid;
    });
  }
  function _day(n: number) {
    return _E().day(n);
  }
  function _q(s: string) {
    return '“' + (s || 'Untitled') + '”';
  }

  /* The heading: the module's colour, the title, its days in words
     ("Oct 30 to Nov 6, late until Nov 13"). */
  // html-safe: the title through esc; the days are dates in words; the colour is numbers
  function _head(p: CalendarPiece) {
    var D = G.AssignCalendarDraw;
    var days =
      p.d == null
        ? 'From ' + D.short(p.a) + ', no due date'
        : (p.a === p.d ? 'Due ' + D.short(p.d) : D.short(p.a) + ' to ' + D.short(p.d)) +
          (p.close === Infinity
            ? ', late work marked late'
            : p.close != null && isFinite(p.close)
              ? ', late until ' + D.short(p.close)
              : '');
    return (
      '<div class="acal-menu-head" aria-hidden="true"><span class="acal-sw" style="--acal-rgb:' +
      D.rgbOf(p.color) +
      '"></span><span class="acal-menu-words"><span class="acal-menu-title">' +
      G.esc(p.title || 'Untitled') +
      '</span><span class="acal-menu-days">' +
      days +
      '</span></span></div>' +
      _M().SEP
    );
  }

  // html-safe: choices' words through esc; values are ours
  function _lateSub(cid: string, p: CalendarPiece) {
    // The same choices, words and icons as the selection bar's (shared/late-work.js).
    var now = G.AssignCalendarSelbar.lateChoices(cid, p);
    var items = now.list
      .map(function (c: { value: string; icon: string; label: string; on: boolean }) {
        return _M()
          .item(
            'data-acal-m="late" data-v="' + G.esc(c.value) + '" aria-checked="' + c.on + '"',
            c.icon,
            G.esc(c.label),
          )
          .replace('role="menuitem"', 'role="menuitemradio"');
      })
      .join('');
    return _M().sub(G.LateWork.icon('late'), 'Late Work', G.esc(now.words), items);
  }

  // html-safe: module names through esc; ids through esc; colours are numbers
  function _moduleSub(cid: string, p: CalendarPiece) {
    var mods = G.getModules(cid) || [];
    if (!mods.length) return '';
    var D = G.AssignCalendarDraw;
    var one = function (id: string, name: string, color: string | null) {
      return _M()
        .item(
          'data-acal-m="module" data-v="' + G.esc(id) + '" aria-checked="' + (p.moduleId === id) + '"',
          '<span class="acal-sw" style="--acal-rgb:' + D.rgbOf(color) + '"></span>',
          G.esc(name),
        )
        .replace('role="menuitem"', 'role="menuitemradio"');
    };
    var items =
      one('', 'No Module', null) +
      mods
        .map(function (m: AssignModule) {
          return one(m.id, m.name || 'Untitled', m.color || '');
        })
        .join('');
    var now = mods.filter(function (m: AssignModule) {
      return m.id === p.moduleId;
    })[0];
    return _M().sub(_M().icons().folder, 'Module', G.esc(now ? now.name || 'Untitled' : 'No Module'), items);
  }

  /* The bar's menu, at (x, y). */
  // html-safe: built from the parts above and fixed words
  function barMenu(aid: string, x: number, y: number) {
    var cid = _st().cid;
    var p = _piece(aid);
    var a = cid && _assessment(cid, aid);
    if (!p || !a) return;
    _E().select(aid);
    var M = _M();
    var I = M.icons();
    var id = 'data-aid="' + G.esc(aid) + '"';
    var items =
      (G.LateWork.closedNow(cid, a)
        ? M.item('data-acal-m="reopen"', I.unlock, 'Reopen, Marked Late', '', 'is-strong')
        : '') +
      M.item('data-action="editAssess" data-acal-open ' + id, I.edit, 'Open') +
      M.item('data-action="dupeAssess" ' + id, I.copy, 'Duplicate') +
      M.SEP +
      (p.takes && p.d != null ? _lateSub(cid, p) : '') +
      _moduleSub(cid, p) +
      (p.d != null
        ? M.SEP +
          M.item('data-acal-m="later"', I.later, '1 Week Later', 'Due ' + _day(p.d + 7)) +
          M.item('data-acal-m="earlier"', I.earlier, '1 Week Earlier', 'Due ' + _day(p.d - 7)) +
          // Not on a piece with no date assigned: it would have neither date and leave the calendar.
          (p.noA ? '' : M.item('data-acal-m="nodue"', I.noDue, 'Remove Due Date'))
        : '') +
      M.SEP +
      M.item('data-acal-m="hide"', I.hide, 'Hide From Calendar') +
      M.SEP +
      M.item('data-action="deleteAssess" ' + id, I.trash, 'Delete…', '', 'is-delete');
    M.open('Actions for ' + G.esc(p.title || 'Untitled'), _head(p), items, x, y, 'bar:' + aid + ':' + _week(aid));
  }
  function _week(aid: string) {
    var el = document.querySelector('.acal-bar[data-aid="' + CSS.escape(aid) + '"]') as HTMLElement | null;
    return el
      ? String(el.dataset.acalF || '')
          .split(':')
          .pop()
      : '';
  }

  /* A day's menu, at (x, y). */
  // html-safe: fixed words and dates
  function dayMenu(n: number, x: number, y: number) {
    var cid = _st().cid;
    if (!cid) return;
    var off = !!G.AssignCalendarKeep.noSchool(cid)[String(n)];
    var M = _M();
    var I = M.icons();
    var items =
      M.item(
        'data-acal-m="' + (off ? 'school' : 'noschool') + '" data-v="' + n + '"',
        I.excused,
        off ? 'School Is On This Day' : 'No School This Day',
      ) + M.item('data-acal-m="newday" data-v="' + n + '"', I.plus, 'New Assessment on This Day');
    M.open(_day(n), '', items, x, y, 'day:' + n);
  }

  return { barMenu: barMenu, dayMenu: dayMenu, piece: _piece, assessment: _assessment, quote: _q };
})();

window.AssignCalendarActions = AssignCalendarActions; // bridge until the classic files that read it import it
