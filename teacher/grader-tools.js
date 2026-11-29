// @ts-check
/* grader-tools.js — The grader work pane's floating tool bar (the board "The
   Grader With Mark Up Built In", Nov 29 2026): New | First while a revision
   is in, Fit Width | Whole Page (| Side by Side), − 100% ▾ + (the percent
   opens a menu of the fits and percents, as One Report's Zoom does), Rotate
   (not in Side by Side, where each page has its own), and Mark Up ▾. The
   choices themselves are GraderView's. Fixed markup only. */
/** @type {any} */ (window).GraderTools = (function () {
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

  // html-safe: fixed words and numbers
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
  function _zoomHtml(w, fits, fit) {
    var pct = w.zoom || 100;
    var items =
      fits
        .map(function (f) {
          return _zoomItem(f, GraderView.NAMES[f], pct === 100 && fit === f);
        })
        .join('') +
      '<span class="grader-menu-sep" role="separator"></span>' +
      GraderView.MENU_PERCENTS.map(function (p) {
        return _zoomItem(String(p), p + '%', pct === p);
      }).join('');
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
            segAttr(fit === f) +
            ' data-grader="work-fit" data-fit="' +
            f +
            '">' +
            GraderView.NAMES[f] +
            '</button>'
          );
        })
        .join('') +
      '</div>' +
      _zoomHtml(w, fits, fit) +
      // Side by Side turns each page by its own Rotate, on its corner.
      (fit === 'all'
        ? ''
        : '<button type="button" class="grader-bar-btn grader-work-rotate" data-grader="work-rotate" aria-label="Rotate" title="Rotate">' +
          ROTATE +
          '</button>') +
      (markUp
        ? '<span class="grader-bar-sep" aria-hidden="true"></span>' +
          '<button type="button" class="grader-markup-btn' +
          (marking ? ' is-on' : '') +
          '" data-grader="work-markup" aria-expanded="' +
          !!marking +
          '" title="Mark Up (M)">' +
          PEN +
          '<span>Mark Up</span>' +
          CARET +
          '</button>'
        : '')
    );
  }

  return {
    toolsHtml: toolsHtml,
    ROTATE: ROTATE,
  };
})();
