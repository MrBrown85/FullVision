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
export const WritingMarks = (function () {
  'use strict';
  var M = window.WritingModel;
  var LINES = 'p,h1,h2,li,tr';
  var CELL = 'p,h1,h2,li,td';

  /** @param {any} t */
  function skipped(t) {
    return !!(t.parentNode && t.parentNode.closest && t.parentNode.closest('.wc-num'));
  }

  /** Every text node of the writing with its offset: { nodes: [{ t, start, n }], length }. @param {any} box */
  function index(box) {
    /** @type {{ t: Text, start: number, n: number }[]} */
    var nodes = [];
    var at = 0;
    Array.prototype.forEach.call(box.querySelectorAll(LINES), function (/** @type {any} */ line, i) {
      if (i > 0) at += 1;
      var cells = line.tagName === 'TR' ? Array.prototype.slice.call(line.children) : [line];
      cells.forEach(function (/** @type {any} */ cell, j) {
        if (j > 0) at += 1;
        var walk = box.ownerDocument.createTreeWalker(cell, 4);
        for (var t = walk.nextNode(); t; t = walk.nextNode()) {
          // A list item's own words, not those of a list inside it.
          if (skipped(t) || t.parentNode.closest(CELL) !== cell) continue;
          var n = M.cpLength(t.data);
          nodes.push({ t: t, start: at, n: n });
          at += n;
        }
      });
    });
    return { nodes: nodes, length: at };
  }

  /** The offset of a DOM point in the writing. @param {any} box @param {any} node @param {number} offset */
  function offsetOf(box, node, offset) {
    var ix = index(box);
    for (var i = 0; i < ix.nodes.length; i++) {
      var e = ix.nodes[i];
      if (e.t === node) return e.start + M.toCodePoints(e.t.data, offset);
    }
    // A point between elements: the first word after it.
    var r = box.ownerDocument.createRange();
    r.setStart(node, offset);
    for (var k = 0; k < ix.nodes.length; k++) {
      if (r.comparePoint(ix.nodes[k].t, 0) >= 0) return ix.nodes[k].start;
    }
    return ix.length;
  }

  /** A DOM range over the offsets [start, end). @param {any} box @param {number} start @param {number} end */
  function rangeOf(box, start, end) {
    var ix = index(box);
    var r = box.ownerDocument.createRange();
    var put = function (/** @type {number} */ at, /** @type {boolean} */ isEnd) {
      for (var i = 0; i < ix.nodes.length; i++) {
        var e = ix.nodes[i];
        if (at < e.start + e.n || (isEnd && at === e.start + e.n)) {
          var u = M.toUtf16(e.t.data, Math.max(0, at - e.start));
          return isEnd ? r.setEnd(e.t, u) : r.setStart(e.t, u);
        }
      }
      var last = ix.nodes[ix.nodes.length - 1];
      if (last) return isEnd ? r.setEnd(last.t, last.t.data.length) : r.setStart(last.t, last.t.data.length);
    };
    put(start, false);
    put(end, true);
    return r;
  }

  /** The offsets a DOM range covers, or null when it is empty or outside the writing. @param {any} box @param {any} range */
  function offsetsOf(box, range) {
    if (!range || range.collapsed || !box.contains(range.commonAncestorContainer)) return null;
    var start = offsetOf(box, range.startContainer, range.startOffset);
    var end = offsetOf(box, range.endContainer, range.endOffset);
    var plain = Array.from(M.plainText(read(box)));
    // Spaces and line breaks at either end are not part of what is commented on.
    while (start < end && /\s/.test(plain[start] || '')) start++;
    while (end > start && /\s/.test(plain[end - 1] || '')) end--;
    return end > start ? { start: start, end: end } : null;
  }

  /** The writing the box was drawn from. @param {any} box */
  function read(box) {
    return box._writingBody || { v: 1, blocks: [] };
  }

  /** Each comment's words tinted and numbered; the one `lit` stronger. @param {any} box @param {any[]} comments @param {string|null} lit */
  function draw(box, comments, lit) {
    // html-safe: WritingHtml.toHTML escapes every text and address, and draws only the rule's elements.
    box.innerHTML = window.WritingHtml.toHTML(read(box)) || '<p></p>';
    if (!comments.length) return;
    cut(box, comments);
    numbers(box, comments, wrap(box, comments, lit), lit);
  }

  /** The text nodes split wherever a comment starts or ends. @param {any} box @param {any[]} comments */
  function cut(box, comments) {
    /** @type {Record<number, boolean>} */
    var cuts = {};
    comments.forEach(function (c) {
      cuts[c.start] = true;
      cuts[c.end] = true;
    });
    index(box).nodes.forEach(function (/** @type {any} */ e) {
      var here = Object.keys(cuts)
        .map(Number)
        .filter(function (x) {
          return x > e.start && x < e.start + e.n;
        })
        .sort(function (a, b) {
          return b - a;
        });
      here.forEach(function (x) {
        // splitText by hand: the same in every browser, and in the tests' DOM, which has none.
        var u = M.toUtf16(e.t.data, x - e.start);
        var rest = e.t.ownerDocument.createTextNode(e.t.data.slice(u));
        e.t.data = e.t.data.slice(0, u);
        e.t.parentNode.insertBefore(rest, e.t.nextSibling);
      });
    });
  }

  /** With writingMarks on, where a piece starts or ends a comment, for its outline's sides (shared/writing-marks.css).
      @param {any[]} on @param {any} e */
  function ends(on, e) {
    var MR = window.WritingMarkRule;
    if (!MR || !MR.on()) return '';
    var start = on.some(function (c) {
      return c.start === e.start;
    });
    var end = on.some(function (c) {
      return c.end === e.start + e.n;
    });
    return (start ? ' is-start' : '') + (end ? ' is-end' : '');
  }

  /** Each piece of a comment's words in a <mark>: the last piece of each, by comment id. @param {any} box @param {any[]} comments @param {string|null} lit */
  function wrap(box, comments, lit) {
    /** @type {Record<string, HTMLElement>} */
    var lastOf = {};
    index(box).nodes.forEach(function (/** @type {any} */ e) {
      var on = comments.filter(function (c) {
        return c.start <= e.start && e.start + e.n <= c.end && e.n > 0;
      });
      if (!on.length) return;
      var m = box.ownerDocument.createElement('mark');
      var ids = on.map(function (c) {
        return c.id;
      });
      m.className = 'wc-mark' + (lit && ids.indexOf(lit) >= 0 ? ' is-lit' : '') + ends(on, e);
      m.setAttribute('data-wc-ids', ids.join(' '));
      e.t.parentNode.insertBefore(m, e.t);
      m.appendChild(e.t);
      on.forEach(function (c) {
        lastOf[c.id] = m;
      });
    });
    return lastOf;
  }

  /** Each comment's number after its last word. @param {any} box @param {any[]} comments @param {Record<string, any>} lastOf @param {string|null} lit */
  function numbers(box, comments, lastOf, lit) {
    comments.forEach(function (c, i) {
      var m = lastOf[c.id];
      if (!m) return;
      var num = box.ownerDocument.createElement('span');
      num.className = 'wc-num' + (c.id === lit ? ' is-lit' : '');
      num.setAttribute('data-wc-id', c.id);
      num.setAttribute('aria-hidden', 'true');
      num.textContent = String(i + 1);
      m.after(num);
    });
  }

  /** The first <mark> of a comment, for lining its card up with it. @param {any} box @param {string} id */
  function firstMark(box, id) {
    var all = box.querySelectorAll('.wc-mark');
    for (var i = 0; i < all.length; i++) {
      if ((' ' + all[i].getAttribute('data-wc-ids') + ' ').indexOf(' ' + id + ' ') >= 0) return all[i];
    }
    return null;
  }

  /** The sentence under the point (x, y): { start, end } in offsets, or null off the words. A sentence ends at a
      full stop, question or exclamation mark, or the end of its line or cell. @param {any} box @param {number} x @param {number} y */
  function sentenceAt(box, x, y) {
    var d = box.ownerDocument;
    /** @type {any} */ var r = null;
    if (d.caretRangeFromPoint) r = d.caretRangeFromPoint(x, y);
    else if (/** @type {any} */ (d).caretPositionFromPoint) {
      var p = /** @type {any} */ (d).caretPositionFromPoint(x, y);
      if (p) {
        r = d.createRange();
        r.setStart(p.offsetNode, p.offset);
      }
    }
    if (!r || !box.contains(r.startContainer) || r.startContainer.nodeType !== 3) return null;
    var at = offsetOf(box, r.startContainer, r.startOffset);
    var plain = Array.from(M.plainText(read(box)));
    var stop = function (/** @type {string} */ ch) {
      return ch === '\n' || ch === '\t';
    };
    var start = at;
    while (
      start > 0 &&
      !stop(plain[start - 1]) &&
      !(/[.!?]/.test(plain[start - 1] || '') && /\s/.test(plain[start] || ''))
    )
      start--;
    var end = at;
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
