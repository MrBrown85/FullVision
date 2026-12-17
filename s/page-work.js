// @ts-check
/* page-work.js — See Your Work, with Show Marks: a returned piece's pages and the marks given on them. Moved from s/page-view.js
   on 2026-11-30 with scripts/split/cut.mjs, as text, unchanged. StudentPageView hands
   over what this file uses through configure(). It loads before page-view.js. */
import { esc } from '../shared/html.js';

export const StudentPageWork = (function () {
  'use strict';

  /* Handed over by StudentPageView (configure). */
  /** @type {any} */ let BACK_ARROW;
  /** @type {any} */ let NEXT_ARROW;
  /** @type {any} */ let SEP;
  /** @type {any} */ let feedbackPiece;
  /** @type {any} */ let pieceIn;
  /** @type {any} */ let reflectButtonHtml;
  /** @param {any} h */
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
  /** @param {any} m */
  function marksLine(m) {
    if (!m) return '';
    var pages = m.pages === 1 ? '1 page' : m.pages + ' pages';
    if (!m.notes) return pages + ' with marks';
    return pages + SEP + (m.notes === 1 ? '1 note' : m.notes + ' notes') + ' on your work';
  }

  // "1 page", "2 pages": what is there when no marks were given.
  /** @param {any} n */
  function pagesLine(n) {
    return n === 1 ? '1 page' : n + ' pages';
  }

  // Can See Your Work open on piece `p`: pages handed in, or marks given on them.
  /** @param {any} p */
  function canSeeWork(p) {
    return !!(p && (p.marks || p.pages > 0));
  }

  /** @param {any} p */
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

  /** @param {any} ui @param {any} p */
  function workOpen(ui, p) {
    return !!(ui.work && p && ui.work === p.id && canSeeWork(p));
  }

  /* See Your Work open with nothing under it but the list: opened from a
     row on My Learning (a piece with pages and no feedback) or from the
     card of work sent. With Your Feedback under it, feedbackBody draws it. */
  /** @param {any} view @param {any} ui */
  function workPiece(view, ui) {
    if (!view || !ui.work || feedbackPiece(view, ui)) return null;
    var p = pieceIn(view.work, ui.work);
    return p && p.id === ui.work && canSeeWork(p) ? p : null;
  }

  // Only a picture this page made or ships: a blob: address, or a drawn sample page.
  var PAGE_URL = /^(blob:|(\.\.)?\/assets\/sample-(work|handouts)\/)[^"'<>\s]*$/;

  // The pages fetched for piece `p`, when they are in: [ { url, marks } ], or null.
  /** @param {any} ui @param {any} p */
  function readyPages(ui, p) {
    var got = ui.workPages && p && ui.workPages.id === p.id ? ui.workPages : null;
    if (!got || got.state !== 'ready') return null;
    return (Array.isArray(got.pages) ? got.pages : []).filter(function (/** @type {{ url: string }} */ pg) {
      return pg && typeof pg.url === 'string' && PAGE_URL.test(pg.url);
    });
  }

  // The note open on a page, by number from 1: "piece|page" → n. Tap a number to open, tap it or the page to shut.
  /** @type {{ key: string, n: number }} */
  let noteAt = { key: '', n: 0 };

  // The way between the pages, on the page itself: a round arrow at each side, none past the first or last.
  /** @param {any} i @param {any} n */
  function arrowsHtml(i, n) {
    if (n < 2) return '';
    let arrow = function (
      /** @type {number} */ to,
      /** @type {string} */ cls,
      /** @type {string} */ label,
      /** @type {boolean} */ off,
    ) {
      return (
        '<button type="button" class="sp-work-turn ' +
        cls +
        '" data-act="work-page" data-page="' +
        to +
        '" aria-label="' +
        label +
        '"' +
        (off ? ' disabled' : '') +
        '>' +
        BACK_ARROW +
        '</button>'
      );
    };
    return (
      arrow(i - 1, 'sp-work-prev', 'Previous Page', i === 0) + arrow(i + 1, 'sp-work-next', 'Next Page', i === n - 1)
    );
  }

  // Every page small, in a row under it, the one showing outlined; the row slides to keep it in view (settle).
  /** @param {any} pages @param {any} i */
  function thumbsStripHtml(pages, i) {
    if (pages.length < 2) return '';
    return (
      '<div class="sp-work-thumbs" role="group" aria-label="' +
      esc('Page ' + (i + 1) + ' of ' + pages.length) +
      '">' +
      pages
        .map(function (/** @type {{ url: string }} */ pg, /** @type {number} */ k) {
          return (
            '<button type="button" class="sp-work-th' +
            (k === i ? ' sp-work-th-on' : '') +
            '" data-act="work-page" data-page="' +
            k +
            '" aria-label="' +
            esc('Page ' + (k + 1)) +
            '"' +
            (k === i ? ' aria-current="true"' : '') +
            '><img src="' +
            esc(pg.url) +
            '" alt=""><span>' +
            (k + 1) +
            '</span></button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** @param {any} showing */
  function marksSwitchHtml(showing) {
    return (
      '<div class="sp-work-bar"><button type="button" class="sp-work-switch" role="switch" data-act="work-marks" aria-checked="' +
      (showing ? 'true' : 'false') +
      '"><span class="sp-work-track" aria-hidden="true"><span class="sp-work-knob"></span></span><span>Show Marks</span></button></div>'
    );
  }

  /* A page of the work, whole, never cut: the photo with the marks the student was given over it, the arrows on
     it, which page this is, then every page small, Show Marks, and the notes written out. Inside Your Feedback
     (`inline`) the page's number holds the focus a turn of the page leaves on it. */
  /** @param {any} view @param {any} ui @param {any} pages @param {any} p @param {any} inline */
  function workPageHtml(view, ui, pages, p, inline) {
    var n = pages.length;
    var i = Math.max(0, Math.min(n - 1, Number(ui.workPage) || 0));
    var page = pages[i];
    let marked = !!(p && p.marks); // Show Marks is there only on a piece the student was given marks on.
    var showing = marked && !ui.marksOff;
    let key = p.id + '|' + i;
    let open = showing && noteAt.key === key ? noteAt.n : 0;
    let drawn = showing ? WorkMarks.marksHtml(page.marks, open) : { over: '', notes: [] };
    var alt = 'Your page ' + (i + 1) + (showing && drawn.over ? ' with your teacher’s marks' : '');
    let num = n > 1 ? esc(i + 1 + ' / ' + n) : '';
    return (
      '<figure class="sp-work-page"' +
      (open ? ' data-act="work-note" data-note="0"' : '') +
      '><img class="sp-work-img" src="' +
      esc(page.url) +
      '" alt="' +
      esc(alt) +
      '"><div class="sp-work-over">' +
      drawn.over +
      '</div>' +
      arrowsHtml(i, n) +
      (num
        ? '<span class="sp-work-num"' + (inline ? ' id="sp-work-title" tabindex="-1"' : '') + '>' + num + '</span>'
        : '') +
      '</figure>' +
      thumbsStripHtml(pages, i) +
      (marked ? marksSwitchHtml(showing) : '') +
      WorkMarks.notesListHtml(drawn.notes, open)
    );
  }

  // A tap on a note's number, or on the page with a note open: the note opens, or shuts. The page's state stays.
  /** @param {any} next @param {any} view @param {any} act @param {any} el */
  function press(next, view, act, el) {
    let p = view && next.work ? pieceIn(view.work, next.work) : null;
    if (!p || !p.marks) return null;
    let n = Number((el && el.getAttribute && el.getAttribute('data-note')) || 0) || 0;
    let key = p.id + '|' + Math.max(0, Number(next.workPage) || 0);
    noteAt = n && !(noteAt.key === key && noteAt.n === n) ? { key: key, n: n } : { key: '', n: 0 };
    return { ui: next, focus: noteAt.n ? '.sp-work-pin[data-note="' + n + '"]' : '.sp-work-page', stay: true };
  }

  // After drawing: the row of small pages slides so the one showing is in its middle.
  /** @param {any} root */
  function settle(root) {
    let on = root && root.querySelector ? root.querySelector('.sp-work-th-on') : null;
    let strip = on && on.parentElement;
    if (!strip) return;
    strip.scrollLeft = Math.max(0, on.offsetLeft - strip.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2);
  }

  /* Your Work inside Your Feedback: the writing sent with it and the pages, as See Your Work draws them. */
  /** @param {any} view @param {any} ui @param {any} p */
  function inlineHtml(view, ui, p) {
    return '<div class="sp-work sp-work-inline">' + bodyHtml(view, ui, p, true) + '</div>';
  }

  // The pages, or why they are not here: loading, failed, or none that can be shown.
  /** @param {any} view @param {any} ui @param {any} p @param {any} inline */
  function bodyHtml(view, ui, p, inline) {
    var got = ui.workPages && ui.workPages.id === p.id ? ui.workPages : null;
    let pages = readyPages(ui, p) || [];
    // Writing sent with the work comes first, with the teacher's comments (s/writing-returned.js).
    var wr = window.WritingReturned ? window.WritingReturned.html(ui, p) : '';
    if (got && got.state === 'failed') {
      return (
        '<p class="sp-lead sp-msg" role="alert">Your work didn’t load. Check your internet and try again.</p>' +
        '<button type="button" class="sp-btn sp-btn-tint sp-work-retry" data-act="work-retry" data-piece="' +
        esc(p.id) +
        '">Try Again</button>'
      );
    }
    if (!got || got.state !== 'ready') return '<p class="sp-lead sp-msg-calm" role="status">Getting your work…</p>';
    if (!pages.length) {
      // Pages that came but can't be shown still say so; writing alone needs no such line.
      var none = '<p class="sp-lead sp-msg-calm">Your pages can’t be shown here.</p>';
      return wr + (!wr || (Array.isArray(got.pages) && got.pages.length) ? none : '');
    }
    return wr + workPageHtml(view, ui, pages, p, inline);
  }

  /* See Your Work: the way back (to Your Feedback, the card of work sent, or My Learning, whichever it was opened
     from), the piece's title, which page this is, and the pages. */
  /** @param {any} view @param {any} ui @param {any} p */
  function seeWorkPaneHtml(view, ui, p) {
    let pages = readyPages(ui, p) || [];
    let i = Math.max(0, Math.min(pages.length - 1, Number(ui.workPage) || 0));
    return (
      '<section class="sp-feedback sp-work" aria-labelledby="sp-work-title">' +
      '<div class="sp-work-head"><button type="button" class="sp-head-icon" data-act="work-close" aria-label="Back">' +
      BACK_ARROW +
      '</button><div class="sp-work-words"><h1 class="sp-work-title" id="sp-work-title" tabindex="-1">' +
      esc(p.title) +
      '</h1>' +
      (pages.length ? '<p class="sp-fb-sub">' + esc('Page ' + (i + 1) + ' of ' + pages.length) + '</p>' : '') +
      '</div></div>' +
      bodyHtml(view, ui, p, false) +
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
    inlineHtml: inlineHtml,
    press: press,
    settle: settle,
  };
})();

window.StudentPageWork = StudentPageWork; // bridge until the classic files that read it import it
