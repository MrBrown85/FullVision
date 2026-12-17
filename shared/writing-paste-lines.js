// @ts-check
/* writing-paste-lines.js — the line builder writing-paste.js walks markup into.
 *
 * A Builder gathers text into lines and lines into blocks, the way a browser
 * lays the markup out: spaces and line breaks in the source fold to one
 * space, a block element starts a new line, <br> ends one (an empty line
 * stays as an empty paragraph, a trailing <br> adds nothing), a list item is
 * one line at its level, and a table cell is one line however much is in it
 * (its paragraphs joined by a space). Empty lines at the very start and end
 * of a paste are dropped; the editor's own are kept. The result still goes through WritingRule.normalize.
 */
export const WritingPasteLines = (function () {
  'use strict';

  /** @param {any} node */
  function kids(node) {
    return Array.prototype.slice.call(node.childNodes || []);
  }

  /** @param {any} n */
  function tagOf(n) {
    return String(n.localName || n.nodeName || '').toLowerCase();
  }

  /** @param {any} node @param {any[]} out */
  function rowsOf(node, out) {
    kids(node).forEach(function (n) {
      if (n.nodeType !== 1) return;
      if (tagOf(n) === 'tr') out.push(n);
      else if (/^(thead|tbody|tfoot)$/.test(tagOf(n))) rowsOf(n, out);
    });
    return out;
  }

  /** @param {any} tr */
  function cellsOf(tr) {
    return kids(tr).filter(function (n) {
      return n.nodeType === 1 && /^(td|th)$/.test(tagOf(n));
    });
  }

  /** @param {string} x @param {any} marks */
  function runOf(x, marks) {
    /** @type {import('../types/strict/L0-04').WritingRun} */
    var r = { x: x };
    if (marks.b) r.b = true;
    if (marks.i) r.i = true;
    if (marks.u) r.u = true;
    if (marks.a) r.a = marks.a;
    return window.WritingMarkRule ? window.WritingMarkRule.copy(marks, r) : r;
  }

  /** @this {import('../types/strict/L0-04').PasteBuilder} @param {boolean} cell everything goes on one line (a table cell) */
  function Builder(cell) {
    this.cell = !!cell;
    this.blocks = [];
    this.line = null;
    this.kinds = ['p'];
    this.item = null;
    this.lists = [];
    this.lastList = null;
    this.pre = false;
  }

  Builder.prototype.open = function () {
    var it = this.item;
    var kind = it ? 'item' : this.kinds[this.kinds.length - 1];
    this.line = { kind: kind, t: it && it.t, lvl: it && it.lvl, runs: [], space: false };
  };

  /** The line ends; kept when it has words, or is an empty line explicit asks for. @param {boolean} explicit */
  Builder.prototype.flush = function (explicit) {
    var l = this.line;
    if (!l) return;
    this.line = null;
    var last = l.runs[l.runs.length - 1];
    if (last) {
      last.x = last.x.replace(/ +$/, '');
      if (!last.x) l.runs.pop();
    }
    if (!l.runs.length && (!explicit || l.kind === 'item')) return;
    if (l.kind !== 'item') {
      this.blocks.push({ t: l.kind, c: l.runs });
      this.lastList = null;
      return;
    }
    if (!this.lastList || this.lastList.t !== l.t) {
      this.lastList = { t: l.t, items: [] };
      this.blocks.push(this.lastList);
    }
    this.lastList.items.push(l.lvl ? { c: l.runs, lvl: l.lvl } : { c: l.runs });
  };

  /** @param {string} s @param {any} marks */
  Builder.prototype.add = function (s, marks) {
    if (!this.line) this.open();
    if (!this.pre && (!this.line.runs.length || this.line.space)) s = s.replace(/^ +/, '');
    if (!s) return;
    this.line.runs.push(runOf(s, marks));
    this.line.space = / $/.test(s);
  };

  /** Source text: folded to single spaces, except inside <pre>, where its lines stay lines. @param {string} s @param {any} marks */
  Builder.prototype.text = function (s, marks) {
    var self = this;
    if (!this.pre || this.cell) return this.add(String(s).replace(/[ \t\n\r\f]+/g, ' '), marks);
    String(s)
      .split(/\r\n?|\n/)
      .forEach(function (part, n) {
        if (n > 0) self.br();
        self.add(part.replace(/\t/g, ' '), marks);
      });
  };

  Builder.prototype.br = function () {
    if (this.cell) return this.add(' ', {});
    if (!this.line) this.open();
    this.flush(true);
  };

  /** A block element: its own line, unless inside a list item or a cell (Docs wraps an item's words in <p>). @param {string} kind @param {boolean} isPre @param {() => void} fn */
  Builder.prototype.block = function (kind, isPre, fn) {
    if (this.cell || this.item) {
      if (this.line && this.line.runs.length) this.add(' ', {});
      return fn();
    }
    this.flush(false);
    this.kinds.push(kind);
    var was = this.pre;
    this.pre = isPre;
    fn();
    this.flush(false);
    this.pre = was;
    this.kinds.pop();
  };

  /** @param {string} tag @param {() => void} fn */
  Builder.prototype.list = function (tag, fn) {
    if (this.cell) return this.block('p', false, fn);
    this.flush(false);
    this.lists.push(tag);
    fn();
    this.flush(false);
    this.lists.pop();
  };

  /** An <li>: at its aria-level when it has one (Docs), else at its list's depth. @param {number|null} lvl @param {() => void} fn */
  Builder.prototype.listItem = function (lvl, fn) {
    var t = this.lists[this.lists.length - 1] || 'ul';
    this.wordItem({ t: t, lvl: lvl === null ? Math.max(0, this.lists.length - 1) : lvl }, fn);
  };

  /** One list item's line. @param {{t: string, lvl: number}} it @param {() => void} fn */
  Builder.prototype.wordItem = function (it, fn) {
    if (this.cell) return this.block('p', false, fn);
    this.flush(false);
    var was = this.item;
    this.item = it;
    fn();
    this.flush(false);
    this.item = was;
  };

  /** A table: a block of rows, each cell one line; inside a cell, a table is its words. @param {any} el @param {(cell: any, b: any) => void} cellFn */
  Builder.prototype.table = function (el, cellFn) {
    var self = this;
    if (this.cell) {
      rowsOf(el, []).forEach(function (tr) {
        cellsOf(tr).forEach(function (td) {
          self.block('p', false, function () {
            cellFn(td, self);
          });
        });
      });
      return;
    }
    this.flush(false);
    var rows = rowsOf(el, []).map(function (tr) {
      return cellsOf(tr).map(function (td) {
        var sub = new /** @type {import('../types/strict/L0-04').PasteBuilderCtor} */ (
          /** @type {unknown} */ (Builder)
        )(true);
        cellFn(td, sub);
        return { c: sub.cellRuns() };
      });
    });
    if (rows.length) this.blocks.push({ t: 'table', rows: rows });
    this.lastList = null;
  };

  Builder.prototype.cellRuns = function () {
    if (!this.line) return [];
    var runs = this.line.runs;
    this.flush(false);
    return runs;
  };

  /** The document; trim drops empty lines at its start and end (a paste's, not the editor's). @param {boolean} trim */
  Builder.prototype.done = function (trim) {
    this.flush(false);
    var b = this.blocks;
    if (!trim) return { v: 1, blocks: b };
    var blank = function (/** @type {import('../types/strict/L0-04').WritingBlock} */ x) {
      return x && x.c && !x.c.length;
    };
    while (b.length && blank(b[0])) b.shift();
    while (b.length && blank(b[b.length - 1])) b.pop();
    return { v: 1, blocks: b };
  };

  return {
    builder: function () {
      return new /** @type {import('../types/strict/L0-04').PasteBuilderCtor} */ (/** @type {unknown} */ (Builder))(
        false,
      );
    },
    kids: kids,
    tagOf: tagOf,
  };
})();

window.WritingPasteLines = WritingPasteLines; // bridge until the classic files that read it import it
