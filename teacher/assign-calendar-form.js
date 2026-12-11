// @ts-check
/* ── assign-calendar-form.js — a bar's form, in view ───────────────────
   Open in the selection bar opens the selected assessment's form
   (data-action editAssess, as Open does in Bulk Edit). The form's place is at the top of
   the calendar, which can be far above the bar clicked, so the form is
   brought into view under the top bar with the keyboard in its title; when
   it closes (Cancel, Save Changes, Assign) the keyboard goes back to
   Open, or to Today when nothing is selected any more.

   assign-calendar.js calls click() after the page has answered a click
   (its listener is added after the page's) and drawn() each time it draws. */
export const AssignCalendarForm = (function () {
  'use strict';

  /** The bar whose form is open, by its data-acal-f. @type {string | null} */
  var _from = null;

  function _form() {
    return /** @type {HTMLElement | null} */ (document.getElementById('new-assess-form'));
  }
  function _open() {
    var f = _form();
    return !!f && f.style.display !== 'none' && !!f.querySelector('#af-title');
  }

  /* The form's top just under the top bar, in whatever scrolls it. */
  /** @param {HTMLElement} form */
  function _intoView(form) {
    form.scrollIntoView({ block: 'start' });
    var bar = document.getElementById('page-toolbar-mount');
    var under = bar ? bar.getBoundingClientRect().bottom : 0;
    var gap = form.getBoundingClientRect().top - under - 12;
    if (gap >= 0) return;
    for (var el = form.parentElement; el; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
        el.scrollTop += gap;
        return;
      }
    }
    window.scrollBy(0, gap);
  }

  /* The keyboard back where the form was opened from. */
  function _back() {
    var key = _from;
    _from = null;
    // A bar is named without its week ('bar:<id>'): its first one.
    var el =
      (key && /** @type {HTMLElement | null} */ (document.querySelector('[data-acal-f="' + CSS.escape(key) + '"]'))) ||
      (key &&
        /** @type {HTMLElement | null} */ (document.querySelector('[data-acal-f^="' + CSS.escape(key) + ':"]'))) ||
      /** @type {HTMLElement | null} */ (document.querySelector('.acal-top [data-acal="today"]'));
    if (el) el.focus({ preventScroll: false });
  }

  /* The form has just opened (Open, a menu's Open, or a new assessment
     drawn on the calendar, B3): into view, the keyboard in its title.
     from: the data-acal-f to go back to when it closes (null: Today). */
  /** @param {string | null} from */
  function opened(from) {
    if (!_open()) return;
    _from = from || 'today';
    var form = /** @type {HTMLElement} */ (_form());
    _intoView(form);
    var title = /** @type {HTMLElement | null} */ (form.querySelector('#af-title'));
    if (title) title.focus({ preventScroll: true });
  }

  /** @param {HTMLElement} t the element clicked */
  function click(t) {
    var bar = /** @type {HTMLElement | null} */ (t.closest('[data-acal-open]'));
    if (bar && _open())
      return opened(bar.closest('.acal-menu') ? 'bar:' + (bar.dataset.aid || '') : bar.dataset.acalF || null);
    if (_from && !_open()) _back();
  }

  /* A piece the app's Delete question is open for: once the calendar is
     drawn without it, the keyboard goes to Today. */
  /** @type {string | null} */
  var _deleting = null;
  /** @param {string} aid */
  function watchDelete(aid) {
    _deleting = aid;
  }

  // The calendar is being drawn: once it is in, a closed form hands the keyboard back.
  function drawn() {
    if (_deleting) {
      var gone = _deleting;
      queueMicrotask(function () {
        if (_deleting !== gone || document.querySelector('[data-acal-f^="bar:' + CSS.escape(gone) + ':"]')) return;
        _deleting = null;
        var today = /** @type {HTMLElement | null} */ (document.querySelector('.acal-top [data-acal="today"]'));
        if (today) today.focus({ preventScroll: true });
      });
    }
    if (!_from) return;
    queueMicrotask(function () {
      if (_from && !_open() && document.querySelector('.acal-page')) _back();
    });
  }

  return { click: click, drawn: drawn, opened: opened, watchDelete: watchDelete };
})();

window.AssignCalendarForm = AssignCalendarForm; // bridge until the classic files that read it import it
