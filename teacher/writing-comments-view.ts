import type { WritingMounted } from '../shared/writing-marks.ts';
import type { WritingNoteState } from '../shared/writing-marks.ts';
import type { WritingNote } from '../shared/writing-marks.ts'; // @ts-check
/* writing-comments-view.js — what the grader draws for comments on a student's writing (Write Your Work, W6;
   teacher/writing-comments.js keeps the state and saves). The column of cards beside the sheet, each level with its
   words; the card being written; the Comment button by a selection; the sentence lit while Comment is on; the
   Bank's menu. Every word is escaped. */
/** One comment of the rubric's bank, as the menu lists it. */
interface BankItem {
  text: string;
  label: string;
}
export const WritingCommentsView = (function () {
  'use strict';
  var BUBBLE =
    '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg>';
  var PENCIL =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
  var TRASH =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  var BANK =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 3h12v18l-6-4-6 4zM12 7v6M9 10h6"/></svg>';
  var X =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function esc(s: string) {
    return window.WritingHtml.esc(s);
  }
  function sheetOf(on: WritingMounted): HTMLElement | null {
    return on.box.closest<HTMLElement>('.grader-work-sheet');
  }

  function savedHtml(c: WritingNote, n: number, lit: boolean, bank: BankItem[]) {
    const add = lit && !bank.some(b => b.text === c.text);
    return (
      '<div class="wc-card' +
      (lit ? ' is-lit' : '') +
      '" data-id="' +
      esc(c.id) +
      '"><div class="wc-card-top"><span class="wc-card-num">' +
      n +
      '</span><span class="wc-gap"></span>' +
      (lit
        ? (add
            ? '<button type="button" class="wc-icon" data-wc="addbank" data-id="' +
              esc(c.id) +
              '" aria-label="Add to Bank" title="Add to Bank">' +
              BANK +
              '</button>'
            : '') +
          '<button type="button" class="wc-icon" data-wc="edit" data-id="' +
          esc(c.id) +
          '" aria-label="Edit Comment ' +
          n +
          '" title="Edit">' +
          PENCIL +
          '</button>' +
          '<button type="button" class="wc-icon" data-wc="delete" data-id="' +
          esc(c.id) +
          '" aria-label="Delete Comment ' +
          n +
          '" title="Delete">' +
          TRASH +
          '</button>'
        : '') +
      '</div><p class="wc-card-text">' +
      esc(c.text) +
      '</p></div>'
    );
  }

  function editingHtml(e: WritingNote, n: number, bank: BankItem[]) {
    return (
      '<div class="wc-card is-lit is-editing" data-editing="' +
      esc(e.id) +
      '"><div class="wc-card-top"><span class="wc-card-num">' +
      n +
      '</span><button type="button" class="wc-icon wc-close" data-wc="close" aria-label="Close" title="Close (Esc)">' +
      X +
      '</button></div><textarea class="wc-field" rows="3" maxlength="1000" aria-label="Comment ' +
      n +
      '" placeholder="Add a comment">' +
      esc(e.text) +
      '</textarea>' +
      (bank.length
        ? '<div class="wc-bank-menu" role="menu" aria-label="From the Bank" hidden>' +
          bank
            .map(function (b) {
              return (
                '<button type="button" class="wc-bank-item" role="menuitem" data-wc="bank-item" data-text="' +
                esc(b.text) +
                '"><span class="wc-bank-label">' +
                esc(b.label) +
                '</span>' +
                esc(b.text) +
                '</button>'
              );
            })
            .join('') +
          '</div>'
        : '') +
      '<div class="wc-row">' +
      (bank.length
        ? '<button type="button" class="wc-bank-btn" data-wc="bank" aria-expanded="false">From the Bank</button>'
        : '') +
      '<span class="wc-gap"></span><button type="button" class="wc-save" data-wc="save">Comment</button></div></div>'
    );
  }

  /**
   * The column: one card per comment, in order, the one being written as a field.
   **/
  function drawColumn(on: WritingMounted, s: WritingNoteState, shown: WritingNote[], bank: BankItem[]) {
    const sheet = sheetOf(on);
    if (!sheet) return;
    var col = sheet.querySelector('.wc-col');
    if (!shown.length) {
      sheet.style.marginBottom = '';
      if (col) col.remove();
      return;
    }
    if (!col) {
      col = document.createElement('div');
      col.className = 'wc-col';
      col.setAttribute('aria-label', 'Comments');
      sheet.appendChild(col);
    }
    const typing = document.activeElement as HTMLTextAreaElement | null;
    const caret =
      typing && typing.matches('.wc-field') && col.contains(typing)
        ? [typing.selectionStart, typing.selectionEnd]
        : null;
    // html-safe: every comment's words and the bank's go through esc; numbers and ids are ours (esc'd too)
    col.innerHTML = shown
      .map(function (c, i) {
        return s.editing && c.id === s.editing.id
          ? editingHtml(s.editing, i + 1, bank)
          : savedHtml(c, i + 1, c.id === s.lit, bank);
      })
      .join('');
    const field = caret && col.querySelector<HTMLTextAreaElement>('.wc-field');
    if (!field) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(caret![0], caret![1]);
  }

  /** Each card level with its words' first line, pushed down only so none covers the one above it.*/
  function place(on: WritingMounted) {
    const sheet = sheetOf(on);
    var col = sheet && sheet.querySelector<HTMLElement>('.wc-col');
    if (!col || !sheet) return;
    col.style.left = sheet.offsetWidth + window.WritingComments.GAP + 'px';
    var top0 = sheet.getBoundingClientRect().top;
    var y = 0;
    Array.prototype.forEach.call(col.children, function (card: HTMLElement) {
      var id = card.getAttribute('data-id') || card.getAttribute('data-editing') || '';
      var m = window.WritingMarks.firstMark(on.box, id);
      var top = Math.max(y, m ? m.getBoundingClientRect().top - top0 - 10 : y);
      card.style.top = Math.round(top) + 'px';
      y = top + card.offsetHeight + 8;
    });
    // Cards past the sheet's end take their room, so none lies under the next writing's.
    sheet.style.marginBottom = Math.max(0, y - sheet.offsetHeight) + 'px';
  }

  function focusField(on: WritingMounted | null) {
    requestAnimationFrame(function () {
      var f = sheetOf(on!) && sheetOf(on!)!.querySelector<HTMLTextAreaElement>('.wc-field');
      if (!f) return;
      f.focus({ preventScroll: true });
      f.setSelectionRange(f.value.length, f.value.length);
      var card = f.closest('.wc-card');
      if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest' });
    });
  }

  function fieldText(on: WritingMounted) {
    var f = sheetOf(on) && sheetOf(on)!.querySelector<HTMLTextAreaElement>('.wc-field');
    return f ? f.value : '';
  }

  function toggleBank(on: WritingMounted) {
    const sheet = sheetOf(on);
    var menu = sheet && sheet.querySelector<HTMLElement>('.wc-bank-menu');
    var btn = sheet && sheet.querySelector('.wc-bank-btn');
    if (!menu || !btn) return;
    menu.hidden = !menu.hidden;
    btn.setAttribute('aria-expanded', String(!menu.hidden));
    // Above the card, unless that runs under the floating bar or off the pane's top: then below it.
    menu.classList.remove('is-below');
    var scroll = on.box.closest('.grader-work-scroll');
    var bar = scroll && scroll.parentNode && scroll.parentNode.querySelector<HTMLElement>('.grader-work-bar');
    var roof =
      bar && !bar.hidden ? bar.getBoundingClientRect().bottom : scroll ? scroll.getBoundingClientRect().top : 0;
    if (!menu.hidden && menu.getBoundingClientRect().top < roof + 8) menu.classList.add('is-below');
    if (!menu.hidden && menu.scrollIntoView) menu.scrollIntoView({ block: 'nearest' });
    var first = !menu.hidden && menu.querySelector<HTMLElement>('.wc-bank-item');
    if (first) first.focus({ preventScroll: true });
  }

  /**
   * A bank comment into the field, to edit before Comment.
   **/
  function fillFromBank(on: WritingMounted, text: string) {
    const sheet = sheetOf(on);
    var f = sheet && sheet.querySelector<HTMLTextAreaElement>('.wc-field');
    if (!f) return;
    f.value = text;
    toggleBank(on);
    f.focus({ preventScroll: true });
    f.setSelectionRange(text.length, text.length);
  }

  /**
   * The Comment button just above the end of the selection's first line; null takes it away.
   **/
  function floatAt(on: WritingMounted | null, range: Range | null) {
    const sheet = on && sheetOf(on);
    if (!sheet) return;
    var f = sheet.querySelector<HTMLElement>('.wc-float');
    if (!range) {
      if (f) f.remove();
      return;
    }
    if (!f) {
      f = document.createElement('div');
      f.className = 'wc-float';
      // html-safe: fixed words and an icon
      f.innerHTML =
        '<button type="button" class="rsg-crit-comment" data-wc="float" aria-label="Comment on These Words" title="Comment">' +
        BUBBLE +
        'Comment</button>';
      sheet.appendChild(f);
    }
    var rects = range.getClientRects();
    if (!rects.length) return;
    var pb = sheet.getBoundingClientRect();
    var right = (
      Array.prototype.reduce as (this: DOMRectList, cb: (r: number, x: DOMRect) => number, init: number) => number
    ).call(
      rects,
      function (r: number, x: DOMRect) {
        return Math.abs(x.top - rects[0].top) < 4 ? Math.max(r, x.right) : r;
      },
      0,
    );
    f.style.left = Math.max(0, Math.round(right - pb.left - f.offsetWidth)) + 'px';
    f.style.top = Math.round(rects[0].top - pb.top - f.offsetHeight - 8) + 'px';
  }

  /**
   * The sentence under the pointer lit while Comment is on: boxes over its lines; null takes them away.
   **/
  function hover(on: WritingMounted | null, at: { start: number; end: number } | null) {
    const sheet = on && sheetOf(on);
    if (!sheet) return;
    sheet.querySelectorAll('.wc-hover').forEach(function (el) {
      el.remove();
    });
    if (!at) return;
    var pb = sheet.getBoundingClientRect();
    var rects = window.WritingMarks.rangeOf(on!.box, at.start, at.end).getClientRects();
    Array.prototype.forEach.call(rects, function (r: DOMRect) {
      var el = document.createElement('div');
      el.className = 'wc-hover';
      el.setAttribute('aria-hidden', 'true');
      el.style.left = r.left - pb.left + 'px';
      el.style.top = r.top - pb.top + 'px';
      el.style.width = r.width + 'px';
      el.style.height = r.height + 'px';
      sheet!.appendChild(el);
    });
  }

  /** Comment on the floating bar (teacher/grader-tools.js draws it when the work has writing). */
  function commentButtonHtml() {
    return (
      '<span class="grader-bar-sep" aria-hidden="true"></span><button type="button" class="grader-markup-btn" data-wc="pick" aria-pressed="false" aria-label="Comment" title="Comment">' +
      BUBBLE +
      '<span class="grader-markup-name">Comment</span></button>'
    );
  }

  return {
    commentButtonHtml: commentButtonHtml,
    drawColumn: drawColumn,
    place: place,
    focusField: focusField,
    fieldText: fieldText,
    toggleBank: toggleBank,
    fillFromBank: fillFromBank,
    floatAt: floatAt,
    hover: hover,
    BUBBLE: BUBBLE,
  };
})();

window.WritingCommentsView = WritingCommentsView; // bridge until the classic files that read it import it
