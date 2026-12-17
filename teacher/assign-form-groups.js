// @ts-check
/* assign-form-groups.js: students make their own groups, in the top card's Students row beside Individual / Pair /
   Group (docs/plans/student-work-card-plan.md, slice F2; board "Student Work on the Assessment Form", Students).

   A switch "Students Make Their Own Groups" ("…Own Pairs" for Pair); when on, "With My Permission" and, for Group
   only, "How Many in a Group?", a stepper reading Any Number until set, then Up To N. Stored as the piece's
   self_groups ('no', 'yes' without permission, 'ok' with it) and self_group_max (null: Any Number), seeded by
   teacher/assign-form-rec.js. Shown only while the piece takes work, Work Together being part of sending it. */
import { esc } from '../shared/html.js';

export const AssignFormGroups = (function () {
  'use strict';
  var win = /** @type {any} */ (window);
  // Where a size starts when the teacher first asks for one (the board's 3).
  var START_GROUP = 3;
  var PEOPLE =
    '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="5.5" r="2.5"></circle><path d="M1.5 13.5a4.5 4.5 0 0 1 9 0"></path><path d="M10.5 3.2a2.5 2.5 0 0 1 0 4.6"></path><path d="M12 9.6a4.5 4.5 0 0 1 2.5 3.9"></path></svg>';

  function collab() {
    var ac = win.AssignCollab;
    return (ac && ac.collaboration) || 'individual';
  }

  /** Is the row offered for these answers? @param {any} w */
  function offered(w) {
    var quiz = win.QuizBuilder && win.QuizBuilder.picked();
    return !!w && 'self_groups' in w && w.students_send !== 'nothing' && !quiz;
  }

  /** @param {string} id @param {string} name @param {boolean} on @param {string} field @param {boolean} sub */
  function switchRow(id, name, on, field, sub) {
    return (
      '<label class="af-own-row' +
      (sub ? ' is-sub' : '') +
      '" for="' +
      id +
      '">' +
      (sub ? '' : PEOPLE) +
      '<span class="af-own-name">' +
      esc(name) +
      '</span><span class="gpd-switch"><input type="checkbox" role="switch" id="' +
      id +
      '" data-own="' +
      field +
      '"' +
      (on ? ' checked' : '') +
      '><span class="gpd-switch-ui" aria-hidden="true"></span></span></label>'
    );
  }

  /** @param {any} w */
  function sizeRow(w) {
    var n = w.self_group_max;
    return (
      '<div class="af-own-row is-sub"><label class="af-own-name" for="af-own-max">How Many in a Group?</label>' +
      '<div class="af-sw-step">' +
      '<button type="button" class="af-sw-step-btn" aria-label="One Fewer" data-own-step="down"' +
      (n == null ? ' disabled' : '') +
      '>−</button>' +
      '<input type="text" inputmode="numeric" class="af-sw-step-val' +
      (n == null ? ' is-any' : '') +
      '" id="af-own-max" data-own="max" value="' +
      esc(n == null ? 'Any Number' : 'Up To ' + n) +
      '">' +
      '<button type="button" class="af-sw-step-btn" aria-label="One More" data-own-step="up">+</button>' +
      '</div></div>'
    );
  }

  /** The switches for the Students row, or '' where they are not offered. @param {any} w */
  function html(w) {
    if (!offered(w)) return '';
    var mode = collab();
    var on = w.self_groups !== 'no';
    var rows = [
      switchRow(
        'af-own-on',
        mode === 'pair' ? 'Students Make Their Own Pairs' : 'Students Make Their Own Groups',
        on,
        'on',
        false,
      ),
    ];
    if (on) rows.push(switchRow('af-own-perm', 'With My Permission', w.self_groups === 'ok', 'perm', true));
    // A pair is two: only groups ask how many.
    if (on && mode === 'group') rows.push(sizeRow(w));
    return rows.join('');
  }

  /** The row drawn again where it is; `focusSel` is where the keyboard goes after. @param {any} w @param {string} [focusSel] */
  function refresh(w, focusSel) {
    var mount = document.getElementById('af-own-groups');
    var inner = html(w);
    // The row's third place, beside Individual / Pair / Group; a form without the switches is as it was.
    if (!mount && inner) {
      var row = document.querySelector('#new-assess-form .af-students-controls');
      if (!row) return;
      mount = document.createElement('div');
      mount.className = 'af-own';
      mount.id = 'af-own-groups';
      mount.setAttribute('role', 'group');
      mount.setAttribute('aria-label', 'Groups Students Make');
      row.appendChild(mount);
    }
    if (!mount) return;
    if (!inner) return mount.remove();
    // html-safe: built by html(), which escapes its words
    mount.innerHTML = inner;
    var to = /** @type {any} */ (focusSel ? document.querySelector(focusSel) : null);
    if (to) to.focus({ preventScroll: true });
  }

  /** @param {any} w @param {number | null} n */
  function setMax(w, n) {
    w.self_group_max = n;
    w.group_cap = n == null ? 'any' : 'upto';
  }

  /**
   * A change in the row. True when it was one of this file's (the caller draws the card and this row again).
   * @param {string} field @param {string} value @param {any} w
   */
  function press(field, value, w) {
    if (field === 'own_on') w.self_groups = value === 'yes' ? 'ok' : 'no';
    else if (field === 'own_perm') w.self_groups = value === 'yes' ? 'ok' : 'yes';
    else if (field === 'own_step') {
      var n = w.self_group_max;
      if (value === 'up') setMax(w, n == null ? START_GROUP : Math.min(99, n + 1));
      else setMax(w, n == null || n <= 2 ? null : n - 1);
    } else if (field === 'own_max') {
      var t = parseInt(value.replace(/\D/g, '').slice(0, 2), 10);
      setMax(w, isFinite(t) && t >= 2 ? t : null);
    } else return false;
    return true;
  }

  /** Before a save: a piece made a pair on this form keeps no size; a pair stored with one keeps it. @param {any} w */
  function forSave(w) {
    if (w && 'self_groups' in w && collab() === 'pair' && w._collabWas !== 'pair') setMax(w, null);
  }

  /** @type {Record<string, string>} */
  var FOCUS = { on: '#af-own-on', perm: '#af-own-perm', max: '#af-own-max' };
  document.addEventListener('change', function (e) {
    var el = /** @type {any} */ (e.target);
    var field = el && el.dataset ? el.dataset.own : '';
    if (!field || !win.AssignFormWork) return;
    var value = field === 'max' ? String(el.value) : el.checked ? 'yes' : 'no';
    win.AssignFormWork._setFormWork('own_' + field, value, FOCUS[field]);
  });
  document.addEventListener('click', function (e) {
    var t = /** @type {any} */ (e.target);
    var btn = t && t.closest ? t.closest('[data-own-step]') : null;
    if (!btn || btn.disabled || !win.AssignFormWork) return;
    var dir = btn.dataset.ownStep;
    win.AssignFormWork._setFormWork('own_step', dir, '[data-own-step="' + dir + '"]');
  });

  return {
    html: html,
    refresh: refresh,
    press: press,
    forSave: forSave,
    offered: offered,
  };
})();

window.AssignFormGroups = AssignFormGroups; // bridge until the classic files that read it import it
