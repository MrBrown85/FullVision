// @ts-check
/* grader-view.js — How the student's pages show in the grader's work pane
   (the board "The Grader With Mark Up Built In", Nov 29 2026).

   One floating tool bar over the pages, 12 px from the top of the pane:
   New | First while a revision is in, Fit Width | Whole Page (| Side by
   Side, with more than one page), − 100% ▾ + and Rotate, then Mark Up ▾
   (teacher/markup.js). The pages start 64 px down and scroll beneath it.

   The zoom is a real one: every page is sized here in pixels, the percent
   counted from the fit chosen (100% is the fit itself), in the steps One
   Report's Zoom uses past 150% (teacher/report-one-zoom.js: − and + step,
   the percent opens a menu of the fits and percents). A zoom or fit change
   glides (180 ms, as One Report's), and so does the rubric column
   narrowing or widening; a window resize or a new student does not. The
   point under the pane's centre stays put through a zoom, so Mark Up after
   zooming in lands where the teacher was looking.

   The fit (fv-grader-work-fit), the percent (fv-grader-work-zoom) and the
   narrowed rubric (fv-grader-narrow) are kept on this device. */
/** @type {any} */ (window).GraderView = (function () {
  'use strict';

  var FIT_KEY = 'fv-grader-work-fit';
  var ZOOM_KEY = 'fv-grader-work-zoom';
  var NARROW_KEY = 'fv-grader-narrow';
  var STEPS = [50, 75, 100, 125, 150, 175, 200, 300];
  var MENU_PERCENTS = [50, 100, 150, 200, 300];
  var NAMES = { width: 'Fit Width', page: 'Whole Page', all: 'Side by Side' };
  var GAP = 12; // between pages, as the pane's CSS draws them
  var GLIDE = 240; // the glide's 180 ms and a little room
  var LETTER = 11 / 8.5;

  function _read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function _write(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(value));
    } catch (e) {
      /* the choice lasts this dialog only */
    }
  }

  /* The fit kept on this device: Fit Width, Whole Page or Side by Side
     (which shows one page whole when there is only one). */
  function fitSaved() {
    var f = _read(FIT_KEY);
    return f === 'width' || f === 'page' ? f : 'all';
  }
  function _zoomSaved() {
    var n = Number(_read(ZOOM_KEY));
    return STEPS.indexOf(n) >= 0 ? n : 100;
  }

  /* A dialog's work state as it opens, or opens on another piece. */
  function fresh() {
    return { page: 0, fit: fitSaved(), zoom: _zoomSaved(), turns: {}, focus: _read(NARROW_KEY) === '1', pics: {} };
  }

  // The fit drawn for `n` pages.
  function fitOf(w, n) {
    if (w.fit === 'width' || w.fit === 'page') return w.fit;
    return n > 1 ? 'all' : 'page';
  }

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
          return _zoomItem(f, NAMES[f], pct === 100 && fit === f);
        })
        .join('') +
      '<span class="grader-menu-sep" role="separator"></span>' +
      MENU_PERCENTS.map(function (p) {
        return _zoomItem(String(p), p + '%', pct === p);
      }).join('');
    return (
      '<div class="seg grader-zoom-seg" role="group" aria-label="Zoom">' +
      '<button type="button" class="seg-btn grader-zoom-step" data-grader="work-zoom" data-step="-1" aria-label="Zoom Out" title="Zoom Out"' +
      (pct <= STEPS[0] ? ' disabled' : '') +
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
      (pct >= STEPS[STEPS.length - 1] ? ' disabled' : '') +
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
    var fit = fitOf(w, n);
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
            NAMES[f] +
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

  /* ── The choices ───────────────────────────────────────────── */

  /* A fit chosen: 100% of it, kept on this device. */
  function chooseFit(w, fit) {
    w.fit = fit === 'width' || fit === 'page' ? fit : 'all';
    w.zoom = 100;
    _write(FIT_KEY, w.fit);
    _write(ZOOM_KEY, null);
  }

  /* − or + (`step`), or a choice from the menu (`zoom`: a fit or a percent). */
  function chooseZoom(w, btn) {
    var key = btn.dataset.zoom;
    if (key && NAMES[key]) return chooseFit(w, key);
    var pct = w.zoom || 100;
    if (key) pct = Number(key);
    else if (Number(btn.dataset.step) > 0)
      pct =
        STEPS.filter(function (s) {
          return s > pct;
        })[0] || pct;
    else
      pct =
        STEPS.filter(function (s) {
          return s < pct;
        }).pop() || pct;
    w.zoom = STEPS.indexOf(pct) >= 0 ? pct : 100;
    _write(ZOOM_KEY, w.zoom === 100 ? null : w.zoom);
  }

  /* The rubric narrowed or widened, kept on this device. */
  function chooseNarrow(w, on) {
    w.focus = !!on;
    _write(NARROW_KEY, on ? '1' : null);
  }

  /* ── Sizing the pages ──────────────────────────────────────── */

  function _aspect(img) {
    var w = Number(img && (img.naturalWidth || img.getAttribute('width')));
    var h = Number(img && (img.naturalHeight || img.getAttribute('height')));
    return w > 0 && h > 0 ? h / w : LETTER;
  }
  function _pad(el, side) {
    return parseFloat(getComputedStyle(el)['padding' + side]) || 0;
  }

  /* Side by Side: as large as a portrait page can be with every page in
     view, side by side up to three, then two or three rows. */
  function grid(n) {
    var cols = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4;
    return { cols: Math.max(1, cols), rows: Math.min(3, Math.ceil(n / Math.max(1, cols))) };
  }

  // The width a page is drawn at for the fit, before the zoom.
  function _fitWidth(fit, room, da, n) {
    if (fit === 'width') return room.w;
    if (fit === 'page') return Math.min(room.w, room.h / da);
    var g = grid(n);
    return Math.min((room.w - (g.cols - 1) * GAP) / g.cols, (room.h - (g.rows - 1) * GAP) / g.rows / da);
  }

  /* Every page's size in pixels for the fit and percent: the sheet takes
     the page as it shows, turned or not; its surface (the picture and the
     marks) keeps the page's own shape and turns inside it. */
  function _size(scroll, w) {
    var sheets = scroll.querySelectorAll('.grader-work-sheet');
    var fit = fitOf(w, sheets.length);
    var z = (w.zoom || 100) / 100;
    var pages = scroll.querySelector('.grader-work-pages');
    if (pages) pages.className = 'grader-work-pages fit-' + fit + (z > 1 ? ' is-zoomed' : '');
    // Laid out (not in a test's document): the room the pages have.
    var room = scroll.clientWidth
      ? {
          w: Math.max(80, scroll.clientWidth - _pad(scroll, 'Left') - _pad(scroll, 'Right')),
          // The height without the sideways scrollbar a zoom brings, so the fit does not shift under it.
          h: Math.max(80, scroll.offsetHeight - _pad(scroll, 'Top') - _pad(scroll, 'Bottom')),
        }
      : null;
    Array.prototype.forEach.call(sheets, function (sheet) {
      var surface = sheet.querySelector('.grader-work-surface');
      var img = sheet.querySelector('.grader-work-img');
      if (!surface) return;
      var turn = w.turns[surface.dataset.fileId] || 0;
      var side = turn % 180 !== 0;
      sheet.dataset.turn = String(turn);
      if (!room) return;
      var a = _aspect(img);
      var da = side ? 1 / a : a;
      var width = Math.max(40, Math.floor(_fitWidth(fit, room, da, sheets.length) * z));
      var height = Math.round(width * da);
      sheet.style.width = width + 'px';
      sheet.style.height = height + 'px';
      surface.style.width = (side ? height : width) + 'px';
      surface.style.height = (side ? width : height) + 'px';
    });
  }

  /* The page under the pane's centre and where on it: { sheet, fx, fy }. */
  function _anchor(scroll) {
    var r = scroll.getBoundingClientRect();
    var cx = r.left + scroll.clientWidth / 2;
    var cy = r.top + scroll.clientHeight / 2;
    /** @type {any} */ var best = null;
    var dist = Infinity;
    Array.prototype.forEach.call(scroll.querySelectorAll('.grader-work-sheet'), function (sheet) {
      var b = sheet.getBoundingClientRect();
      var d = Math.hypot(Math.max(b.left - cx, 0, cx - b.right), Math.max(b.top - cy, 0, cy - b.bottom));
      if (d < dist) {
        dist = d;
        best = { sheet: sheet, fx: b.width ? (cx - b.left) / b.width : 0, fy: b.height ? (cy - b.top) / b.height : 0 };
      }
    });
    return best;
  }
  function _hold(scroll, at) {
    if (!at || !at.sheet.isConnected) return;
    var r = scroll.getBoundingClientRect();
    var b = at.sheet.getBoundingClientRect();
    scroll.scrollLeft += b.left + at.fx * b.width - (r.left + scroll.clientWidth / 2);
    scroll.scrollTop += b.top + at.fy * b.height - (r.top + scroll.clientHeight / 2);
  }

  function _calm() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* `el` glides for one change: its class is on for the glide's length. */
  function glide(el, cls) {
    if (!el || _calm()) return false;
    el.classList.add(cls);
    clearTimeout(el._glideTimer);
    el._glideTimer = setTimeout(function () {
      el.classList.remove(cls);
    }, GLIDE);
    return true;
  }

  /* The pages sized again. `opts.glide`: a zoom or fit change, which glides
     with the point under the centre held through it; `opts.hold`: the
     point is held without a glide (the pane resized). */
  function layout(dialog, w, opts) {
    var scroll = dialog && dialog.querySelector('.grader-work-scroll');
    if (!scroll || !w) return;
    var o = opts || {};
    var at = o.glide || o.hold ? _anchor(scroll) : null;
    var gliding = !!o.glide && glide(scroll, 'zoom-glide');
    // A glide under way keeps its transitions. Otherwise the sizes land at once: no transition
    // (Reduce Motion's 0.01 ms included) keeps the old size on screen when the place is read back.
    if (scroll.classList.contains('zoom-glide') && !o.glide) return _size(scroll, w);
    if (!gliding) scroll.classList.add('is-sizing');
    _size(scroll, w);
    if (!gliding) {
      void scroll.offsetHeight;
      if (at) _hold(scroll, at);
      scroll.classList.remove('is-sizing');
      return;
    }
    if (!at) return;
    if (typeof requestAnimationFrame !== 'function') return _hold(scroll, at);
    var end = Date.now() + GLIDE;
    var frame = function () {
      _hold(scroll, at);
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    frame();
  }

  /* The pane's own size follows the window and the rubric column: the
     pages are sized again as it changes, holding the point at the centre.
     Pictures that load late (no size in the data) size their page then. */
  function bind(dialog, g) {
    var scroll = dialog.querySelector('.grader-work-scroll');
    if (!scroll || scroll._viewBound) return;
    scroll._viewBound = true;
    scroll.addEventListener(
      'load',
      function () {
        if (g.work) _size(scroll, g.work);
      },
      true,
    );
    if (typeof ResizeObserver !== 'function') return;
    var last = '';
    new ResizeObserver(function () {
      var now = scroll.clientWidth + 'x' + scroll.clientHeight;
      if (now === last || !g.work) return;
      last = now;
      layout(dialog, g.work, { hold: true });
    }).observe(scroll);
  }

  /* The page nearest the pane's centre, counted from 0 (what Rotate turns). */
  function pageAtCentre(dialog) {
    var scroll = dialog && dialog.querySelector('.grader-work-scroll');
    var at = scroll && _anchor(scroll);
    if (!at) return 0;
    return Math.max(0, Array.prototype.indexOf.call(scroll.querySelectorAll('.grader-work-sheet'), at.sheet));
  }

  return {
    fresh: fresh,
    fitSaved: fitSaved,
    fitOf: fitOf,
    grid: grid,
    toolsHtml: toolsHtml,
    chooseFit: chooseFit,
    chooseZoom: chooseZoom,
    chooseNarrow: chooseNarrow,
    layout: layout,
    glide: glide,
    bind: bind,
    pageAtCentre: pageAtCentre,
    syncHandle: GraderTop.syncHandle,
    shortLevels: GraderTop.shortLevels,
    STEPS: STEPS,
    ROTATE: ROTATE,
  };
})();
