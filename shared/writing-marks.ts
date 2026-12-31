// @ts-check
/* writing-marks.js — where a comment sits in a student's writing, as the grader draws it (Write Your Work, W6).

   A comment's start and end are code-point offsets into the writing's plain text (WritingModel.plainText: lines
   joined by a line break, a table row's cells by a tab), so a comment stays on its words at any width or zoom. The
   grader draws the writing with WritingHtml.toHTML; this file maps between that markup and the offsets:
   - index(box): every text node with its offset, in reading order;
   - offsetOf(box, node, offset) and rangeOf(box, start, end): a point or a DOM range and its offsets;
   - draw(box, comments, lit): each comment's words tinted (a <mark> on each piece, split where comments start
     and end, so overlapping comments both show) and its number after its last word;
   - sentenceAt(box, x, y): the sentence under a point, for Comment with nothing selected.
   The numbers are not text of the writing: the index skips them. */
import type { WritingDoc } from '../types/strict/L0-04';

export interface WritingNote {
  id: string;
  start: number;
  end: number;
  text: string;
}
/** One submission's comments as the screen holds them. */
export interface WritingNoteState {
  comments: WritingNote[];
  rev: number;
  lit: string | null;
  editing: WritingNote | null;
  loaded: boolean;
}
/** A mounted writing sheet: a group can send two or more. */
export interface WritingMounted {
  box: HTMLElement & { _writingBody?: WritingDoc; _writingOn?: WritingMounted };
  cid: string;
  sub: { id?: string | number; assessment_id?: string; enrollment_id?: string; [key: string]: unknown };
  s: WritingNoteState;
  picking?: boolean;
}

type MarkBox = WritingMounted['box'];
/** A text node of the writing, with where it starts and how many characters it holds. */
interface MarkNode {
  t: Text;
  start: number;
  n: number;
}
export const WritingMarks = (function () {
  'use strict';
  const M = window.WritingModel;
  const LINES = 'p,h1,h2,li,tr';
  const CELL = 'p,h1,h2,li,td';

  function skipped(t: Text) {
    return !!(t.parentNode && (t.parentNode as Element).closest && (t.parentNode as Element).closest('.wc-num'));
  }

  /** Every text node of the writing with its offset: { nodes: [{ t, start, n }], length }.*/
  function index(box: MarkBox) {
    const nodes: MarkNode[] = [];
    let at = 0;
    Array.prototype.forEach.call(box.querySelectorAll(LINES), function (line: HTMLElement, i) {
      if (i > 0) at += 1;
      const cells = line.tagName === 'TR' ? Array.prototype.slice.call(line.children) : [line];
      cells.forEach(function (cell: HTMLElement, j) {
        if (j > 0) at += 1;
        const walk = box.ownerDocument.createTreeWalker(cell, 4);
        for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
          // A list item's own words, not those of a list inside it.
          if (skipped(t) || (t.parentNode as Element).closest(CELL) !== cell) continue;
          const n = M.cpLength(t.data);
          nodes.push({ t: t, start: at, n: n });
          at += n;
        }
      });
    });
    return { nodes: nodes, length: at };
  }

  /**
   * The offset of a DOM point in the writing.
   **/
  function offsetOf(box: MarkBox, node: Node, offset: number) {
    const ix = index(box);
    for (let i = 0; i < ix.nodes.length; i++) {
      const e = ix.nodes[i];
      if (e.t === node) return e.start + M.toCodePoints(e.t.data, offset);
    }
    // A point between elements: the first word after it.
    const r = box.ownerDocument.createRange();
    r.setStart(node, offset);
    for (let k = 0; k < ix.nodes.length; k++) {
      if (r.comparePoint(ix.nodes[k].t, 0) >= 0) return ix.nodes[k].start;
    }
    return ix.length;
  }

  /**
   * A DOM range over the offsets [start, end).
   **/
  function rangeOf(box: MarkBox, start: number, end: number) {
    const ix = index(box);
    const r = box.ownerDocument.createRange();
    const put = function (at: number, isEnd: boolean) {
      for (let i = 0; i < ix.nodes.length; i++) {
        const e = ix.nodes[i];
        if (at < e.start + e.n || (isEnd && at === e.start + e.n)) {
          const u = M.toUtf16(e.t.data, Math.max(0, at - e.start));
          return isEnd ? r.setEnd(e.t, u) : r.setStart(e.t, u);
        }
      }
      const last = ix.nodes[ix.nodes.length - 1];
      if (last) return isEnd ? r.setEnd(last.t, last.t.data.length) : r.setStart(last.t, last.t.data.length);
    };
    put(start, false);
    put(end, true);
    return r;
  }

  /**
   * The offsets a DOM range covers, or null when it is empty or outside the writing.
   **/
  function offsetsOf(box: MarkBox, range: Range) {
    if (!range || range.collapsed || !box.contains(range.commonAncestorContainer)) return null;
    let start = offsetOf(box, range.startContainer, range.startOffset);
    let end = offsetOf(box, range.endContainer, range.endOffset);
    const plain = Array.from(M.plainText(read(box)));
    // Spaces and line breaks at either end are not part of what is commented on.
    while (start < end && /\s/.test(plain[start] || '')) start++;
    while (end > start && /\s/.test(plain[end - 1] || '')) end--;
    return end > start ? { start: start, end: end } : null;
  }

  /** The writing the box was drawn from.*/
  function read(box: MarkBox) {
    return (box._writingBody || { v: 1, blocks: [] }) as Parameters<typeof M.plainText>[0];
  }

  /**
   * Each comment's words tinted and numbered; the one `lit` stronger.
   **/
  function draw(box: MarkBox, comments: WritingNote[], lit: string | null) {
    // html-safe: WritingHtml.toHTML escapes every text and address, and draws only the rule's elements.
    box.innerHTML = window.WritingHtml.toHTML(read(box)) || '<p></p>';
    if (!comments.length) return;
    cut(box, comments);
    numbers(box, comments, wrap(box, comments, lit), lit);
  }

  /**
   * The text nodes split wherever a comment starts or ends.
   **/
  function cut(box: MarkBox, comments: WritingNote[]) {
    const cuts: Record<number, boolean> = {};
    comments.forEach(function (c) {
      cuts[c.start] = true;
      cuts[c.end] = true;
    });
    index(box).nodes.forEach(function (e: MarkNode) {
      const here = Object.keys(cuts)
        .map(Number)
        .filter(function (x) {
          return x > e.start && x < e.start + e.n;
        })
        .sort(function (a, b) {
          return b - a;
        });
      here.forEach(function (x) {
        // splitText by hand: the same in every browser, and in the tests' DOM, which has none.
        const u = M.toUtf16(e.t.data, x - e.start);
        const rest = e.t.ownerDocument.createTextNode(e.t.data.slice(u));
        e.t.data = e.t.data.slice(0, u);
        e.t.parentNode!.insertBefore(rest, e.t.nextSibling);
      });
    });
  }

  /** With writingMarks on, where a piece starts or ends a comment, for its outline's sides (shared/writing-marks.css).
   */
  function ends(on: WritingNote[], e: MarkNode) {
    const MR = window.WritingMarkRule;
    if (!MR || !MR.on()) return '';
    const start = on.some(function (c) {
      return c.start === e.start;
    });
    const end = on.some(function (c) {
      return c.end === e.start + e.n;
    });
    return (start ? ' is-start' : '') + (end ? ' is-end' : '');
  }

  /**
   * Each piece of a comment's words in a <mark>: the last piece of each, by comment id.
   **/
  function wrap(box: MarkBox, comments: WritingNote[], lit: string | null) {
    const lastOf: Record<string, HTMLElement> = {};
    index(box).nodes.forEach(function (e: MarkNode) {
      const on = comments.filter(function (c) {
        return c.start <= e.start && e.start + e.n <= c.end && e.n > 0;
      });
      if (!on.length) return;
      const m = box.ownerDocument.createElement('mark');
      const ids = on.map(function (c) {
        return c.id;
      });
      m.className = 'wc-mark' + (lit && ids.indexOf(lit) >= 0 ? ' is-lit' : '') + ends(on, e);
      m.setAttribute('data-wc-ids', ids.join(' '));
      e.t.parentNode!.insertBefore(m, e.t);
      m.appendChild(e.t);
      on.forEach(function (c) {
        lastOf[c.id] = m;
      });
    });
    return lastOf;
  }

  /**
   * Each comment's number after its last word.
   **/
  function numbers(box: MarkBox, comments: WritingNote[], lastOf: Record<string, HTMLElement>, lit: string | null) {
    comments.forEach(function (c, i) {
      const m = lastOf[c.id];
      if (!m) return;
      const num = box.ownerDocument.createElement('span');
      num.className = 'wc-num' + (c.id === lit ? ' is-lit' : '');
      num.setAttribute('data-wc-id', c.id);
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(i + 1);
      m.after(num);
    });
  }

  /**
   * The first <mark> of a comment, for lining its card up with it.
   **/
  function firstMark(box: MarkBox, id: string) {
    const all = box.querySelectorAll('.wc-mark');
    for (let i = 0; i < all.length; i++) {
      if ((' ' + all[i].getAttribute('data-wc-ids') + ' ').indexOf(' ' + id + ' ') >= 0) return all[i];
    }
    return null;
  }

  /** The sentence under the point (x, y): { start, end } in offsets, or null off the words. A sentence ends at a
      full stop, question or exclamation mark, or the end of its line or cell.*/
  function sentenceAt(box: MarkBox, x: number, y: number) {
    const d = box.ownerDocument;
    let r: Range | null = null;
    if (d.caretRangeFromPoint) r = d.caretRangeFromPoint(x, y);
    else if (d.caretPositionFromPoint) {
      const p = d.caretPositionFromPoint(x, y);
      if (p) {
        r = d.createRange();
        r.setStart(p.offsetNode, p.offset);
      }
    }
    if (!r || !box.contains(r.startContainer) || r.startContainer.nodeType !== 3) return null;
    const at = offsetOf(box, r.startContainer, r.startOffset);
    const plain = Array.from(M.plainText(read(box)));
    const stop = function (ch: string) {
      return ch === '\n' || ch === '\t';
    };
    let start = at;
    while (
      start > 0 &&
      !stop(plain[start - 1]) &&
      !(/[.!?]/.test(plain[start - 1] || '') && /\s/.test(plain[start] || ''))
    )
      start--;
    let end = at;
    while (
      end < plain.length &&
      !stop(plain[end]) &&
      !(/[.!?]/.test(plain[end - 1] || '') && /\s/.test(plain[end] || ''))
    )
      end++;
    while (start < end && /\s/.test(plain[start])) start++;
    while (end > start && /\s/.test(plain[end - 1])) end--;
    return end > start ? { start: start, end: end } : null;
  }

  return {
    index: index,
    offsetOf: offsetOf,
    offsetsOf: offsetsOf,
    rangeOf: rangeOf,
    draw: draw,
    firstMark: firstMark,
    sentenceAt: sentenceAt,
  };
})();

window.WritingMarks = WritingMarks; // bridge until the classic files that read it import it
