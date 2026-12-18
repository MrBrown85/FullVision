// @ts-check
/* grade-writing-comments.js — the teacher pins comments to a student's writing on the phone (Write Your Work,
   W10; the desktop grader's comments, teacher/writing-comments.js, as the artboard "Pinned Comments on Student
   Writing" and DECISIONS "How pinned comments work" set them, in the phone's own way).

   On the grading card's writing (teacher-mobile/grade-writing.js):
   - tap a sentence, or select words with a long press, and a Comment button shows beside them;
   - Comment opens a sheet in the phone's form style (as Return for Revision's): Cancel and the comment's number
     at the top, the words it is on, the field, From the Bank (the rubric's Comment Bank, most used first, filling
     the field to edit), and Comment as the one primary button;
   - tap a tinted passage, or its comment under the paragraph, and the same sheet opens on it, with Save and
     Delete.
   Comments save as the desktop's do (saveWritingComments, shared/data-writing-comments.js: the whole list, the
   rev last read, a key per save), and the card's writing is drawn again. Every word is escaped. */
import { BuildFlags } from '../shared/build-flags.ts';
import { RubricComments } from '../shared/rubric-comments.ts';

/** A comment on a stretch of the writing: the characters [start, end) and what it says. */
export interface WcComment {
  id: string;
  start: number;
  end: number;
  text: string;
}

/** A stretch of the writing. */
interface WcRange {
  start: number;
  end: number;
}

/** The writing box's sheet, which keeps the writing it drew. */
export type WcSheet = HTMLElement & { _writingBody?: Parameters<typeof WritingModel.plainText>[0] };

/** The Comment sheet while it is open. */
interface WcOpen {
  box: HTMLElement;
  cid: string;
  sub: NonNullable<ReturnType<typeof getStudentSubmission>>;
  at: WcRange;
  id: string;
  comments: WcComment[];
  rev: number;
}

export const MGradeWritingComments = (function () {
  'use strict';
  var NEW = 'new';
  var open: WcOpen | null = null;
  var pending: { box: HTMLElement; at: WcRange } | null = null; // while the Comment button shows

  function on() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('studentWriting');
  }
  function esc(s: string) {
    return window.WritingHtml.esc(s);
  }

  /** The card's submission for a writing box.*/
  function subOf(box: HTMLElement) {
    var cid = box.getAttribute('data-cid')!;
    return { cid: cid, sub: getStudentSubmission(cid, box.getAttribute('data-sid')!, box.getAttribute('data-aid')!) };
  }

  /**
   * The words [start, end) of the box's writing, as plain text.
   **/
  function quoteOf(sheet: WcSheet, at: WcRange) {
    var plain = Array.from(window.WritingModel.plainText(sheet._writingBody || { v: 1, blocks: [] }));
    var q = plain.slice(at.start, at.end).join('').replace(/\s+/g, ' ').trim();
    return q.length > 140 ? q.slice(0, 139) + '…' : q;
  }

  /* ── The Comment button beside a sentence or the words selected ─────────── */

  function offer(box: HTMLElement, at: WcRange | null, range: Range | null) {
    clearOffer();
    if (!at || !range) return;
    pending = { box: box, at: at };
    var sheet = box.querySelector<HTMLElement>('.m-wr-sheet')!;
    var rects = range.getClientRects();
    if (!rects.length) return;
    var marks = sheet.ownerDocument.createElement('div');
    marks.className = 'm-wr-hover-layer';
    marks.setAttribute('aria-hidden', 'true');
    var top0 = box.getBoundingClientRect();
    Array.prototype.forEach.call(rects, function (r: DOMRect) {
      var h = sheet.ownerDocument.createElement('span');
      h.className = 'm-wr-hover';
      h.style.left = r.left - top0.left + 'px';
      h.style.top = r.top - top0.top + 'px';
      h.style.width = r.width + 'px';
      h.style.height = r.height + 'px';
      marks.appendChild(h);
    });
    box.appendChild(marks);
    var btn = sheet.ownerDocument.createElement('button');
    btn.type = 'button';
    btn.className = 'm-wr-comment-btn';
    btn.setAttribute('data-mwc', 'new');
    btn.textContent = 'Comment';
    var last = rects[rects.length - 1];
    btn.style.top = Math.round(last.bottom - top0.top + 6) + 'px';
    box.appendChild(btn);
    var left = Math.min(Math.max(0, last.right - top0.left - btn.offsetWidth), box.clientWidth - btn.offsetWidth);
    btn.style.left = Math.round(Math.max(0, left)) + 'px';
  }

  function clearOffer() {
    pending = null;
    document.querySelectorAll('.m-wr-hover-layer, .m-wr-comment-btn').forEach(function (el) {
      el.remove();
    });
  }

  /* ── The sheet ─────────────────────────────────────────────────── */

  /**
   * The rubric's bank comments for this student, most used first: [{ text, label }].
   **/
  function bank(cid: string, sub: NonNullable<ReturnType<typeof getStudentSubmission>>) {
    if (!window.RubricComments) return [];
    var a = _assessmentById(cid, sub.assessment_id);
    var rubric = a && a.rubricId ? getRubricById(cid, a.rubricId) : null;
    if (!rubric) return [];
    var st = (getStudents(cid) || []).find(function (x: FvStudent) {
      return x.id === sub.enrollment_id;
    });
    var first = st ? displayNameFirst(st) : '';
    var out: { text: string; label: string; n: number }[] = [];
    (rubric.criteria || []).forEach(function (c: FvCriterion) {
      var used = RubricComments.uses(cid, rubric!.id, c) || {};
      RubricComments.all(c).forEach(function (x) {
        out.push({
          text: RubricComments.fill(x.text, first),
          label: scoreLevelText(x.level, 0) + ' · ' + c.name,
          n: used[x.level + '|' + x.text] || 0,
        });
      });
    });
    var overall = RubricComments.overallUses(cid, rubric.id) || {};
    (rubric.overallComments || []).forEach(function (t: string) {
      out.push({ text: RubricComments.fill(t, first), label: 'Overall', n: overall[t] || 0 });
    });
    return out.sort(function (a, b) {
      return b.n - a.n;
    });
  }

  function sheetHtml(
    n: number,
    quote: string,
    text: string,
    banked: { text: string; label: string; n: number }[],
    existing: boolean,
  ) {
    return (
      '<div class="m-revision-sheet m-wc-sheet" role="dialog" aria-labelledby="m-wc-title">' +
      '<div class="m-revision-head"><button type="button" class="m-revision-cancel" data-action="m-sheet-cancel">Cancel</button>' +
      '<h2 class="m-revision-title" id="m-wc-title">Comment ' +
      n +
      '</h2><span aria-hidden="true"></span></div>' +
      (quote ? '<p class="m-wc-quote"><q>' + esc(quote) + '</q></p>' : '') +
      // The title names it already: the field is named for a screen reader, with no label over it.
      '<textarea id="m-wc-text" class="m-sheet-textarea m-wc-text" rows="4" maxlength="1000" aria-label="Comment ' +
      n +
      '">' +
      esc(text) +
      '</textarea>' +
      (banked.length
        ? '<button type="button" class="m-form-row m-wc-bank-btn" data-mwc="bank" aria-expanded="false"><span>From the Bank</span></button>' +
          '<div class="m-wc-bank" role="list" hidden>' +
          banked
            .map(function (b) {
              return (
                '<button type="button" class="m-wc-bank-item" role="listitem" data-mwc="bank-item" data-text="' +
                esc(b.text) +
                '"><span class="m-wc-bank-label">' +
                esc(b.label) +
                '</span>' +
                esc(b.text) +
                '</button>'
              );
            })
            .join('') +
          '</div>'
        : '') +
      '<button type="button" class="m-btn-primary m-wc-save" data-mwc="save">' +
      (existing ? 'Save' : 'Comment') +
      '</button>' +
      (existing ? '<button type="button" class="m-wc-delete" data-mwc="delete">Delete Comment</button>' : '') +
      '</div>'
    );
  }

  /**
   * The sheet on a new comment (`at`) or on comment `id`.
   **/
  function openSheet(box: HTMLElement, at: WcRange | null, id: string) {
    var got = subOf(box);
    if (!got.sub) return;
    clearOffer();
    getWritingComments(got.cid, got.sub).then(function (row) {
      var comments = (row && row.comments) || [];
      var c = id
        ? comments.find(function (x: WcComment) {
            return x.id === id;
          })
        : null;
      if (id && !c) return;
      var where = (c ? { start: c.start, end: c.end } : at)!;
      var sorted = comments.concat(c ? [] : [{ id: NEW, start: where.start, end: where.end, text: '' }]).sort(function (
        a: WcComment,
        b: WcComment,
      ) {
        return a.start - b.start || a.end - b.end;
      });
      var n =
        sorted.findIndex(function (x: WcComment) {
          return x.id === (c ? c.id : NEW);
        }) + 1;
      open = {
        box: box,
        cid: got.cid,
        sub: got.sub,
        at: where,
        id: c ? c.id : '',
        comments: comments,
        rev: row ? row.rev : 0,
      };
      var quote = quoteOf(box.querySelector<WcSheet>('.m-wr-sheet')!, where);
      MComponents.presentSheet(sheetHtml(n, quote, c ? c.text : '', bank(got.cid, got.sub), !!c), {
        onClose: function () {
          open = null;
        },
      });
      var field = document.getElementById('m-wc-text');
      if (field) field.focus({ preventScroll: true });
    });
  }

  /** The list saved with this comment added, changed or (text null) taken away.*/
  function save(text: string | null) {
    if (!open) return;
    var o = open;
    var list = o.comments.filter(function (x: WcComment) {
      return x.id !== o.id;
    });
    if (text) {
      var id = o.id || 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ id: id, start: o.at.start, end: o.at.end, text: text.slice(0, 1000) });
    }
    list.sort(function (a: WcComment, b: WcComment) {
      return a.start - b.start || a.end - b.end;
    });
    var key = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'k' + Date.now().toString(36);
    var body = o.box.querySelector<WcSheet>('.m-wr-sheet')!._writingBody;
    MComponents.dismissSheet();
    saveWritingComments(o.cid, o.sub, list, o.rev, key, window.WritingModel.charCount(body!)).then(function () {
      // The card's writing drawn again with the list as it now stands (another device's, if it saved first).
      window.MGradeWriting.redraw(o.box);
    });
  }

  /* ── Presses ───────────────────────────────────────────────────── */

  function onClick(e: MouseEvent) {
    if (!on()) return;
    var t = e.target as HTMLElement;
    var act = t.closest && t.closest('[data-mwc]');
    var w = act ? act.getAttribute('data-mwc') : '';
    if (w === 'new' && pending) return openSheet(pending.box, pending.at, '');
    if (w === 'save') {
      var f = document.getElementById('m-wc-text') as HTMLTextAreaElement | null;
      var text = f ? String(f.value || '').trim() : '';
      return text ? save(text) : open && open.id ? save(null) : MComponents.dismissSheet();
    }
    if (w === 'delete') return save(null);
    if (w === 'bank') {
      var list = document.querySelector<HTMLElement>('.m-wc-bank');
      if (list) {
        list.hidden = !list.hidden;
        act!.setAttribute('aria-expanded', String(!list.hidden));
      }
      return;
    }
    if (w === 'bank-item') {
      var field = document.getElementById('m-wc-text') as HTMLTextAreaElement | null;
      if (field) field.value = act!.getAttribute('data-text') || '';
      var bl = document.querySelector<HTMLElement>('.m-wc-bank');
      if (bl) bl.hidden = true;
      if (field) field.focus({ preventScroll: true });
      return;
    }
    var box = t.closest && t.closest<HTMLElement>('.m-wr');
    if (!box || !box.getAttribute('data-drawn')) return clearOffer();
    // A comment under its paragraph, or a tinted passage: its sheet.
    var note = t.closest('.m-wr-c[data-id]');
    var mark = !note && t.closest('.wc-mark, .wc-num');
    var id = note
      ? note.getAttribute('data-id')
      : mark
        ? (mark.getAttribute('data-wc-ids') || mark.getAttribute('data-wc-id') || '').split(' ')[0]
        : '';
    if (id) return openSheet(box, null, id);
    // A tap on the writing: its sentence, with Comment beside it.
    var sheet = box.querySelector<HTMLElement>('.m-wr-sheet');
    var sel = document.getSelection();
    if (sel && !sel.isCollapsed) return;
    var at = sheet && window.WritingMarks.sentenceAt(sheet, e.clientX, e.clientY);
    offer(box, at, at ? window.WritingMarks.rangeOf(sheet!, at.start, at.end) : null);
  }

  // Words selected with a long press: Comment beside them.
  function onSelection() {
    if (!on()) return;
    var sel = document.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    var r = sel.getRangeAt(0);
    var sheet =
      r.commonAncestorContainer &&
      ((r.commonAncestorContainer.nodeType === 1
        ? r.commonAncestorContainer
        : r.commonAncestorContainer.parentNode) as Element | null);
    var inSheet = sheet && sheet.closest && sheet.closest<HTMLElement>('.m-wr-sheet');
    if (!inSheet) return;
    var at = window.WritingMarks.offsetsOf(inSheet, r);
    if (at) offer(inSheet.closest('.m-wr') as HTMLElement, at, r);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', onClick);
    document.addEventListener('selectionchange', function () {
      clearTimeout((onSelection as { _t?: number })._t);
      (onSelection as { _t?: number })._t = setTimeout(onSelection, 250);
    });
  }

  return { openSheet: openSheet };
})();
