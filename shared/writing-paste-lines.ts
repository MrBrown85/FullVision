// @ts-check
/* writing-paste-lines.ts — the line builder writing-paste.ts walks markup into.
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

  function kids(node: Element) {
    return Array.prototype.slice.call(node.childNodes || []);
  }

  function tagOf(n: Element) {
    return String(n.localName || n.nodeName || '').toLowerCase();
  }

  function rowsOf(node: Element, out: Element[]) {
    kids(node).forEach(function (n) {
      if (n.nodeType !== 1) return;
      if (tagOf(n) === 'tr') out.push(n);
      else if (/^(thead|tbody|tfoot)$/.test(tagOf(n))) rowsOf(n, out);
    });
    return out;
  }

  function cellsOf(tr: Element) {
    return kids(tr).filter(function (n) {
      return n.nodeType === 1 && /^(td|th)$/.test(tagOf(n));
    });
  }

  function runOf(x: string, marks: import('../types/strict/L0-04').PasteMarks) {
    const r: import('../types/strict/L0-04').WritingRun = { x: x };
    if (marks.b) r.b = true;
    if (marks.i) r.i = true;
    if (marks.u) r.u = true;
    if (marks.a) r.a = marks.a;
    return window.WritingMarkRule ? window.WritingMarkRule.copy(marks, r) : r;
  }

  /**
   * @this {import('../types/strict/L0-04').PasteBuilder}
   * @param cell everything goes on one line (a table cell)
   */
  function Builder(this: import('../types/strict/L0-04').PasteBuilder, cell: boolean) {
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
    const it = this.item;
    const kind = it ? 'item' : this.kinds[this.kinds.length - 1];
    this.line = { kind: kind, t: it && it.t, lvl: it && it.lvl, runs: [], space: false };
  };

  /** The line ends; kept when it has words, or is an empty line explicit asks for.*/
  Builder.prototype.flush = function (explicit: boolean) {
    const l = this.line;
    if (!l) return;
    this.line = null;
    const last = l.runs[l.runs.length - 1];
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

  Builder.prototype.add = function (s: string, marks: import('../types/strict/L0-04').PasteMarks) {
    if (!this.line) this.open();
    if (!this.pre && (!this.line.runs.length || this.line.space)) s = s.replace(/^ +/, '');
    if (!s) return;
    this.line.runs.push(runOf(s, marks));
    this.line.space = / $/.test(s);
  };

  /**
   * Source text: folded to single spaces, except inside <pre>, where its lines stay lines.
   **/
  Builder.prototype.text = function (s: string, marks: import('../types/strict/L0-04').PasteMarks) {
    const self = this;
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

  /**
   * A block element: its own line, unless inside a list item or a cell (Docs wraps an item's words in <p>).
   **/
  Builder.prototype.block = function (kind: string, isPre: boolean, fn: () => void) {
    if (this.cell || this.item) {
      if (this.line && this.line.runs.length) this.add(' ', {});
      return fn();
    }
    this.flush(false);
    this.kinds.push(kind);
    const was = this.pre;
    this.pre = isPre;
    fn();
    this.flush(false);
    this.pre = was;
    this.kinds.pop();
  };

  Builder.prototype.list = function (tag: string, fn: () => void) {
    if (this.cell) return this.block('p', false, fn);
    this.flush(false);
    this.lists.push(tag);
    fn();
    this.flush(false);
    this.lists.pop();
  };

  /**
   * An <li>: at its aria-level when it has one (Docs), else at its list's depth.
   **/
  Builder.prototype.listItem = function (lvl: number | null, fn: () => void) {
    const t = this.lists[this.lists.length - 1] || 'ul';
    this.wordItem({ t: t, lvl: lvl === null ? Math.max(0, this.lists.length - 1) : lvl }, fn);
  };

  /**
   * One list item's line.
   **/
  Builder.prototype.wordItem = function (it: { t: string; lvl: number }, fn: () => void) {
    if (this.cell) return this.block('p', false, fn);
    this.flush(false);
    const was = this.item;
    this.item = it;
    fn();
    this.flush(false);
    this.item = was;
  };

  /**
   * A table: a block of rows, each cell one line; inside a cell, a table is its words.
   **/
  Builder.prototype.table = function (
    el: Element,
    cellFn: (cell: Element, b: import('../types/strict/L0-04').PasteBuilder) => void,
  ) {
    const self = this;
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
    const rows = rowsOf(el, []).map(function (tr) {
      return cellsOf(tr).map(function (td) {
        const sub = new (Builder as unknown as import('../types/strict/L0-04').PasteBuilderCtor)(true);
        cellFn(td, sub);
        return { c: sub.cellRuns() };
      });
    });
    if (rows.length) this.blocks.push({ t: 'table', rows: rows });
    this.lastList = null;
  };

  Builder.prototype.cellRuns = function () {
    if (!this.line) return [];
    const runs = this.line.runs;
    this.flush(false);
    return runs;
  };

  /** The document; trim drops empty lines at its start and end (a paste's, not the editor's).*/
  Builder.prototype.done = function (trim: boolean) {
    this.flush(false);
    const b = this.blocks;
    if (!trim) return { v: 1, blocks: b };
    const blank = function (x: import('../types/strict/L0-04').WritingBlock) {
      return x && x.c && !x.c.length;
    };
    while (b.length && blank(b[0])) b.shift();
    while (b.length && blank(b[b.length - 1])) b.pop();
    return { v: 1, blocks: b };
  };

  return {
    builder: function () {
      return new (Builder as unknown as import('../types/strict/L0-04').PasteBuilderCtor)(false);
    },
    kids: kids,
    tagOf: tagOf,
  };
})();

window.WritingPasteLines = WritingPasteLines; // bridge until the classic files that read it import it
