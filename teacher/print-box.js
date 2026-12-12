// @ts-check
/* print-box.js — One Print Box: the frame every print dialog in FullVision
   is drawn in (Colin, 2026-11-29, on the board "Print Dialogs: One Style":
   "build it").

   One layout: the title and what is printed across the top; the page's
   preview on the left with Previous and Next Page under it; the settings
   on the right; across the foot a line saying what comes out, then Cancel
   and Print N Pages. The settings come in sections, always in this order,
   and a section shows only when it has a choice: What to Print, Students,
   Page, Include. Section names are Title Case words, never all caps.

   Three controls only: a menu row for a list (its value opens a menu), a
   segmented switch for two or three short choices (the app's .seg), and
   an on/off switch row. A date row and a plain text row are the rare
   others.

   This file is the markup; teacher/print-box-bind.js wires a box once it
   is in the page (PrintBox.bind). Moved here from Print Grades (teacher/grades-print.js), whose
   menus, switches and preview this keeps. */
export const PrintBox = (function () {
  'use strict';

  var CHEVRON =
    '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">' +
    '<path d="M3 4.5l3 3 3-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ARROW_L =
    '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">' +
    '<path d="M8.5 3L4.5 7l4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ARROW_R =
    '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">' +
    '<path d="M5.5 3l4 4-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ── Markup ── */

  /** The whole card. o.titleId names the dialog; o.preview, o.settings are
      markup; o.title, o.sub, o.summary and o.print are plain words.
      @param {{ titleId: string, title: string, sub: string, preview: string, settings: string,
        summary: string, print: string }} o */
  // html-safe: the words esc()'d; preview and settings are the callers' escaped markup
  function cardHtml(o) {
    return (
      '<div class="confirm-card pb-card">' +
      '<div class="pb-head"><h2 class="pb-title" id="' +
      esc(o.titleId) +
      '">' +
      esc(o.title) +
      '</h2><span class="pb-subtitle">' +
      esc(o.sub) +
      '</span></div>' +
      '<div class="pb-body"><div class="pb-preview" id="pb-preview">' +
      o.preview +
      '</div><div class="pb-settings" id="pb-settings">' +
      o.settings +
      '</div></div>' +
      '<div class="pb-foot"><span class="pb-summary" id="pb-summary" aria-live="polite">' +
      esc(o.summary) +
      '</span><button type="button" class="pb-cancel" data-pb="cancel">Cancel</button>' +
      '<button type="button" class="pb-print" data-pb="print">' +
      esc(o.print) +
      '</button></div></div>'
    );
  }

  /** A section: its name over its rows; `after` sits under the rows.
      @param {string} name @param {string} rows @param {string} [after] */
  // html-safe: the name esc()'d; rows and after are the callers' escaped markup
  function section(name, rows, after) {
    if (!rows) return '';
    return (
      '<section class="pb-section"><h3 class="pb-section-name">' +
      esc(name) +
      '</h3><div class="pb-list">' +
      rows +
      '</div>' +
      (after || '') +
      '</section>'
    );
  }

  /** A row whose value opens a menu.
      @param {string} key @param {string} label @param {string} value  the chosen item's words
      @param {boolean} [off] */
  // html-safe: label and value esc()'d; key is a fixed option name
  function menuRow(key, label, value, off) {
    return (
      '<div class="pb-row' +
      (off ? ' is-off' : '') +
      '"><span class="pb-label" id="pb-l-' +
      key +
      '">' +
      esc(label) +
      '</span><button type="button" class="pb-value" id="pb-' +
      key +
      '" data-menu="' +
      key +
      '" aria-haspopup="menu" aria-expanded="false" aria-labelledby="pb-l-' +
      key +
      ' pb-' +
      key +
      '"' +
      (off ? ' disabled' : '') +
      '>' +
      esc(value) +
      CHEVRON +
      '</button></div>'
    );
  }

  /** A row with a segmented switch: two or three short choices.
      @param {string} key @param {string} label @param {{ value: string, label: string, disabled?: boolean }[]} items
      @param {string} value @param {boolean} [off] */
  // html-safe: labels and values esc()'d; key is a fixed option name
  function segRow(key, label, items, value, off) {
    var btns = items
      .map(function (it) {
        var on = it.value === value;
        return (
          '<button type="button" class="seg-btn' +
          (on ? ' active' : '') +
          '" data-seg="' +
          key +
          '" data-value="' +
          esc(it.value) +
          '"' +
          segAttr(on, 'radio') +
          ' tabindex="' +
          (on ? '0' : '-1') +
          '"' +
          (off || it.disabled ? ' disabled' : '') +
          '>' +
          esc(it.label) +
          '</button>'
        );
      })
      .join('');
    return (
      '<div class="pb-row' +
      (off ? ' is-off' : '') +
      '"><span class="pb-label" id="pb-l-' +
      key +
      '">' +
      esc(label) +
      '</span><span class="seg seg-sm pb-seg" id="pb-' +
      key +
      '" role="radiogroup" aria-labelledby="pb-l-' +
      key +
      '">' +
      btns +
      '</span></div>'
    );
  }

  /** A row with an on/off switch. `sub` indents it under the row above.
      @param {string} key @param {string} label @param {boolean} checked @param {boolean} [off]
      @param {boolean} [sub] */
  // html-safe: label esc()'d; key is a fixed option name
  function switchRow(key, label, checked, off, sub) {
    return (
      '<div class="pb-row pb-row-switch' +
      (sub ? ' pb-sub' : '') +
      (off ? ' is-off' : '') +
      '"><label class="pb-label" for="pb-' +
      key +
      '">' +
      esc(label) +
      '</label><span class="gpd-switch"><input type="checkbox" role="switch" id="pb-' +
      key +
      '" data-opt="' +
      key +
      '"' +
      (checked ? ' checked' : '') +
      (off ? ' disabled' : '') +
      '><span class="gpd-switch-ui" aria-hidden="true"></span></span></div>'
    );
  }

  /** A date under the row above.
      @param {string} key @param {string} label @param {string} value */
  // html-safe: label and value esc()'d; key is a fixed option name
  function dateRow(key, label, value) {
    return (
      '<div class="pb-row pb-sub"><label class="pb-label" for="pb-' +
      key +
      '">' +
      esc(label) +
      '</label><input type="date" class="pb-date" id="pb-' +
      key +
      '" data-date="' +
      key +
      '" value="' +
      esc(value) +
      '"></div>'
    );
  }

  /** A row that only says what it is: the report's setup.
      @param {string} label @param {string} value */
  // html-safe: both esc()'d
  function textRow(label, value) {
    return (
      '<div class="pb-row"><span class="pb-label">' +
      esc(label) +
      '</span><span class="pb-text">' +
      esc(value) +
      '</span></div>'
    );
  }

  /** Previous and Next under the preview: "Page 1 of 7".
      @param {number} at  0-based @param {number} of @param {string} [word]  'Page' or 'Sheet' */
  // html-safe: numbers and a fixed word
  function navHtml(at, of, word) {
    var w = word === 'Sheet' ? 'Sheet' : 'Page';
    var prev = w === 'Sheet' ? 'Previous Sheet' : 'Previous Page';
    var next = w === 'Sheet' ? 'Next Sheet' : 'Next Page';
    return (
      '<div class="pb-nav"><button type="button" class="pb-arrow" data-pb="prev" aria-label="' +
      prev +
      '"' +
      (at > 0 ? '' : ' disabled') +
      '>' +
      ARROW_L +
      '</button><span class="pb-at" aria-live="polite">' +
      (of ? w + ' ' + (at + 1) + ' of ' + of : 'Nothing to Print') +
      '</span><button type="button" class="pb-arrow" data-pb="next" aria-label="' +
      next +
      '"' +
      (at < of - 1 ? '' : ' disabled') +
      '>' +
      ARROW_R +
      '</button></div>'
    );
  }

  /** "Print 7 Pages", "Print 1 Page", and on Legal "Print 7 Pages on Legal".
      @param {number} pages @param {boolean} [legal] */
  function printLabel(pages, legal) {
    var words = !pages ? 'Print' : pages === 1 ? 'Print 1 Page' : 'Print ' + pages + ' Pages';
    return words + (legal ? ' on Legal' : '');
  }

  return {
    cardHtml: cardHtml,
    section: section,
    menuRow: menuRow,
    segRow: segRow,
    switchRow: switchRow,
    dateRow: dateRow,
    textRow: textRow,
    navHtml: navHtml,
    printLabel: printLabel,
  };
})();

window.PrintBox = PrintBox; // bridge until the classic files that read it import it
