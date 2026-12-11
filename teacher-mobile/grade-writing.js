// @ts-check
/* grade-writing.js — a student's writing, and the teacher's comments on it, on the phone's grading card (Write
   Your Work, W8; docs/plans/student-writing-plan.md, "The teacher: reading and commenting in the grader": "The
   phone reads the writing and its comments; adding comments on the phone is a later slice"). Behind the build
   flag studentWriting.

   teacher-mobile/grade-photos.js puts the writing's place on the card before the photos (html); this file fills
   each place when it appears on the page, so no screen has to call it again: the writing, drawn by WritingHtml,
   each commented passage tinted and numbered (teacher/writing-marks.js, the grader's own), and each comment under
   its paragraph, as a student's phone shows returned writing. The comments are the teacher's working list
   (getWritingComments, shared/data-writing-comments.js), so the phone shows what the desktop grader shows.
   Nothing here writes. */
import { BuildFlags } from '../shared/build-flags.js';
import { MKeptFile } from './grade-kept.js';
import { WritingWork } from '../shared/writing-work.js';

export const MGradeWriting = (function () {
  'use strict';

  function on() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('studentWriting');
  }

  /** @param {string} s */
  function esc(s) {
    return window.WritingHtml.esc(s);
  }

  /** The writing's place on a card, before the photos; '' with no writing. @param {string} cid @param {any} sub */
  function html(cid, sub) {
    if (window.MKeptFile && MKeptFile.has(sub)) return MKeptFile.html(cid, sub); // a kept .doc or Pages file
    if (!on() || !window.WritingWork || !WritingWork.has(sub)) return '';
    return (
      '<div class="m-wr" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(String(sub.assessment_id)) +
      '" data-sid="' +
      esc(String(sub.enrollment_id)) +
      '"><div class="m-wr-sheet" role="article" aria-label="Writing"><p class="m-wr-wait" role="status">Opening the writing…</p></div></div>'
    );
  }

  /** @param {number} n @param {string} text */
  function cardHtml(n, text) {
    return (
      '<span class="m-wr-c-num" aria-hidden="true">' + n + '</span><span class="m-wr-c-text">' + esc(text) + '</span>'
    );
  }

  /** One place filled: the writing, its passages tinted and numbered, each comment under its paragraph. @param {any} box */
  function fill(box) {
    box.setAttribute('data-drawn', '1');
    var cid = box.getAttribute('data-cid');
    var sub = getStudentSubmission(cid, box.getAttribute('data-sid'), box.getAttribute('data-aid'));
    var sheet = box.querySelector('.m-wr-sheet');
    if (!sub || !sheet) return;
    Promise.all([WritingWork.load(cid, sub), getWritingComments(cid, sub)]).then(function (got) {
      if (!box.isConnected) return;
      if (!got[0]) {
        // html-safe: fixed words
        sheet.innerHTML =
          '<p class="m-wr-wait" role="status">The writing didn’t open. Check your connection, then open it again.</p>';
        return;
      }
      sheet._writingBody = got[0].body;
      var comments = ((got[1] && got[1].comments) || [])
        .slice()
        .sort(function (/** @type {any} */ a, /** @type {any} */ b) {
          return a.start - b.start || a.end - b.end;
        });
      window.WritingMarks.draw(sheet, comments, null);
      comments.forEach(function (/** @type {any} */ c, /** @type {number} */ i) {
        var m = window.WritingMarks.firstMark(sheet, c.id);
        var card = document.createElement('div');
        card.className = 'm-wr-c';
        card.setAttribute('role', 'note');
        card.setAttribute('aria-label', 'Comment ' + (i + 1));
        // A tap on it opens it to edit (teacher-mobile/grade-writing-comments.js).
        card.setAttribute('data-id', c.id);
        // html-safe: cardHtml escapes the comment's words; the number is ours
        card.innerHTML = cardHtml(i + 1, c.text);
        var block = m && m.closest('p, h1, h2, table, ul, ol');
        while (block && block.parentElement !== sheet) block = block.parentElement;
        var after = block || sheet.lastElementChild;
        while (after && after.nextElementSibling && after.nextElementSibling.classList.contains('m-wr-c'))
          after = after.nextElementSibling;
        if (after) after.after(card);
        else sheet.appendChild(card);
      });
    });
  }

  /** Every place on the page not yet filled. @param {any} root */
  function fillAll(root) {
    if (!on() || !root || !root.querySelectorAll) return;
    root.querySelectorAll('.m-wr:not([data-drawn])').forEach(fill);
  }

  // A card drawn anywhere (the grading screen draws its cards as it goes): its writing filled as it appears.
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    new MutationObserver(function () {
      fillAll(document);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  /** A card's writing drawn again, after its comments changed. @param {any} box */
  function redraw(box) {
    if (!box || !box.isConnected) return;
    box.removeAttribute('data-drawn');
    fill(box);
  }

  return { html: html, fillAll: fillAll, redraw: redraw };
})();

window.MGradeWriting = MGradeWriting; // bridge until the classic files that read it import it
