// @ts-check
/* grade-writing.js — a student's writing, and the teacher's comments on it, on the phone's grading card (Write
   Your Work, W8; docs/plans/student-writing-plan.md, "The teacher: reading and commenting in the grader": "The
   phone reads the writing and its comments; adding comments on the phone is a later slice"). Behind the build
   flag studentWriting.

   teacher-mobile/grade-photos.js puts the writing's place on the card before the photos (html); this file fills
   each place when it appears on the page, so no screen has to call it again: the writing, drawn by WritingHtml,
   each commented passage tinted and numbered (teacher/writing-marks.js, the grader's own), and each comment under
   its paragraph, as a student's phone shows returned writing. The comments are the teacher's working list
   (data-api/pins.ts), so the phone shows what the desktop grader shows. Nothing here writes. */
import { type HandInId } from '../data-api/ids.ts';
import type { Cell } from '../data-api/marks.ts';
import { openPins } from '../data-api/pins.ts';
import { readStudentWork } from '../data-api/studentWork.ts';
import { type OpenedWriting, openWriting, type WritingLine } from '../data-api/writing.ts';
import { BuildFlags } from '../shared/build-flags.ts';
import { cellOf, studentAt } from './grade-shared.ts';
import type { WcSheet } from './grade-writing-comments.ts';

type WrDoc = NonNullable<Parameters<typeof WritingHtml.toHTML>[0]>;

/** The writings on the card this student's is on: their own, or each group member's who sent some. */
const writingsOn = ({ classId, studentId, assessmentId }: Cell) =>
  readStudentWork(classId, studentId, assessmentId)?.sent?.writings || [];
/** One student's own writing, or null. */
export const writingOf = (cell: Cell): HandInId | null =>
  writingsOn(cell).find(({ studentId }) => studentId === cell.studentId)?.id || null;

/** The writing as the screens' one drawer takes it (shared/writing-html.ts). A link shows as words, with no address. */
export function docOf({ blocks }: OpenedWriting): WrDoc {
  const line = ({ runs }: WritingLine) =>
    runs.map(run => ({
      x: run.text,
      ...(run.isBold && { b: true as const }),
      ...(run.isItalic && { i: true as const }),
      ...(run.isUnderlined && { u: true as const }),
      ...(run.isLink && { a: '#' }),
      ...(run.highlight !== 'none' && { h: run.highlight }),
      ...(run.raised !== 'none' && { [run.raised]: true }),
    }));
  return {
    v: 1,
    blocks: blocks.map(({ kind, lines, rows }) => {
      if (kind === 'table') return { t: kind, rows: rows.map(row => row.map(cell => ({ c: line(cell) }))) };
      if (kind === 'ul' || kind === 'ol')
        return { t: kind, items: lines.map(each => ({ c: line(each), lvl: each.depth })) };
      return { t: kind, c: lines.flatMap(line) };
    }),
  };
}

export const MGradeWriting = (function () {
  'use strict';

  function on() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('studentWriting');
  }

  function esc(s: string) {
    return window.WritingHtml.esc(s);
  }

  /**
   * The writing's place on a card, before the photos, one for each member who sent some; '' with no writing.
   **/
  function html(cid: string, sub: PhoneWorkAnswer | null | undefined) {
    return ((sub && sub.parts) || [sub]).map(s => oneHtml(cid, s)).join('');
  }
  // Of what the card is handed, only whose it is and on what: the rest is read through the door.
  function oneHtml(cid: string, sub: FvWorkSubmission | PhoneWorkAnswer | null | undefined) {
    if (window.MKeptFile && MKeptFile.has(sub)) return MKeptFile.html(cid, sub); // a kept .doc or Pages file
    if (!on() || !sub || !sub.enrollment_id || !sub.assessment_id) return '';
    const cell = cellOf(cid, sub.enrollment_id, sub.assessment_id);
    if (!writingOf(cell)) return '';
    // "Ana Avila’s Writing", where a group sent two or more.
    const who = writingsOn(cell).length > 1 && studentAt(cid, cell.studentId);
    const by = who ? who.name + '’s Writing' : '';
    return (
      '<div class="m-wr" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(cell.assessmentId) +
      '" data-sid="' +
      esc(cell.studentId) +
      '">' +
      (by ? '<h3 class="m-wr-by">' + esc(by) + '</h3>' : '') +
      '<div class="m-wr-sheet" role="article" aria-label="' +
      esc(by || 'Writing') +
      '"><p class="m-wr-wait" role="status">Opening the writing…</p></div></div>'
    );
  }

  function cardHtml(n: number, text: string) {
    return (
      '<span class="m-wr-c-num" aria-hidden="true">' + n + '</span><span class="m-wr-c-text">' + esc(text) + '</span>'
    );
  }

  /** One place filled: the writing, its passages tinted and numbered, each comment under its paragraph.*/
  async function fill(box: HTMLElement) {
    box.setAttribute('data-drawn', '1');
    const cell = cellOf(box.dataset.cid!, box.dataset.sid!, box.dataset.aid!);
    const id = writingOf(cell);
    const sheet = box.querySelector<WcSheet>('.m-wr-sheet');
    if (!id || !sheet) return;
    const writing = await openWriting(cell, id);
    const pins = writing && (await openPins(cell, id, Array.from(writing.words).length));
    if (!box.isConnected) return;
    if (!writing) {
      // html-safe: fixed words
      sheet.innerHTML =
        '<p class="m-wr-wait" role="status">The writing didn’t open. Check your connection, then open it again.</p>';
      return;
    }
    sheet._writingBody = docOf(writing) as WcSheet['_writingBody'];
    const comments = [...(pins ? pins.now() : [])].sort((a, b) => a.start - b.start || a.end - b.end);
    window.WritingMarks.draw(sheet, comments, null);
    comments.forEach(({ id: pin, text }, i) => putCard(sheet, pin, i + 1, text));
  }

  /** A comment under the paragraph its words are in, after any there already. */
  function putCard(sheet: WcSheet, id: string, n: number, text: string) {
    const card = document.createElement('div');
    card.className = 'm-wr-c';
    card.setAttribute('role', 'note');
    card.setAttribute('aria-label', 'Comment ' + n);
    // A tap on it opens it to edit (teacher-mobile/grade-writing-comments.js).
    card.setAttribute('data-id', id);
    // html-safe: cardHtml escapes the comment's words; the number is ours
    card.innerHTML = cardHtml(n, text);
    const m = window.WritingMarks.firstMark(sheet, id);
    let block = m && m.closest('p, h1, h2, table, ul, ol');
    while (block && block.parentElement !== sheet) block = block.parentElement;
    let after = block || sheet.lastElementChild;
    while (after && after.nextElementSibling && after.nextElementSibling.classList.contains('m-wr-c'))
      after = after.nextElementSibling;
    if (after) after.after(card);
    else sheet.appendChild(card);
  }

  /** Every place on the page not yet filled.*/
  function fillAll(root: Document) {
    if (!on() || !root || !root.querySelectorAll) return;
    root.querySelectorAll<HTMLElement>('.m-wr:not([data-drawn])').forEach(fill);
  }

  // A card drawn anywhere (the grading screen draws its cards as it goes): its writing filled as it appears.
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    new MutationObserver(function () {
      fillAll(document);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  /** A writing drawn again, after its comments changed, on every card that shows it (a group's is on each member's).*/
  function redraw(box: HTMLElement) {
    document.querySelectorAll<HTMLElement>('.m-wr[data-drawn]').forEach(function (b) {
      if (b.dataset.sid === box.dataset.sid && b.dataset.aid === box.dataset.aid) fill(b);
    });
  }

  return { html: html, fillAll: fillAll, redraw: redraw };
})();

window.MGradeWriting = MGradeWriting; // bridge until the classic files that read it import it
