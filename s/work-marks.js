// @ts-check
/* The marks the student was given on a page of their work, as Your Work draws them (s/page-work.js): lines and
   highlights over the photo, ticks and crosses, each note's number as a button that opens it beside the number,
   and the notes written out under the page. Moved from s/page-work.js on 2026-12-06, unchanged. */
import { esc } from '../shared/html.js';

export const WorkMarks = (function () {
  'use strict';

  const /** @type {Record<string, string>} */ INKS = { red: 'red', green: 'green', blue: 'blue' };
  const /** @type {Record<string, number>} */ MARK_TYPES = { pen: 1, highlight: 1, note: 1, tick: 1, cross: 1 };

  // A place on the page, 0 to 1 from its top left, as a percent; null when it is not one.
  /** @param {any} v */
  function placeOf(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1 ? Math.round(v * 10000) / 100 : null;
  }
  /** @param {any} m @param {any} fallback */
  function inkOf(m, fallback) {
    return 'sp-ink-' + (INKS[m.color] || fallback);
  }
  /** @param {any} x @param {any} y */
  function placed(x, y) {
    return ' style="left:' + x + '%;top:' + y + '%"';
  }

  // One mark that is a line or a highlight, as a polyline over the page; '' when it is not one.
  /** @param {any} m */
  function lineOf(m) {
    let pts = (Array.isArray(m.points) ? m.points : [])
      .map(function (/** @type {unknown} */ pt) {
        let x = Array.isArray(pt) ? placeOf(pt[0]) : null;
        let y = Array.isArray(pt) ? placeOf(pt[1]) : null;
        return x == null || y == null ? null : x + ',' + y;
      })
      .filter(Boolean);
    if (pts.length < 2) return '';
    return (
      '<polyline class="sp-work-' +
      m.type +
      ' ' +
      inkOf(m, m.type === 'highlight' ? 'blue' : 'red') +
      '" points="' +
      pts.join(' ') +
      '" vector-effect="non-scaling-stroke"/>'
    );
  }

  /* A note's number on the page, a button: tapped, the note opens beside it, above it on the lower half of the
     page, kept inside the page's edges (Colin, Dec 5 2026: "if they click a number, it displays the comment, if
     they click off it disappears"). */
  /** @param {any} n @param {any} x @param {any} y @param {any} words @param {any} open */
  function pinHtml(n, x, y, words, open) {
    return (
      '<button type="button" class="sp-work-pin' +
      (open ? ' sp-work-pin-open' : '') +
      '" data-act="work-note" data-note="' +
      n +
      '" aria-expanded="' +
      (open ? 'true' : 'false') +
      '" aria-label="' +
      esc('Note ' + n) +
      '"' +
      placed(x, y) +
      '>' +
      n +
      '</button>' +
      (open
        ? '<span class="sp-work-pop ' +
          (y > 45 ? 'sp-work-pop-above' : 'sp-work-pop-below') +
          '" role="status" style="left:clamp(min(132px,50%),' +
          x +
          '%,calc(100% - min(132px,50%)));top:' +
          y +
          '%">' +
          esc(words) +
          '</span>'
        : '')
    );
  }

  /* One page's marks, drawn over the photo: lines and highlights in one drawing the size of the page; ticks,
     crosses and numbered notes placed on it. The notes' words are listed under the page, by number. Anything
     that is not a mark of the contract's five kinds, or has no place on the page, is left out. */
  /** @param {any} marks @param {any} open */
  function marksHtml(marks, open) {
    var all = marks && typeof marks === 'object' && Array.isArray(marks.marks) ? marks.marks.slice(0, 500) : [];
    var lines = '';
    var over = '';
    var /** @type {string[]} */ notes = [];
    all.forEach(function (/** @type {import('../types/strict/L1-09').WorkMark | null} */ m) {
      if (!m || typeof m !== 'object' || !MARK_TYPES[m.type]) return;
      if (m.type === 'pen' || m.type === 'highlight') return void (lines += lineOf(m));
      var x = placeOf(m.x);
      var y = placeOf(m.y);
      if (x == null || y == null) return;
      if (m.type === 'note') {
        var words = typeof m.text === 'string' ? m.text.trim().slice(0, 500) : '';
        if (!words) return;
        notes.push(words);
        return void (over += pinHtml(notes.length, x, y, words, open === notes.length));
      }
      let ink = inkOf(m, m.type === 'tick' ? 'green' : 'red');
      over += '<span class="sp-work-mark ' + ink + '" aria-hidden="true"' + placed(x, y) + '>';
      over += (m.type === 'tick' ? '✓' : '✗') + '</span>';
    });
    let ink = lines
      ? '<svg class="sp-work-ink" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
        lines +
        '</svg>'
      : '';
    return { over: ink + over, notes: notes };
  }

  // The notes written out under the page, each with its number; tapping one opens it on the page.
  /** @param {any} notes @param {any} open */
  function notesListHtml(notes, open) {
    if (!notes.length) return '';
    return (
      '<ol class="sp-work-notes" aria-label="Notes on This Page">' +
      notes
        .map(function (/** @type {string} */ t, /** @type {number} */ k) {
          return (
            '<li><button type="button" class="sp-work-note' +
            (open === k + 1 ? ' sp-work-note-open' : '') +
            '" data-act="work-note" data-note="' +
            (k + 1) +
            '"><span class="sp-work-pin sp-work-pin-in" aria-hidden="true">' +
            (k + 1) +
            '</span><span>' +
            esc(t) +
            '</span></button></li>'
          );
        })
        .join('') +
      '</ol>'
    );
  }

  return { marksHtml: marksHtml, notesListHtml: notesListHtml };
})();

window.WorkMarks = WorkMarks; // bridge until the classic files that read it import it
