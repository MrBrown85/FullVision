// @ts-check
/* print-box-bind.js — One Print Box's behaviour (teacher/print-box.js is
   its markup): a value's menu (open, arrows, Home and End, Escape, a
   scroll that moves its row closes it), the segmented switches' arrow
   keys, Tab kept inside the box, and bind(), which sends each change to
   the dialog's handlers. Moved here from Print Grades
   (teacher/grades-print.js), whose menus these are. */
(function () {
  'use strict';

  var MENU_ID = 'pb-menu';

  /* ── Menus ── */

  /** @returns {boolean} whether a menu was open */
  function closeMenu(/** @type {boolean} */ refocus) {
    var menu = document.getElementById(MENU_ID);
    if (!menu) return false;
    var btn = document.getElementById('pb-' + menu.dataset.for);
    menu.remove();
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (refocus) btn.focus();
    }
    return true;
  }

  /** Opens the menu under a value, right edges lined up; above it when
      there is no room below.
      @param {HTMLElement} overlay @param {HTMLElement} btn
      @param {{ value: string, label: string, help?: string }[]} items @param {string} value */
  // html-safe: labels, help and values esc()'d
  function openMenu(overlay, btn, items, value) {
    var key = btn.dataset.menu || '';
    closeMenu(false);
    var cur =
      items.find(function (it) {
        return it.value === String(value);
      }) || items[0];
    var menu = document.createElement('div');
    menu.id = MENU_ID;
    menu.className = 'pb-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-labelledby', 'pb-l-' + key);
    menu.dataset.for = key;
    menu.innerHTML = items
      .map(function (it) {
        return (
          '<button type="button" role="menuitemradio" class="pb-menu-item" tabindex="-1" aria-checked="' +
          (it === cur) +
          '" data-menu-item="' +
          esc(it.value) +
          '">' +
          esc(it.label) +
          (it.help ? '<span class="pb-menu-help">' + esc(it.help) + '</span>' : '') +
          '</button>'
        );
      })
      .join('');
    overlay.appendChild(menu);
    btn.setAttribute('aria-expanded', 'true');
    var r = btn.getBoundingClientRect();
    menu.dataset.top = String(r.top);
    var h = menu.offsetHeight;
    var top = r.bottom + 4;
    if (top + h > window.innerHeight - 8 && r.top - h - 4 >= 8) top = r.top - h - 4;
    menu.style.top = Math.round(top) + 'px';
    menu.style.left = Math.round(Math.max(8, r.right - menu.offsetWidth)) + 'px';
    var on = /** @type {HTMLElement | null} */ (
      menu.querySelector('[aria-checked="true"]') || menu.querySelector('.pb-menu-item')
    );
    if (on) on.focus();
  }

  /** Arrow keys, Home and End move through an open menu; Tab closes it.
      @param {KeyboardEvent} e @returns {boolean} whether the key was used */
  function menuKey(e) {
    var menu = document.getElementById(MENU_ID);
    if (!menu) return false;
    var items = /** @type {HTMLElement[]} */ (Array.prototype.slice.call(menu.querySelectorAll('.pb-menu-item')));
    var i = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    /** @type {HTMLElement | null} */
    var next = null;
    if (e.key === 'ArrowDown') next = items[(i + 1) % items.length];
    else if (e.key === 'ArrowUp') next = items[(i - 1 + items.length) % items.length];
    else if (e.key === 'Home') next = items[0];
    else if (e.key === 'End') next = items[items.length - 1];
    else if (e.key === 'Tab') {
      closeMenu(true);
      return false;
    }
    if (!next) return false;
    e.preventDefault();
    next.focus();
    return true;
  }

  /** Left and Right (and Up and Down) move a segmented switch's choice.
      @param {KeyboardEvent} e @returns {HTMLElement | null} the choice moved to */
  function segKey(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!t.dataset || !t.dataset.seg) return null;
    var dir =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return null;
    var group = t.closest('.seg');
    if (!group) return null;
    var btns = /** @type {HTMLButtonElement[]} */ (
      Array.prototype.slice.call(group.querySelectorAll('.seg-btn'))
    ).filter(function (b) {
      return !b.disabled;
    });
    var next = btns[(btns.indexOf(/** @type {HTMLButtonElement} */ (t)) + dir + btns.length) % btns.length];
    e.preventDefault();
    return next || null;
  }

  /** Tab and Shift-Tab stay inside the box, which is modal.
      @param {KeyboardEvent} e @param {HTMLElement} box */
  function trapTab(e, box) {
    if (e.key !== 'Tab' || document.getElementById(MENU_ID)) return;
    var items = /** @type {HTMLElement[]} */ (
      Array.prototype.slice.call(
        box.querySelectorAll('button:not([disabled]), input:not([disabled]), select, textarea, [tabindex="0"]'),
      )
    ).filter(function (x) {
      return x.offsetParent !== null && x.tabIndex >= 0 && !(x.closest && x.closest('#' + MENU_ID));
    });
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    var at = document.activeElement;
    if (!box.contains(at)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && at === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /**
   * Wires a box in the page. Handlers:
   *  menu(key) → { items, value }   the menu a value opens
   *  pick(key, value)               a menu item chosen
   *  seg(key, value)                a segmented choice made
   *  toggle(key, checked, el)       a switch flipped
   *  change(e)                      any other change (dates, pick lists)
   *  page(dir)                      Previous (-1) or Next (1) Page
   *  click(e) → true when used      any other click, first
   *  cancel(), print()
   * Returns unbind(), which removes the document's Escape handler.
   * @param {HTMLElement} overlay @param {any} h @returns {() => void}
   */
  /** A click in the box: a menu item, a menu value, a choice, a button.
      @param {HTMLElement} overlay @param {any} h @param {MouseEvent} e */
  function _click(overlay, h, e) {
    var t = /** @type {HTMLElement} */ (e.target);
    var item = /** @type {HTMLElement | null} */ (t.closest ? t.closest('[data-menu-item]') : null);
    var menu = document.getElementById(MENU_ID);
    if (item && menu) {
      var key = menu.dataset.for;
      closeMenu(false);
      h.pick(key, item.dataset.menuItem);
      var back = /** @type {HTMLButtonElement | null} */ (document.getElementById('pb-' + key));
      if (back && !back.disabled) back.focus();
      return;
    }
    var menuBtn = /** @type {HTMLElement | null} */ (t.closest ? t.closest('[data-menu]') : null);
    // A click anywhere else closes an open menu first.
    if (menu && !(t.closest && t.closest('#' + MENU_ID))) {
      var same = menuBtn && menu.dataset.for === menuBtn.dataset.menu;
      closeMenu(false);
      if (!menuBtn || same) return;
    }
    if (menuBtn) {
      var m = h.menu(menuBtn.dataset.menu);
      openMenu(overlay, menuBtn, m.items, m.value);
      return;
    }
    if (t === overlay) return h.cancel();
    if (h.click && h.click(e)) return;
    var seg = /** @type {HTMLButtonElement | null} */ (t.closest ? t.closest('[data-seg]') : null);
    if (seg && !seg.disabled) {
      segSelect(seg);
      h.seg(seg.dataset.seg, seg.dataset.value);
      return;
    }
    var btn = /** @type {HTMLElement | null} */ (t.closest ? t.closest('[data-pb]') : null);
    var what = btn ? btn.dataset.pb : '';
    if (what === 'cancel') h.cancel();
    else if (what === 'print') h.print();
    else if ((what === 'prev' || what === 'next') && h.page) h.page(what === 'prev' ? -1 : 1);
  }

  /** Keys in the box: an open menu, Down on a value, arrows in a switch, Tab.
      @param {HTMLElement} overlay @param {any} h @param {KeyboardEvent} e */
  function _keydown(overlay, h, e) {
    if (menuKey(e)) return;
    var t = /** @type {HTMLElement} */ (e.target);
    if (e.key === 'ArrowDown' && t.dataset && t.dataset.menu) {
      e.preventDefault();
      var m = h.menu(t.dataset.menu);
      openMenu(overlay, t, m.items, m.value);
      return;
    }
    var to = segKey(e);
    if (to) {
      to.focus();
      to.click();
      return;
    }
    trapTab(e, overlay);
  }

  /* A scroll that moves the row an open menu hangs from closes it. One
     that leaves the row where it was does not: the click that opened the
     menu may scroll the row into view, reported after the menu is open. */
  function _scroll() {
    var menu = document.getElementById(MENU_ID);
    var btn = menu && document.getElementById('pb-' + menu.dataset.for);
    if (!menu || !btn) return;
    if (Math.abs(btn.getBoundingClientRect().top - Number(menu.dataset.top)) > 1) closeMenu(false);
  }

  /**
   * Wires a box in the page. Handlers:
   *  menu(key) → { items, value }   the menu a value opens
   *  pick(key, value)               a menu item chosen
   *  seg(key, value)                a segmented choice made
   *  toggle(key, checked, el)       a switch flipped
   *  change(e)                      any other change (dates, pick lists)
   *  page(dir)                      Previous (-1) or Next (1) Page
   *  click(e) → true when used      any other click, first
   *  cancel(), print()
   * Returns unbind(), which closes a menu and removes the Escape handler.
   * @param {HTMLElement} overlay @param {any} h @returns {() => void}
   */
  function bind(overlay, h) {
    overlay.addEventListener('click', function (e) {
      _click(overlay, h, e);
    });
    overlay.addEventListener('change', function (e) {
      var t = /** @type {HTMLInputElement} */ (e.target);
      if (t.dataset && t.dataset.opt) h.toggle(t.dataset.opt, !!t.checked, t);
      else if (h.change) h.change(e);
    });
    overlay.addEventListener('keydown', function (e) {
      _keydown(overlay, h, e);
    });
    overlay.addEventListener('scroll', _scroll, true);
    /** @param {KeyboardEvent} e */
    var onKey = function (e) {
      if (e.key !== 'Escape') return;
      if (closeMenu(true)) return;
      h.cancel();
    };
    document.addEventListener('keydown', onKey);
    return function () {
      closeMenu(false);
      document.removeEventListener('keydown', onKey);
    };
  }

  /** @type {any} */ (window.PrintBox).closeMenu = closeMenu;
  /** @type {any} */ (window.PrintBox).bind = bind;
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
