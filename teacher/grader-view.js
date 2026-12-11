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
  /** @type {Record<string, string>} */ var NAMES = { width: 'Fit Width', page: 'Whole Page', all: 'Side by Side' };
  var GAP = 12; // between pages, as the pane's CSS draws them
  var GLIDE = 240; // the glide's 180 ms and a little room
  var LETTER = 11 / 8.5;

  /**
   * @param {string} key
   * @param {string | number | null} value
   */
  function _write(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(value));
    } catch (e) {
      /* the choice lasts this dialog only */
    }
  }

  /* The fit kept on this device: Whole Page or Side by Side (one page shows
     whole when there is only one), else Fit Width, as the board opens. */
  function fitSaved() {
    var f = _read(FIT_KEY);
    return f === 'page' || f === 'all' ? f : 'width';
  }
  function _zoomSaved() {
    var n = Number(_read(ZOOM_KEY));
    return STEPS.indexOf(n) >= 0 ? n : 100;
  }

  /* A dialog's work state as it opens, or opens on another piece. */
  /** @returns {GvWork} */
  function fresh() {
    return {
      page: 0,
      fit: fitSaved(),
      zoom: _zoomSaved(),
      turns: {},
      focus: _read(NARROW_KEY) === '1',
      // The rubric's dragged width and whether it is over the work (GraderDivider).
      widths: GraderDivider.widthsSaved(),
      place: GraderDivider.placeSaved(),
      pics: {},
    };
  }

  // The fit drawn for `n` pages.
  /**
   * @param {GvWork} w
   * @param {number} n
   * @returns {string}
   */
  function fitOf(w, n) {
    if (w.fit === 'width' || w.fit === 'page') return w.fit;
    return n > 1 ? 'all' : 'page';
  }

  /* ── The choices ───────────────────────────────────────────── */

  /* A fit chosen: 100% of it, kept on this device. */
  /**
   * @param {GvWork} w
   * @param {string} fit
   */
  function chooseFit(w, fit) {
    w.fit = fit === 'page' || fit === 'all' ? fit : 'width';
    w.zoom = 100;
    _write(FIT_KEY, w.fit);
    _write(ZOOM_KEY, null);
  }

  /* − or + (`step`), or a choice from the menu (`zoom`: a fit or a percent). */
  /**
   * @param {GvWork} w
   * @param {HTMLElement} btn
   */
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
  /**
   * @param {GvWork} w
   * @param {boolean} on
   */
  function chooseNarrow(w, on) {
    w.focus = !!on;
    _write(NARROW_KEY, on ? '1' : null);
  }

  /* ── Sizing the pages ──────────────────────────────────────── */

  /** @param {HTMLImageElement | null} img
   * @returns {number} */
  function _aspect(img) {
    var w = Number(img && (img.naturalWidth || img.getAttribute('width')));
    var h = Number(img && (img.naturalHeight || img.getAttribute('height')));
    return w > 0 && h > 0 ? h / w : LETTER;
  }
  /**
   * @param {Element} el
   * @param {string} side
   * @returns {number}
   */
  function _pad(el, side) {
    return (
      parseFloat(
        /** @type {Record<string, string>} */ (/** @type {unknown} */ (getComputedStyle(el)))['padding' + side],
      ) || 0
    );
  }

  /* Side by Side: as large as a portrait page can be with every page in
     view, side by side up to three, then two or three rows. */
  /**
   * @param {number} n
   * @returns {{ cols: number, rows: number }}
   */
  function grid(n) {
    var cols = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4;
    return { cols: Math.max(1, cols), rows: Math.min(3, Math.ceil(n / Math.max(1, cols))) };
  }

  // The width a page is drawn at for the fit, before the zoom.
  /**
   * @param {string} fit
   * @param {GvRoom} room
   * @param {number} da
   * @param {number} n
   * @returns {number}
   */
  function _fitWidth(fit, room, da, n) {
    if (fit === 'width') return room.w;
    if (fit === 'page') return Math.min(room.w, room.h / da);
    var g = grid(n);
    return Math.min((room.w - (g.cols - 1) * GAP) / g.cols, (room.h - (g.rows - 1) * GAP) / g.rows / da);
  }

  /* Every page's size in pixels for the fit and percent: the sheet takes
     the page as it shows, turned or not; its surface (the picture and the
     marks) keeps the page's own shape and turns inside it. */
  /**
   * @param {GvScroll} scroll
   * @param {GvWork} w
   */
  function _size(scroll, w) {
    var sheets = scroll.querySelectorAll('.grader-work-sheet');
    var fit = fitOf(w, sheets.length);
    var z = (w.zoom || 100) / 100;
    var pages = scroll.querySelector('.grader-work-pages');
    if (pages) pages.className = 'grader-work-pages fit-' + fit + (z > 1 ? ' is-zoomed' : '');
    // Zoomed in, the pages have half a pane of room to move every way (GraderPan; teacher/grader.css).
    var pan = !!pages && z > 1;
    scroll.style.setProperty('--pan-x', (pan ? Math.round(scroll.offsetWidth / 2) : 0) + 'px');
    scroll.style.setProperty('--pan-y', (pan ? Math.round(scroll.offsetHeight / 2) : 0) + 'px');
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
      if (sheet.classList.contains('is-writing')) return room && _sizeWriting(sheet, fit, room, sheets.length, z);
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

  /* A sheet of writing (shared/writing-work.js): as wide as a letter page would be for the fit and percent, at
     least a page tall and as long as the writing, its words scaled with it. It never turns. */
  /**
   * @param {HTMLElement} sheet
   * @param {string} fit
   * @param {GvRoom} room
   * @param {number} n
   * @param {number} z
   */
  function _sizeWriting(sheet, fit, room, n, z) {
    // The comment column (teacher/writing-comments.js) takes its room beside the sheet while it shows.
    var col = Number(sheet.dataset.col) || 0;
    if (col && fit !== 'all') room = { w: Math.max(80, room.w - col), h: room.h };
    var width = Math.max(40, Math.floor(_fitWidth(fit, room, LETTER, n) * z));
    sheet.dataset.turn = '0';
    sheet.style.width = width + 'px';
    sheet.style.height = '';
    sheet.style.minHeight = Math.round(width * LETTER) + 'px';
    var words = /** @type {HTMLElement | null} */ (sheet.querySelector('.grader-work-writing'));
    if (words) words.style.fontSize = window.WritingWork.fontPx(z) + 'px';
  }

  /* The page under the pane's centre and where on it: { sheet, fx, fy }. */
  /* The pane's centre on screen. The dialog's pop-in scales it (98% at first), so the
     pane's own width is turned into screen pixels before it is halved. */
  /**
   * @param {GvScroll} scroll
   * @returns {GvMid}
   */
  function _mid(scroll) {
    var r = scroll.getBoundingClientRect();
    var k = scroll.offsetWidth ? r.width / scroll.offsetWidth : 1;
    // A pinch zooms about the point between the fingers, held for its zoom (GraderPan).
    var at = scroll._zoomAt;
    return {
      x: at ? at.x : r.left + (scroll.clientLeft + scroll.clientWidth / 2) * k,
      y: at ? at.y : r.top + (scroll.clientTop + scroll.clientHeight / 2) * k,
      k: k,
    };
  }
  /**
   * @param {GvScroll} scroll
   * @returns {GvAnchor | null}
   */
  function _anchor(scroll) {
    var m = _mid(scroll);
    var cx = m.x;
    var cy = m.y;
    /** @type {GvAnchor | null} */ var best = null;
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
  /**
   * @param {GvScroll} scroll
   * @param {GvAnchor | null} at
   */
  function _hold(scroll, at) {
    if (!at || !at.sheet.isConnected) return;
    var m = _mid(scroll);
    var b = at.sheet.getBoundingClientRect();
    // Screen pixels back into the pane's own scroll pixels.
    scroll.scrollLeft += (b.left + at.fx * b.width - m.x) / m.k;
    scroll.scrollTop += (b.top + at.fy * b.height - m.y) / m.k;
  }

  function _calm() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* `el` glides for one change: its class is on for the glide's length. */
  /**
   * @param {GvScroll | null} el
   * @param {string} cls
   * @returns {boolean}
   */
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
  /**
   * @param {GvDialog} dialog
   * @param {GvWork} w
   * @param {GvLayoutOpts} [opts]
   */
  function layout(dialog, w, opts) {
    var scroll = /** @type {GvScroll} */ (dialog && dialog.querySelector('.grader-work-scroll'));
    if (!scroll || !w) return;
    dialog._graderWork = w; // for relayout
    var o = opts || {};
    // A zoom pressed before the last one's hold has landed keeps that one's point. Read again,
    // the centre would land wherever the scroll had got to, which trails the growing page on a
    // slow machine: three quick presses drifted 7% on a CI runner (run 46331500522). Only the
    // pane's centre is kept so: a pinch or Ctrl-wheel step is held about the fingers or the
    // pointer, read again each step as they move (GraderPan).
    var held = o.glide && !scroll._zoomAt && scroll._holdAt;
    var at = held && held.centre && held.sheet.isConnected ? held : o.glide || o.hold ? _anchor(scroll) : null;
    if (at && at !== held) at.centre = !scroll._zoomAt;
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
    // One hold at a time: a zoom pressed during a glide stops the last glide's hold, which
    // would pull toward its own point (a runner drawing a few frames a second drifted 5%).
    var id = (scroll._holdId = (scroll._holdId || 0) + 1);
    scroll._holdAt = at;
    var end = Date.now() + GLIDE;
    var frame = function () {
      if (scroll._holdId !== id) return;
      _hold(scroll, at);
      if (Date.now() < end) requestAnimationFrame(frame);
    };
    frame();
    // And once more when the glide has landed, whatever the frame rate.
    setTimeout(function () {
      if (scroll._holdId !== id) return;
      _hold(scroll, at);
      scroll._holdAt = null;
    }, GLIDE + 20);
  }

  /* The pane's own size follows the window and the rubric column: the
     pages are sized again as it changes, holding the point at the centre.
     Pictures that load late (no size in the data) size their page then. */
  /**
   * @param {HTMLElement} dialog
   * @param {GvGrader} g
   */
  function bind(dialog, g) {
    var scroll = /** @type {GvScroll} */ (dialog.querySelector('.grader-work-scroll'));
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
      GraderTools.fitBars(dialog.querySelector('.grader-work'));
      if (window.MarkUp) MarkUp.refit();
    }).observe(scroll);
  }

  /* The pane put where it was (`at`, the same student drawn again), or at the work's home: the
     top of the first page at the top of the pane, centred across it. */
  /**
   * @param {HTMLElement} scroll
   * @param {{ left: number, top: number }} [at]
   */
  function putPane(scroll, at) {
    var pages = scroll.querySelector('.grader-work-pages');
    var to = at || { left: 0, top: 0 };
    if (!at && pages && scroll.clientWidth) {
      var wide = pages.clientWidth - _pad(pages, 'Left') - _pad(pages, 'Right');
      var pane = scroll.clientWidth - _pad(scroll, 'Left') - _pad(scroll, 'Right');
      to = { left: Math.round(_pad(pages, 'Left') + Math.max(0, (wide - pane) / 2)), top: _pad(pages, 'Top') };
    }
    scroll.scrollTop = to.top;
    scroll.scrollLeft = to.left;
  }

  /* The page nearest the pane's centre, counted from 0 (what Rotate turns). */
  /** @param {HTMLElement | null} dialog
   * @returns {number} */
  function pageAtCentre(dialog) {
    var scroll = /** @type {GvScroll} */ (dialog && dialog.querySelector('.grader-work-scroll'));
    var at = scroll && _anchor(scroll);
    if (!at) return 0;
    // A photo page's place among the photos: the writing's sheet is not one (Rotate and Mark Up are the photos').
    var photos = scroll.querySelectorAll('.grader-work-sheet:not(.is-writing)');
    return Math.max(0, Array.prototype.indexOf.call(photos, at.sheet));
  }

  /* A page's picture goes in. Until it has loaded the surface is a grey box
     and the <img> stays hidden, so the browser's broken-picture icon and the
     alt text never show while it comes (grader.css, .is-loaded; called from assign-grader-work.js). A picture
     loaded before is shown at once when the pane is drawn again. */
  /**
   * @param {HTMLElement} surface
   * @param {HTMLImageElement} img
   * @param {string} url
   * @param {boolean} loaded
   * @param {GvPic} [pic]
   */
  function showPage(surface, img, url, loaded, pic) {
    if (loaded) surface.classList.add('is-loaded');
    if (img.getAttribute('src') === url && img.complete && img.naturalWidth) {
      surface.classList.add('is-loaded');
      return;
    }
    img.addEventListener(
      'load',
      function () {
        surface.classList.add('is-loaded');
        if (pic) pic.loaded = true;
      },
      { once: true },
    );
    if (img.getAttribute('src') !== url) img.src = url;
  }

  return {
    fresh: fresh,
    showPage: showPage,
    putPane: putPane,
    fitSaved: fitSaved,
    fitOf: fitOf,
    grid: grid,
    /**
     * @param {GvWork} w
     * @param {number} n
     * @param {unknown} versions
     * @param {unknown} markUp
     * @param {unknown} marking
     * @returns {string}
     */
    toolsHtml: function (w, n, versions, markUp, marking) {
      return GraderTools.toolsHtml(w, n, versions, markUp, marking);
    },
    chooseFit: chooseFit,
    chooseZoom: chooseZoom,
    chooseNarrow: chooseNarrow,
    layout: layout,
    glide: glide,
    bind: bind,
    pageAtCentre: pageAtCentre,
    // The pages sized again with the fit last laid out: the comment column shown or taken away (W6).
    relayout: function (/** @type {GvDialog | null} */ dialog) {
      if (dialog && dialog._graderWork) layout(dialog, dialog._graderWork, { hold: true });
    },
    STEPS: STEPS,
    NAMES: NAMES,
    MENU_PERCENTS: MENU_PERCENTS,
  };
})();
