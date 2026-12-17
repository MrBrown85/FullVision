// @ts-check
/* ── assign-calendar-menu.js — a bar's menu and a day's menu (B3) ──────
   docs/plans/assignments-calendar-plan.md, section B. Right-click a bar
   (or Shift+F10, or the menu key, on a focused bar): a heading with the
   module's colour, the title and its days in words; Reopen, Marked Late
   only while it is closed now; Open; Duplicate; Late Work ›; Module ›;
   1 Week Later and 1 Week Earlier, each naming the due date it gives;
   Remove Due Date; Hide From Calendar; Delete…. Rows that do not apply are
   left out. Right-click an empty weekday, or click its number: No School
   This Day (or School Is On This Day) and New Assessment on This Day.

   The menus are the page's own (CardMenu, card-menu.js: its look, its
   keys, its submenus placed inside the window), opened at the pointer or
   at the bar. Open, Duplicate and Delete… are the card menu's own actions
   (editAssess, dupeAssess, deleteAssess, with the app's own Delete
   confirmation); the rest come to act() (assign-calendar-actions.js). */
export const AssignCalendarMenu = (function () {
  'use strict';

  var G = window as any;
  var CARET =
    '<svg class="acal-caret" aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l4 4-4 4"/></svg>';
  /** The bar or day a menu was opened from, for the keyboard after it.*/
  var _from: string | null = null;

  function _I() {
    return (G.LINE_ICONS || LINE_ICONS) as Record<string, string>;
  }

  // html-safe: attrs are built here from escaped ids and fixed words; the label is escaped by the caller
  function item(attrs: string, icon: string, label: string, value: string, cls: string) {
    return (
      '<button type="button" role="menuitem" class="assess-menu-item' +
      (cls ? ' ' + cls : '') +
      '" ' +
      attrs +
      '>' +
      (icon || '<span class="assess-menu-icon" aria-hidden="true"></span>') +
      '<span>' +
      label +
      '</span>' +
      (value ? '<span class="acal-menu-val">' + value + '</span>' : '') +
      '</button>'
    );
  }
  var SEP = '<span class="assess-menu-sep" role="separator"></span>';

  // html-safe: the label and value are escaped by the caller; items build their own
  function sub(icon: string, label: string, value: string, items: string) {
    return (
      '<div class="acal-sub">' +
      '<button type="button" role="menuitem" class="assess-menu-item assess-sub-btn" data-action="openCardSubmenu" aria-haspopup="menu" aria-expanded="false">' +
      icon +
      '<span>' +
      label +
      '</span>' +
      (value ? '<span class="acal-menu-val">' + value + '</span>' : '') +
      CARET +
      '</button><div class="assess-menu assess-submenu" role="menu" aria-label="' +
      label +
      '" hidden>' +
      items +
      '</div></div>'
    );
  }

  /* Puts a menu at (x, y) and opens it, the page's way. from: the
     data-acal-f to give the keyboard back to when it closes. */
  // html-safe: label is fixed words or escaped by the caller; items build their own
  function open(label: string, head: string, items: string, x: number, y: number, from: string) {
    close();
    var page = document.querySelector('.acal-page');
    if (!page) return;
    var tpl = document.createElement('template');
    tpl.innerHTML = // html-safe: see above
      '<div class="assess-menu-wrap acal-ctx" style="left:' +
      Math.round(x) +
      'px;top:' +
      Math.round(y) +
      'px"><button type="button" class="acal-ctx-at" data-action="toggleCardMenu" tabindex="-1" aria-hidden="true" aria-haspopup="menu" aria-expanded="false"></button>' +
      '<div class="assess-menu acal-menu" role="menu" aria-label="' +
      label +
      '" hidden>' +
      head +
      items +
      '</div></div>';
    page.appendChild(tpl.content);
    _from = from;
    var at = page.querySelector('.acal-ctx .acal-ctx-at') as HTMLElement;
    G.CardMenu.toggle(at);
  }

  function close() {
    document.querySelectorAll('.acal-ctx').forEach(function (el) {
      el.remove();
    });
  }

  /* The keyboard back to the bar or day the menu came from, once it has closed. */
  function back() {
    var key = _from;
    _from = null;
    close();
    var el = key && (document.querySelector('[data-acal-f="' + CSS.escape(key) + '"]') as HTMLElement | null);
    if (el) el.focus({ preventScroll: true });
  }
  // Whether one of the calendar's menus is open.
  function isOpen() {
    return !!document.querySelector('.acal-ctx .acal-menu:not([hidden])');
  }

  return { item: item, sub: sub, SEP: SEP, open: open, close: close, back: back, isOpen: isOpen, icons: _I };
})();

window.AssignCalendarMenu = AssignCalendarMenu; // bridge until the classic files that read it import it
