// @ts-check
/* team-change-move.js — how Change Groups (team-change.js) moves a student and saves: a drag between
   columns, or the menu on the student (Move To…, for a touch screen and for the keyboard); New Group; the
   three ways to work; Save Groups. A moved student glides from where they were to where they land (about
   200 ms, none under Reduce Motion), and takes no click while it glides. Nothing fades in. Behind the build
   flag workTogether.

   TeamChangeMove.wire(dlg, S, draw, setResult, helpers)   listens on the open dialog
   TeamChangeMove.snap(el) / glide(el, snap)               where each student stood, then slide them there
   TeamChangeMove.closeMenu()                              true when a menu was open and is closed */
import { TeamTeacherModel } from './team-teacher-model.js';

export const TeamChangeMove = (function () {
  'use strict';

  var GLIDE_MS = 200;
  var ARROW =
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 8h11M9 3.5L13.5 8 9 12.5"/></svg>';
  var PLUS =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg>';
  var OUT =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M17 8h5"></path></svg>';

  /** @type {HTMLElement | null} */
  var _menu = null;

  function closeMenu() {
    if (!_menu) return false;
    _menu.remove();
    _menu = null;
    return true;
  }

  /** @param {Element} el @returns {Record<string, { x: number, y: number }>} */
  function snap(el) {
    /** @type {Record<string, { x: number, y: number }>} */
    var out = {};
    el.querySelectorAll('[data-team-sid]').forEach(function (m) {
      var r = m.getBoundingClientRect();
      out[m.getAttribute('data-team-sid') || ''] = { x: r.left, y: r.top };
    });
    return out;
  }

  /** @param {Element} el @param {Record<string, { x: number, y: number }>} was */
  function glide(el, was) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // Reduce Motion: fade up where it is
    el.querySelectorAll('[data-team-sid]').forEach(function (node) {
      var m = /** @type {HTMLElement} */ (node);
      var from = was[m.getAttribute('data-team-sid') || ''];
      if (!from || !m.animate) return;
      var r = m.getBoundingClientRect();
      var dx = from.x - r.left;
      var dy = from.y - r.top;
      if (!dx && !dy) return;
      if (calm) return void (window.MotionSafety && window.MotionSafety.fade(m));
      m.classList.add('is-gliding');
      var a = m.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], {
        duration: GLIDE_MS,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
      });
      a.onfinish = function () {
        m.classList.remove('is-gliding');
      };
    });
  }

  /** @param {any} S @param {string} sid @param {number | 'new' | 'none'} to @param {() => void} draw */
  function moveTo(S, sid, to, draw) {
    S.cols = TeamTeacherModel.move(S.cols, sid, to);
    S.mode = 'group';
    S.base = S.cols.map(function (/** @type {string[]} */ g) {
      return g.slice();
    });
    closeMenu();
    draw();
    var again = document.querySelector('#team-change [data-team-sid="' + sid + '"] [data-team="move"]');
    if (again) /** @type {HTMLElement} */ (again).focus({ preventScroll: true });
  }

  /** The menu on a student: Group 1…, New Group, Not in a Group.
   * @param {HTMLElement} dialog @param {any} S @param {HTMLElement} btn */
  function openMenu(dialog, S, btn) {
    var row = /** @type {HTMLElement} */ (btn.closest('[data-team-sid]'));
    var sid = row.getAttribute('data-team-sid') || '';
    var at = S.cols.findIndex(function (/** @type {string[]} */ g) {
      return g.indexOf(sid) >= 0;
    });
    var noun = S.mode === 'pair' ? 'Pair' : 'Group';
    var items = S.cols
      .map(function (/** @type {string[]} */ g, /** @type {number} */ i) {
        return i === at ? '' : item(String(i), ARROW, noun + ' ' + (i + 1));
      })
      .join('');
    items += item('new', PLUS, 'New Group') + (at >= 0 ? item('none', OUT, 'Not in a Group') : '');
    var same = !!_menu && _menu.getAttribute('data-team-menu-sid') === sid;
    closeMenu();
    if (same) return;
    var menu = document.createElement('div');
    menu.className = 'team-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Move To');
    menu.setAttribute('data-team-menu-sid', sid);
    // html-safe: item() writes fixed words and our own indexes
    menu.innerHTML = items;
    var r = btn.getBoundingClientRect();
    dialog.appendChild(menu);
    var w = menu.offsetWidth;
    menu.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
    var below = r.bottom + 4;
    menu.style.top =
      (below + menu.offsetHeight > window.innerHeight ? Math.max(8, r.top - menu.offsetHeight - 4) : below) + 'px';
    _menu = menu;
    var first = menu.querySelector('button');
    if (first) /** @type {HTMLElement} */ (first).focus({ preventScroll: true });
  }

  /** @param {string} to @param {string} icon @param {string} label */
  function item(to, icon, label) {
    return (
      '<button type="button" role="menuitem" class="team-menu-item" data-team="to" data-to="' +
      to +
      '">' +
      icon +
      '<span>' +
      label +
      '</span></button>'
    );
  }

  /** @param {{ el: HTMLElement, close: () => void }} dlg @param {any} S @param {(r: any) => void} setResult */
  function save(dlg, S, setResult) {
    if (S.saving) return;
    S.saving = true;
    TeamRequests.changeGroups(
      S.cid,
      S.aid,
      S.cols.filter(function (/** @type {string[]} */ g) {
        return g.length >= 2;
      }),
    ).then(
      function (res) {
        setResult(res);
        dlg.close();
      },
      function () {
        S.saving = false;
      },
    );
  }

  /** @param {{ el: HTMLElement, close: () => void }} dlg @param {any} S @param {() => void} draw
   * @param {(r: any) => void} setResult @param {any} h */
  function wire(dlg, S, draw, setResult, h) {
    dlg.el.addEventListener('click', function (e) {
      var btn = /** @type {HTMLElement | null} */ (/** @type {any} */ (e.target).closest('[data-team]'));
      if (!btn) return void closeMenu();
      var kind = btn.getAttribute('data-team');
      if (kind !== 'move') closeMenu();
      if (kind === 'move') openMenu(dlg.el, S, btn);
      else if (kind === 'to') {
        var menu = /** @type {HTMLElement} */ (btn.closest('.team-menu'));
        var to = btn.getAttribute('data-to') || '';
        moveTo(S, menu.getAttribute('data-team-menu-sid') || '', to === 'new' || to === 'none' ? to : Number(to), draw);
      } else if (kind === 'mode') setMode(S, btn.getAttribute('data-mode') || 'group', draw, h);
      else if (kind === 'new') {
        S.cols = S.cols.concat([[]]);
        S.mode = 'group';
        S.base = S.cols.map(function (/** @type {string[]} */ g) {
          return g.slice();
        });
        draw();
      } else if (kind === 'cancel') dlg.close();
      else if (kind === 'save') save(dlg, S, setResult);
    });
    dragWire(dlg.el, S, draw);
  }

  /** @param {any} S @param {string} mode @param {() => void} draw @param {any} h */
  function setMode(S, mode, draw, h) {
    S.mode = mode;
    S.cols =
      mode === 'group'
        ? S.base.map(function (/** @type {string[]} */ g) {
            return g.slice();
          })
        : h.regroup(S.base, S.locked, mode);
    draw();
    var on = document.querySelector('#team-change [data-mode="' + mode + '"]');
    if (on) /** @type {HTMLElement} */ (on).focus({ preventScroll: true });
  }

  /** What a drag event's target sits inside; a Text node (dragged selected text) has no closest(), so its parent stands in.
   * @param {any} e @param {string} sel */
  function teamClosest(e, sel) {
    var t = e.target;
    if (t && t.nodeType === 3) t = t.parentElement;
    return /** @type {HTMLElement | null} */ (t && t.closest ? t.closest(sel) : null);
  }
  /** @param {HTMLElement} el @param {any} S @param {() => void} draw */
  function dragWire(el, S, draw) {
    var drag = '';
    el.addEventListener('dragstart', function (e) {
      var m = /** @type {any} */ (e.target).nodeType === 1 ? teamClosest(e, '[data-team-sid]') : null; // dragged text is the browser's
      if (!m || !e.dataTransfer) return;
      drag = m.getAttribute('data-team-sid') || '';
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', drag);
      closeMenu();
    });
    el.addEventListener('dragover', function (e) {
      var col = teamClosest(e, '[data-team-drop]');
      if (!col || !drag) return;
      e.preventDefault();
      el.querySelectorAll('.is-over').forEach(function (x) {
        x.classList.remove('is-over');
      });
      col.classList.add('is-over');
    });
    el.addEventListener('drop', function (e) {
      var col = teamClosest(e, '[data-team-drop]');
      if (!col || !drag) return;
      e.preventDefault();
      var to = col.getAttribute('data-team-drop') || '';
      var sid = drag;
      drag = '';
      var here = S.cols.findIndex(function (/** @type {string[]} */ g) {
        return g.indexOf(sid) >= 0;
      });
      if (String(here < 0 ? 'none' : here) === to) return;
      moveTo(S, sid, to === 'none' ? 'none' : Number(to), draw);
    });
    el.addEventListener('dragend', function () {
      drag = '';
      el.querySelectorAll('.is-over').forEach(function (x) {
        x.classList.remove('is-over');
      });
    });
  }

  return { wire: wire, snap: snap, glide: glide, closeMenu: closeMenu };
})();

window.TeamChangeMove = TeamChangeMove; // bridge until the classic files that read it import it
