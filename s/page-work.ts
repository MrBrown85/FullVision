// @ts-check
/* page-work.js — View Work, with Show Marks: a returned piece's pages and the marks given on them. Moved from s/page-view.js
   on 2026-11-30 with scripts/split/cut.mjs, as text, unchanged. StudentPageView hands
   over what this file uses through configure(). It loads before page-view.js. */
import { esc } from '../shared/html.ts';

/** What StudentPageView hands over, in two calls (configure). */
interface WorkDeps {
  BACK_ARROW: string;
  NEXT_ARROW: string;
  SEP: string;
  feedbackPiece: (view: SvView, ui: SvUi) => SvPiece | null;
  pieceIn: <T extends { id?: unknown }>(pieces: T[], id: unknown) => T | null;
  reflectButtonHtml: (view: SvView, p: SvPiece, primary?: boolean) => string;
}

export const StudentPageWork = (function () {
  'use strict';

  /* Handed over by StudentPageView (configure). */
  let BACK_ARROW: string;
  let NEXT_ARROW: string;
  let SEP: string;
  let feedbackPiece: (view: SvView, ui: SvUi) => SvPiece | null;
  let pieceIn: <T extends { id?: unknown }>(pieces: T[], id: unknown) => T | null;
  let reflectButtonHtml: (view: SvView, p: SvPiece, primary?: boolean) => string;
  function configure(h: Partial<WorkDeps>) {
    if ('BACK_ARROW' in h) BACK_ARROW = h.BACK_ARROW!;
    if ('NEXT_ARROW' in h) NEXT_ARROW = h.NEXT_ARROW!;
    if ('SEP' in h) SEP = h.SEP!;
    if ('feedbackPiece' in h) feedbackPiece = h.feedbackPiece!;
    if ('pieceIn' in h) pieceIn = h.pieceIn!;
    if ('reflectButtonHtml' in h) reflectButtonHtml = h.reflectButtonHtml!;
  }

  /* ── View Work, with Show Marks (S9-F3) ────────────────────
     The artboard's "Student: Returned Photo With Marks" and the See Your
     Work row on Your Feedback ("2 pages · 3 notes on your work"). Since
     Nov 18 (DECISIONS, "View Work from My Learning (2026-11-18)") every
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
  function marksLine(m: NonNullable<SvPiece['marks']>) {
    if (!m) return '';
    const pages = m.pages === 1 ? '1 page' : m.pages + ' pages';
    if (!m.notes) return pages + ' with marks';
    return pages + SEP + (m.notes === 1 ? '1 note' : m.notes + ' notes') + ' on your work';
  }

  // "1 page", "2 pages": what is there when no marks were given.
  function pagesLine(n: number) {
    return n === 1 ? '1 page' : n + ' pages';
  }

  // Can View Work open on piece `p`: pages handed in, or marks given on them.
  function canSeeWork(p: SvPiece) {
    return !!(p && (p.marks || p.pages > 0));
  }

  function seeWorkHtml(p: SvPiece) {
    if (!canSeeWork(p)) return '';
    return (
      '<button type="button" class="sp-fb-card sp-fb-work" data-act="work" data-piece="' +
      esc(p.id) +
      '"><span class="sp-fb-work-words"><span class="sp-fb-work-title">View Work</span><span class="sp-fb-work-line">' +
      esc(p.marks ? marksLine(p.marks) : pagesLine(p.pages)) +
      '</span></span>' +
      NEXT_ARROW +
      '</button>'
    );
  }

  function workOpen(ui: SvUi, p: SvPiece) {
    return !!(ui.work && p && ui.work === p.id && canSeeWork(p));
  }

  /* View Work open with nothing under it but the list: opened from a
     row on My Learning (a piece with pages and no feedback) or from the
     card of work sent. With Your Feedback under it, feedbackBody draws it. */
  function workPiece(view: SvView, ui: SvUi) {
    if (!view || !ui.work || feedbackPiece(view, ui)) return null;
    const p = pieceIn(view.work, ui.work);
    return p && p.id === ui.work && canSeeWork(p) ? p : null;
  }

  // Only a picture this page made or ships: a blob: address, or a drawn sample page.
  const PAGE_URL = /^(blob:|(\.\.)?\/assets\/sample-(work|handouts)\/)[^"'<>\s]*$/;

  // The pages fetched for piece `p`, when they are in: [ { url, marks } ], or null.
  function readyPages(ui: SvUi, p: SvPiece) {
    const got = ui.workPages && p && ui.workPages.id === p.id ? ui.workPages : null;
    if (!got || got.state !== 'ready') return null;
    return (Array.isArray(got.pages) ? got.pages : []).filter(function (pg: { url: string }) {
      return pg && typeof pg.url === 'string' && PAGE_URL.test(pg.url);
    });
  }

  // The note open on a page, by number from 1: "piece|page" → n. Tap a number to open, tap it or the page to shut.
  let noteAt: { key: string; n: number } = { key: '', n: 0 };

  // The way between the pages, on the page itself: a round arrow at each side, none past the first or last.
  function arrowsHtml(i: number, n: number) {
    if (n < 2) return '';
    const arrow = function (to: number, cls: string, label: string, off: boolean) {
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
  function thumbsStripHtml(pages: FbShownPage[], i: number) {
    if (pages.length < 2) return '';
    return (
      '<div class="sp-work-thumbs" role="group" aria-label="' +
      esc('Page ' + (i + 1) + ' of ' + pages.length) +
      '">' +
      pages
        .map(function (pg, k: number) {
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

  function marksSwitchHtml(showing: boolean) {
    return (
      '<div class="sp-work-bar"><button type="button" class="sp-work-switch" role="switch" data-act="work-marks" aria-checked="' +
      (showing ? 'true' : 'false') +
      '"><span class="sp-work-track" aria-hidden="true"><span class="sp-work-knob"></span></span><span>Show Marks</span></button></div>'
    );
  }

  /* A page of the work, whole, never cut: the photo with the marks the student was given over it, the arrows on
     it, which page this is, then every page small, Show Marks, and the notes written out. Inside Your Feedback
     (`inline`) the page's number holds the focus a turn of the page leaves on it. */
  function workPageHtml(view: SvView, ui: SvUi, pages: FbShownPage[], p: SvPiece, inline: boolean) {
    const n = pages.length;
    const i = Math.max(0, Math.min(n - 1, Number(ui.workPage) || 0));
    const page = pages[i];
    const marked = !!(p && p.marks); // Show Marks is there only on a piece the student was given marks on.
    const showing = marked && !ui.marksOff;
    const key = p.id + '|' + i;
    const open = showing && noteAt.key === key ? noteAt.n : 0;
    const drawn = showing ? WorkMarks.marksHtml(page.marks, open) : { over: '', notes: [] };
    const alt = 'Your page ' + (i + 1) + (showing && drawn.over ? ' with your teacher’s marks' : '');
    const num = n > 1 ? esc(i + 1 + ' / ' + n) : '';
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
  function press(next: SvUi, view: SvView, act: string, el: Element | null | undefined) {
    const p = view && next.work ? pieceIn(view.work, next.work) : null;
    if (!p || !p.marks) return null;
    const n = Number((el && el.getAttribute && el.getAttribute('data-note')) || 0) || 0;
    const key = p.id + '|' + Math.max(0, Number(next.workPage) || 0);
    noteAt = n && !(noteAt.key === key && noteAt.n === n) ? { key: key, n: n } : { key: '', n: 0 };
    return { ui: next, focus: noteAt.n ? '.sp-work-pin[data-note="' + n + '"]' : '.sp-work-page', stay: true };
  }

  // After drawing: the row of small pages slides so the one showing is in its middle.
  function settle(root: ParentNode | null) {
    const on = root && root.querySelector ? (root.querySelector('.sp-work-th-on') as HTMLElement | null) : null;
    const strip = on && on.parentElement;
    if (!strip) return;
    strip.scrollLeft = Math.max(0, on!.offsetLeft - strip.offsetLeft - (strip.clientWidth - on!.offsetWidth) / 2);
  }

  /* Your Work inside Your Feedback: the writing sent with it and the pages, as View Work draws them. */
  function inlineHtml(view: SvView, ui: SvUi, p: SvPiece) {
    return '<div class="sp-work sp-work-inline">' + bodyHtml(view, ui, p, true) + '</div>';
  }

  // The pages, or why they are not here: loading, failed, or none that can be shown.
  function bodyHtml(view: SvView, ui: SvUi, p: SvPiece, inline: boolean) {
    const got = ui.workPages && ui.workPages.id === p.id ? ui.workPages : null;
    const pages = readyPages(ui, p) || [];
    // Writing sent with the work comes first, with the teacher's comments (s/writing-returned.js).
    const wr = window.WritingReturned ? window.WritingReturned.html(ui, p) : '';
    if (got && got.state === 'failed') {
      return (
        '<p class="sp-lead sp-msg" role="alert">The work did not load. Check the internet connection and try again.</p>' +
        '<button type="button" class="sp-btn sp-btn-tint sp-work-retry" data-act="work-retry" data-piece="' +
        esc(p.id) +
        '">Try Again</button>'
      );
    }
    if (!got || got.state !== 'ready') return '<p class="sp-lead sp-msg-calm" role="status">Loading Work…</p>';
    if (!pages.length) {
      // Pages that came but can't be shown still say so; writing alone needs no such line.
      const none = '<p class="sp-lead sp-msg-calm">These pages cannot be shown here.</p>';
      return wr + (!wr || (Array.isArray(got.pages) && got.pages.length) ? none : '');
    }
    return wr + workPageHtml(view, ui, pages, p, inline);
  }

  /* View Work: the way back (to Your Feedback, the card of work sent, or My Learning, whichever it was opened
     from), the piece's title, which page this is, and the pages. */
  function seeWorkPaneHtml(view: SvView, ui: SvUi, p: SvPiece) {
    const pages = readyPages(ui, p) || [];
    const i = Math.max(0, Math.min(pages.length - 1, Number(ui.workPage) || 0));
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
