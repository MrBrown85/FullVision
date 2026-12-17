// @ts-check
/* grader-tools.js — The grader work pane's floating tool bar (the board "The
   Grader With Mark Up Built In", Nov 29 2026): New | First while a revision
   is in, Fit Width | Whole Page (| Side by Side), − 100% ▾ + (the percent
   opens a menu of the fits and percents, as One Report's Zoom does), Rotate
   (not in Side by Side, where each page has its own), and Mark Up ▾. The
   choices themselves are GraderView's. Fixed markup only. */
import { esc } from '../shared/html.js';

export const GraderTools = (function () {
  'use strict';

  /* ── The tool bar ──────────────────────────────────────────── */

  var MINUS =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
  var PLUS =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var ROTATE =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>';
  var PEN =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  var CARET =
    '<svg class="grader-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  // The fits as icons, for a bar with little room (fitBars).
  /** @type {Record<string, string>} */
  var FIT_ICONS = {
    width: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
    page: '<rect x="6" y="3" width="12" height="18" rx="2"/>',
    all: '<rect x="3" y="5" width="8" height="14" rx="1.5"/><rect x="13" y="5" width="8" height="14" rx="1.5"/>',
  };
  /** @param {string} f */
  function _fitIcon(f) {
    return (
      '<svg class="grader-fit-ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      FIT_ICONS[f] +
      '</svg>'
    );
  }

  // html-safe: fixed words and numbers
  /** @param {string} key @param {string} name @param {boolean} on */
  function _zoomItem(key, name, on) {
    return (
      '<button type="button" class="grader-menu-item" role="menuitemradio" aria-checked="' +
      on +
      '" data-grader="work-zoom" data-zoom="' +
      key +
      '"><span class="grader-menu-tick" aria-hidden="true"></span><span class="grader-menu-name">' +
      name +
      '</span></button>'
    );
  }

  /* − 100% ▾ +: the percent opens a menu of the fits and percents. */
  // html-safe: fixed words, icons and numbers
  /** @param {import('../types/strict/L1-16').GrToolsWork} w @param {string[]} fits @param {string} fit */
  function _zoomHtml(w, fits, fit) {
    var pct = w.zoom || 100;
    var items =
      fits
        .map(function (f) {
          return _zoomItem(f, GraderView.NAMES[f], pct === 100 && fit === f);
        })
        .join('') +
      '<span class="grader-menu-sep" role="separator"></span>' +
      // The percent on screen is always listed, so one is ticked.
      GraderView.MENU_PERCENTS.concat(GraderView.MENU_PERCENTS.indexOf(pct) < 0 ? [pct] : [])
        .sort(function (x, y) {
          return x - y;
        })
        .map(function (p) {
          return _zoomItem(String(p), p + '%', pct === p);
        })
        .join('');
    return (
      '<div class="seg grader-zoom-seg" role="group" aria-label="Zoom">' +
      '<button type="button" class="seg-btn grader-zoom-step" data-grader="work-zoom" data-step="-1" aria-label="Zoom Out" title="Zoom Out"' +
      (pct <= GraderView.STEPS[0] ? ' disabled' : '') +
      '>' +
      MINUS +
      '</button><span class="grader-zoom-wrap">' +
      '<button type="button" class="seg-btn grader-zoom-btn" data-grader-menu="zoom" aria-haspopup="menu" aria-expanded="false" aria-label="Zoom: ' +
      pct +
      '%"><span class="grader-zoom-now">' +
      pct +
      '%</span>' +
      CARET +
      '</button><div class="grader-menu grader-zoom-menu" role="menu" aria-label="Zoom" hidden>' +
      items +
      '</div></span>' +
      '<button type="button" class="seg-btn grader-zoom-step" data-grader="work-zoom" data-step="1" aria-label="Zoom In" title="Zoom In"' +
      (pct >= GraderView.STEPS[GraderView.STEPS.length - 1] ? ' disabled' : '') +
      '>' +
      PLUS +
      '</button></div>'
    );
  }

  /* The bar for `n` pages: the versions (built by the caller), the fits,
     the zoom, Rotate and, where marks can be made, Mark Up. '' with no
     pages. */
  // html-safe: fixed words and icons; `versions` is AssignGraderWork's, which escapes its dates
  /** @param {import('../types/strict/L1-16').GrToolsWork} w @param {number} n @param {string} versions @param {boolean} markUp @param {boolean} marking */
  function toolsHtml(w, n, versions, markUp, marking) {
    if (!n) return '';
    var fit = GraderView.fitOf(w, n);
    var fits = n > 1 ? ['width', 'page', 'all'] : ['width', 'page'];
    return (
      versions +
      '<div class="seg grader-fit-seg" role="group" aria-label="Fit">' +
      fits
        .map(function (f) {
          return (
            '<button type="button" class="seg-btn"' +
            /** @type {any} */ (segAttr)(fit === f) +
            ' data-grader="work-fit" data-fit="' +
            f +
            '" aria-label="' +
            GraderView.NAMES[f] +
            '" title="' +
            GraderView.NAMES[f] +
            '">' +
            _fitIcon(f) +
            '<span class="grader-fit-name">' +
            GraderView.NAMES[f] +
            '</span></button>'
          );
        })
        .join('') +
      '</div>' +
      _zoomHtml(w, fits, fit) +
      // Side by Side turns each page by its own Rotate, on its corner; writing alone has no page to turn.
      (fit === 'all' || w.photoPages === 0
        ? ''
        : '<button type="button" class="grader-bar-btn grader-work-rotate" data-grader="work-rotate" aria-label="Rotate" title="Rotate">' +
          ROTATE +
          '</button>') +
      // Comment on the writing (teacher/writing-comments.js), as Mark Up is on photos.
      (w.hasWriting && window.WritingCommentsView ? window.WritingCommentsView.commentButtonHtml() : '') +
      (markUp
        ? '<span class="grader-bar-sep" aria-hidden="true"></span>' +
          '<button type="button" class="grader-markup-btn' +
          (marking ? ' is-on' : '') +
          '" data-grader="work-markup" aria-expanded="' +
          !!marking +
          '" aria-label="Mark Up" title="Mark Up (M)">' +
          PEN +
          '<span class="grader-markup-name">Mark Up</span>' +
          CARET +
          '</button>'
        : '')
    );
  }

  /* Both floating bars sized to the work still in view (all of it Beside;
     what the rubric leaves Over): each takes the first of its forms that
     fits, words, then icons, then icons on two rows. The pages start
     under the bar, however tall it is. */
  var FORMS = ['is-compact', 'is-tiny', 'is-wrap'];
  /** @param {HTMLElement | null} work */
  function fitBars(work) {
    var dialog = work && work.closest('.grader-dialog');
    if (!work || !dialog || !work.clientWidth) return;
    var col = dialog.querySelector('.grader-panel-col');
    var wr = work.getBoundingClientRect();
    var over = dialog.classList.contains('is-over') && !!col && getComputedStyle(col).position === 'absolute';
    var visible = over ? /** @type {Element} */ (col).getBoundingClientRect().left - wr.left : wr.width;
    work.style.setProperty('--work-visible', Math.max(0, Math.round(visible)) + 'px');
    // What the rubric covers, Over: the pages get that much room to move out from under it.
    work.style.setProperty('--work-covered', Math.max(0, Math.round(wr.width - visible)) + 'px');
    var room = visible - 24;
    ['.grader-work-bar', '.grader-markup-tray'].forEach(function (sel) {
      var bar = work.querySelector(sel);
      if (!bar) return;
      FORMS.forEach(function (f) {
        /** @type {Element} */ (bar).classList.remove(f);
      });
      for (var i = 0; i < FORMS.length && bar.scrollWidth > room + 1; i++) bar.classList.add(FORMS[i]);
    });
    var first = /** @type {HTMLElement | null} */ (work.querySelector('.grader-work-bar'));
    work.style.setProperty('--bar-h', (first && first.offsetHeight ? first.offsetHeight : 40) + 'px');
  }

  /* ── Mark Up's tools (teacher/markup.js draws their state) ── */

  /** @type {Record<string, string>} */
  var TOOL_NAMES = {
    hand: 'Hand',
    pen: 'Pen',
    highlight: 'Highlight',
    note: 'Note',
    tick: 'Tick',
    cross: 'Cross',
    eraser: 'Eraser',
  };
  // The Hand's hover says how to reach it from the keyboard (teacher/grader-pan.js).
  /** @type {Record<string, string>} */
  var TOOL_TIPS = { hand: 'Hand: drag to move the work (H, or hold Space)' };
  /** @type {Record<string, string>} */
  var COLOR_NAMES = { red: 'Red', green: 'Green', blue: 'Blue' };

  // The board's line icons, drawn in the button's own colour.
  /** @type {Record<string, string>} */
  var ICONS = {
    hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    highlight:
      '<path d="M9 11l-6 6v3h9l3-3"/><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    note: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    tick: '<path d="M20 6L9 17l-5-5"/>',
    cross: '<path d="M18 6L6 18M6 6l12 12"/>',
    eraser: '<path d="M20 20H8l-5-5a2 2 0 0 1 0-2.8l9-9a2 2 0 0 1 2.8 0l6 6a2 2 0 0 1 0 2.8L13 20"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  };
  /** @param {string} name @param {number} size */
  function _icon(name, size) {
    return (
      '<svg viewBox="0 0 24 24" width="' +
      size +
      '" height="' +
      size +
      '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      ICONS[name] +
      '</svg>'
    );
  }

  // One of Mark Up's tools, its name beside its icon. html-safe: fixed words, icons and tool names
  /** @param {string} t */
  function _toolHtml(t) {
    return (
      '<button type="button" class="seg-btn markup-tool" data-mk-tool="' +
      t +
      '" title="' +
      (TOOL_TIPS[t] || TOOL_NAMES[t]) +
      '" aria-label="' +
      TOOL_NAMES[t] +
      '" aria-pressed="false">' +
      _icon(t, 14) +
      '<span class="markup-tool-name">' +
      TOOL_NAMES[t] +
      '</span></button>'
    );
  }

  // html-safe: fixed words, icons and tool names
  /** @param {{ TOOLS: string[], COLORS: Record<string, unknown> }} D */
  function trayHtml(D) {
    // The Hand first: it moves the work instead of marking it (GraderPan).
    var tools = ['hand'].concat(D.TOOLS).map(_toolHtml).join('');
    var colors = Object.keys(D.COLORS)
      .map(function (c) {
        return (
          '<button type="button" class="markup-color markup-color-' +
          c +
          '" data-mk-color="' +
          c +
          '" aria-label="' +
          COLOR_NAMES[c] +
          '" title="' +
          COLOR_NAMES[c] +
          '" aria-pressed="false"><i></i></button>'
        );
      })
      .join('');
    return (
      '<div class="seg markup-tools" role="group" aria-label="Tool">' +
      tools +
      '</div><span class="grader-bar-sep" aria-hidden="true"></span>' +
      '<span class="markup-colors" role="group" aria-label="Colour">' +
      colors +
      '</span><span class="grader-bar-sep" aria-hidden="true"></span>' +
      '<button type="button" class="grader-bar-btn" data-mk="undo" aria-label="Undo" title="Undo">' +
      _icon('undo', 16) +
      '</button><button type="button" class="grader-bar-btn" data-mk="redo" aria-label="Redo" title="Redo">' +
      _icon('redo', 16) +
      '</button><span class="grader-bar-sep" aria-hidden="true"></span>' +
      '<span class="grader-chip markup-sees">' +
      _icon('eye', 12) +
      '<span class="markup-sees-text"></span></span>' +
      '<span class="grader-chip markup-msg" role="status" hidden></span>'
    );
  }

  /* ── The pages ── */

  /* One page: a sheet with its own Rotate (shown in Side by Side) and its
     surface, the picture with whatever is drawn over it. */
  // html-safe: ids and words go through esc; the icon is fixed; numbers are ours
  /** @param {FvAssessment} a @param {import('../types/strict/L1-16').GrSheetFile} file @param {number} at @param {number} n */
  function sheetHtml(a, file, at, n) {
    var size =
      file.width && file.height && file.width > 0 && file.height > 0
        ? ' width="' + Math.round(file.width) + '" height="' + Math.round(file.height) + '"'
        : '';
    return (
      '<section class="grader-work-sheet" aria-label="' +
      esc('Page ' + (at + 1) + ' of ' + n) +
      // Side by Side: each page's own Rotate on its corner (ROTATE).
      '"><button type="button" class="grader-bar-btn grader-work-turn" data-grader="work-rotate" data-at="' +
      at +
      '" aria-label="' +
      esc('Rotate Page ' + (at + 1)) +
      '" title="Rotate">' +
      ROTATE +
      '</button><div class="grader-work-page"><div class="grader-work-surface" data-file-id="' +
      esc(file.id) +
      '" data-page="' +
      (at + 1) +
      // The picture comes through GraderPages: its thumbnail first, when that is in memory, then the whole page.
      '"><img class="grader-work-img" data-work-pic data-work-which="page" data-work-first="thumb" draggable="false" alt="' +
      esc('Page ' + (at + 1) + ' of ' + (a.title || 'the work')) +
      '"' +
      size +
      '></div></div></section>'
    );
  }

  /* The links on a submission, each opening in a new tab. Only http(s)
     addresses are drawn (addStudentWorkLink checked them as they came in). */
  // html-safe: the address, its site and its name go through esc; the icon is fixed
  /** @param {FvWorkSubmission | null | undefined} sub */
  function linksHtml(sub) {
    var links = ((sub && sub.links) || []).filter(
      function (/** @type {import('../types/strict/L1-16').GrSubLink} */ l) {
        return l && /^https?:\/\//i.test(String(l.url || ''));
      },
    );
    if (!links.length) return '';
    return (
      '<div class="grader-work-links"><h3 class="grader-work-note-title">' +
      (links.length === 1 ? 'Link' : 'Links') +
      '</h3><ul class="grader-work-link-list">' +
      links
        .map(function (/** @type {import('../types/strict/L1-16').GrSubLink} */ l) {
          return (
            '<li><a class="grader-work-link" href="' +
            esc(l.url) +
            '" target="_blank" rel="noopener noreferrer" title="' +
            esc(l.url) +
            '">' +
            LINE_ICONS.link +
            '<span class="grader-work-link-name">' +
            esc(l.title || l.url) +
            '</span><span class="grader-work-link-host">' +
            esc(l.host || '') +
            '</span></a></li>'
          );
        })
        .join('') +
      '</ul></div>'
    );
  }

  /* What came in, as a chip that opens its whole line ("Submitted Oct 30,
     8:41 pm · 2 photos"); the line is its name and its hover too. */
  // html-safe: the words go through esc
  /** @param {string} text @param {string} line */
  function chipHtml(text, line) {
    return (
      '<span class="grader-chip-wrap"><button type="button" class="grader-chip grader-work-what" data-grader-menu="chip" aria-haspopup="dialog" aria-expanded="false" title="' +
      esc(line) +
      '" aria-label="' +
      esc(line) +
      '">' +
      esc(text) +
      '</button><span class="grader-menu grader-chip-line" role="status" hidden>' +
      esc(line) +
      '</span></span>'
    );
  }

  // Text being typed (a checkbox or a button is not): M there is a letter.
  /** @param {HTMLElement | null | undefined} t */
  function typing(t) {
    if (!t || !t.tagName) return false;
    if (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return true;
    return (
      t.tagName === 'INPUT' && /^(text|search|number|email|url|tel|password)?$/i.test(t.getAttribute('type') || '')
    );
  }

  /* ← → (and Home, End) move along a tool bar, as a toolbar's keys do. */
  /** @param {KeyboardEvent} e */
  function toolbarKey(e) {
    var t = /** @type {any} */ (e.target);
    var bar = t && t.closest && t.tagName === 'BUTTON' ? t.closest('[role="toolbar"]') : null;
    if (!bar || e.metaKey || e.ctrlKey || e.altKey || ['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) < 0)
      return false;
    var all = Array.prototype.filter.call(bar.querySelectorAll('button'), function (b) {
      return !b.disabled && !b.closest('.grader-menu') && b.offsetParent !== null;
    });
    var i = all.indexOf(t);
    var to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : i + (e.key === 'ArrowRight' ? 1 : -1);
    if (all[to]) all[to].focus();
    e.preventDefault();
    return true;
  }

  return {
    fitBars: fitBars,
    toolbarKey: toolbarKey,
    toolsHtml: toolsHtml,
    typing: typing,
    linksHtml: linksHtml,
    chipHtml: chipHtml,
    sheetHtml: sheetHtml,
    trayHtml: trayHtml,
    ROTATE: ROTATE,
  };
})();

window.GraderTools = GraderTools; // bridge until the classic files that read it import it
