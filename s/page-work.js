// @ts-check
/* page-work.js — See Your Work, with Show Marks: a returned piece's pages and the marks given on them. Moved from s/page-view.js
   on 2026-11-30 with scripts/split/cut.mjs, as text, unchanged. StudentPageView hands
   over what this file uses through configure(). It loads before page-view.js. */
/** @type {any} */ (window).StudentPageWork = (function () {
  'use strict';

  /* Handed over by StudentPageView (configure). */
  var BACK_ARROW, NEXT_ARROW, SEP, feedbackPiece, pieceIn, reflectButtonHtml;
  function configure(h) {
    if ('BACK_ARROW' in h) BACK_ARROW = h.BACK_ARROW;
    if ('NEXT_ARROW' in h) NEXT_ARROW = h.NEXT_ARROW;
    if ('SEP' in h) SEP = h.SEP;
    if ('feedbackPiece' in h) feedbackPiece = h.feedbackPiece;
    if ('pieceIn' in h) pieceIn = h.pieceIn;
    if ('reflectButtonHtml' in h) reflectButtonHtml = h.reflectButtonHtml;
  }

  /* ── See Your Work, with Show Marks (S9-F3) ────────────────────
     The artboard's "Student: Returned Photo With Marks" and the See Your
     Work row on Your Feedback ("2 pages · 3 notes on your work"). Since
     Nov 18 (DECISIONS, "See Your Work from My Learning (2026-11-18)") every
     piece with pages handed in has it, sent by the student or added by the
     teacher (the view's piece.pages), marks or not: Your Feedback offers
     it, a row on My Learning with pages and no feedback opens it, and so
     does the card of work sent. Marks are drawn only where the `feedback`
     reply says the student was given some (piece.marks). The pages themselves are fetched by
     whoever draws the page (s/feedback.js on the student's device, the
     preview from the teacher's cache) and handed in as ui.workPages:
     { id, state: 'loading' | 'ready' | 'failed', pages: [ { url, marks } ] },
     the marks being the copy the student was given, never the teacher's
     working copy. A mark is drawn over the photo, never into it: the
     photo is shown as it was sent. */

  // "2 pages · 3 notes on your work" (the board's); with no note, "1 page with marks" (mine).
  function marksLine(m) {
    if (!m) return '';
    var pages = m.pages === 1 ? '1 page' : m.pages + ' pages';
    if (!m.notes) return pages + ' with marks';
    return pages + SEP + (m.notes === 1 ? '1 note' : m.notes + ' notes') + ' on your work';
  }

  // "1 page", "2 pages": what is there when no marks were given.
  function pagesLine(n) {
    return n === 1 ? '1 page' : n + ' pages';
  }

  // Can See Your Work open on piece `p`: pages handed in, or marks given on them.
  function canSeeWork(p) {
    return !!(p && (p.marks || p.pages > 0));
  }

  function seeWorkHtml(p) {
    if (!canSeeWork(p)) return '';
    return (
      '<button type="button" class="sp-fb-card sp-fb-work" data-act="work" data-piece="' +
      esc(p.id) +
      '"><span class="sp-fb-work-words"><span class="sp-fb-work-title">See Your Work</span><span class="sp-fb-work-line">' +
      esc(p.marks ? marksLine(p.marks) : pagesLine(p.pages)) +
      '</span></span>' +
      NEXT_ARROW +
      '</button>'
    );
  }

  function workOpen(ui, p) {
    return !!(ui.work && p && ui.work === p.id && canSeeWork(p));
  }

  /* See Your Work open with nothing under it but the list: opened from a
     row on My Learning (a piece with pages and no feedback) or from the
     card of work sent. With Your Feedback under it, feedbackBody draws it. */
  function workPiece(view, ui) {
    if (!view || !ui.work || feedbackPiece(view, ui)) return null;
    var p = pieceIn(view.work, ui.work);
    return p && p.id === ui.work && canSeeWork(p) ? p : null;
  }

  // Only a picture this page made or ships: a blob: address, or a drawn sample page.
  var PAGE_URL = /^(blob:|(\.\.)?\/assets\/sample-(work|handouts)\/)[^"'<>\s]*$/;

  // The pages fetched for piece `p`, when they are in: [ { url, marks } ], or null.
  function readyPages(ui, p) {
    var got = ui.workPages && p && ui.workPages.id === p.id ? ui.workPages : null;
    if (!got || got.state !== 'ready') return null;
    return (Array.isArray(got.pages) ? got.pages : []).filter(function (pg) {
      return pg && typeof pg.url === 'string' && PAGE_URL.test(pg.url);
    });
  }

  var INKS = { red: 'red', green: 'green', blue: 'blue' };
  var MARK_TYPES = { pen: 1, highlight: 1, note: 1, tick: 1, cross: 1 };

  // A place on the page, 0 to 1 from its top left, as a percent; null when it is not one.
  function placeOf(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1 ? Math.round(v * 10000) / 100 : null;
  }
  function inkOf(m, fallback) {
    return 'sp-ink-' + (INKS[m.color] || fallback);
  }
  function placed(x, y) {
    return ' style="left:' + x + '%;top:' + y + '%"';
  }

  /* One page's marks, drawn over the photo: lines and highlights in one
     drawing the size of the page; ticks, crosses and numbered notes placed
     on it. The notes' words are listed under the page, by number. Anything
     that is not a mark of the contract's five kinds, or has no place on
     the page, is left out. */
  function marksHtml(marks) {
    var all = marks && typeof marks === 'object' && Array.isArray(marks.marks) ? marks.marks.slice(0, 500) : [];
    var lines = '';
    var over = '';
    var notes = [];
    all.forEach(function (m) {
      if (!m || typeof m !== 'object' || !MARK_TYPES[m.type]) return;
      if (m.type === 'pen' || m.type === 'highlight') {
        var pts = (Array.isArray(m.points) ? m.points : [])
          .map(function (pt) {
            var x = Array.isArray(pt) ? placeOf(pt[0]) : null;
            var y = Array.isArray(pt) ? placeOf(pt[1]) : null;
            return x == null || y == null ? null : x + ',' + y;
          })
          .filter(Boolean);
        if (pts.length < 2) return;
        lines +=
          '<polyline class="sp-work-' +
          m.type +
          ' ' +
          inkOf(m, m.type === 'highlight' ? 'blue' : 'red') +
          '" points="' +
          pts.join(' ') +
          '" vector-effect="non-scaling-stroke"/>';
        return;
      }
      var x = placeOf(m.x);
      var y = placeOf(m.y);
      if (x == null || y == null) return;
      if (m.type === 'note') {
        var words = typeof m.text === 'string' ? m.text.trim().slice(0, 500) : '';
        if (!words) return;
        notes.push(words);
        over += '<span class="sp-work-pin"' + placed(x, y) + '>' + notes.length + '</span>';
        return;
      }
      over +=
        '<span class="sp-work-mark ' +
        inkOf(m, m.type === 'tick' ? 'green' : 'red') +
        '"' +
        placed(x, y) +
        '>' +
        (m.type === 'tick' ? '✓' : '✗') +
        '</span>';
    });
    return {
      over:
        (lines
          ? '<svg class="sp-work-ink" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">' +
            lines +
            '</svg>'
          : '') + over,
      notes: notes,
    };
  }

  function workPageHtml(view, ui, pages, p) {
    var n = pages.length;
    var i = Math.max(0, Math.min(n - 1, Number(ui.workPage) || 0));
    var page = pages[i];
    // Show Marks is there only on a piece the student was given marks on.
    var marked = !!(p && p.marks);
    var showing = marked && !ui.marksOff;
    var drawn = showing ? marksHtml(page.marks) : { over: '', notes: [] };
    var alt = 'Your page ' + (i + 1) + (showing && drawn.over ? ' with your teacher’s marks' : '');
    var dots = '';
    for (var k = 0; k < n; k++) dots += '<span class="sp-work-dot' + (k === i ? ' sp-work-dot-on' : '') + '"></span>';
    return (
      '<figure class="sp-work-page"><img class="sp-work-img" src="' +
      esc(page.url) +
      '" alt="' +
      esc(alt) +
      '"><div class="sp-work-over" aria-hidden="true">' +
      drawn.over +
      '</div></figure>' +
      (drawn.notes.length
        ? '<ol class="sp-work-notes" aria-label="Notes on This Page">' +
          drawn.notes
            .map(function (t, k) {
              return (
                '<li><span class="sp-work-pin sp-work-pin-in" aria-hidden="true">' +
                (k + 1) +
                '</span><span>' +
                esc(t) +
                '</span></li>'
              );
            })
            .join('') +
          '</ol>'
        : '') +
      // The way between the pages and Show Marks; one page with no marks needs neither.
      (n > 1 || marked
        ? '<div class="sp-work-bar">' +
          (n > 1
            ? '<button type="button" class="sp-head-icon" data-act="work-page" data-page="' +
              (i - 1) +
              '" aria-label="Previous Page"' +
              (i === 0 ? ' disabled' : '') +
              '>' +
              BACK_ARROW +
              '</button><span class="sp-work-dots" role="img" aria-label="' +
              esc('Page ' + (i + 1) + ' of ' + n) +
              '">' +
              dots +
              '</span><button type="button" class="sp-head-icon sp-work-next" data-act="work-page" data-page="' +
              (i + 1) +
              '" aria-label="Next Page"' +
              (i === n - 1 ? ' disabled' : '') +
              '>' +
              BACK_ARROW +
              '</button>'
            : '') +
          (marked
            ? '<button type="button" class="sp-work-switch" role="switch" data-act="work-marks" aria-checked="' +
              (showing ? 'true' : 'false') +
              '"><span class="sp-work-track" aria-hidden="true"><span class="sp-work-knob"></span></span><span>Show Marks</span></button>'
            : '') +
          '</div>'
        : '')
    );
  }

  /* See Your Work: the way back (to Your Feedback, the card of work sent,
     or My Learning, whichever it was opened from), the piece's title, which
     page this is, the page with the marks the student was given over it,
     Show Marks when there are marks, and a way between the pages. */
  function seeWorkPaneHtml(view, ui, p) {
    var got = ui.workPages && ui.workPages.id === p.id ? ui.workPages : null;
    var pages = readyPages(ui, p) || [];
    var i = Math.max(0, Math.min(pages.length - 1, Number(ui.workPage) || 0));
    // Writing sent with the work comes first, with the teacher's comments (s/writing-returned.js).
    var wr = window.WritingReturned ? window.WritingReturned.html(ui, p) : '';
    var body;
    if (got && got.state === 'failed') {
      body =
        '<p class="sp-lead sp-msg" role="alert">Your work didn’t load. Check your internet and try again.</p>' +
        '<button type="button" class="sp-btn sp-btn-tint sp-work-retry" data-act="work-retry" data-piece="' +
        esc(p.id) +
        '">Try Again</button>';
    } else if (!got || got.state !== 'ready') {
      body = '<p class="sp-lead sp-msg-calm" role="status">Getting your work…</p>';
    } else if (!pages.length) {
      // Pages that came but can't be shown still say so; writing alone needs no such line.
      var none = '<p class="sp-lead sp-msg-calm">Your pages can’t be shown here.</p>';
      body = wr + (!wr || (Array.isArray(got.pages) && got.pages.length) ? none : '');
    } else {
      body = wr + workPageHtml(view, ui, pages, p);
    }
    return (
      '<section class="sp-feedback sp-work" aria-labelledby="sp-work-title">' +
      '<div class="sp-work-head"><button type="button" class="sp-head-icon" data-act="work-close" aria-label="Back">' +
      BACK_ARROW +
      '</button><div class="sp-work-words"><h1 class="sp-work-title" id="sp-work-title" tabindex="-1">' +
      esc(p.title) +
      '</h1>' +
      (pages.length ? '<p class="sp-fb-sub">' + esc('Page ' + (i + 1) + ' of ' + pages.length) + '</p>' : '') +
      '</div></div>' +
      body +
      reflectButtonHtml(view, p) +
      '</section>'
    );
  }

  return {
    configure: configure,
    PAGE_URL: PAGE_URL,
    canSeeWork: canSeeWork,
    marksLine: marksLine,
    pagesLine: pagesLine,
    readyPages: readyPages,
    seeWorkHtml: seeWorkHtml,
    seeWorkPaneHtml: seeWorkPaneHtml,
    workOpen: workOpen,
    workPiece: workPiece,
  };
})();
