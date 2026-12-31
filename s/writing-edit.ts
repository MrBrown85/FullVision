// @ts-check
/* writing-edit.js — the Write Your Work editor's page, in the DOM (W4;
   docs/plans/student-writing-plan.md, "The student: Write Your Work").

   The model owns the document (shared/writing-model.js and its rule). The
   browser's own editing is used for what it does well (typing, Bold,
   Italic, Underline, a heading, a list), and after every change to the
   page's shape (a heading, a list, a table, Tab, a paste) the page is
   read back into a document by the rule (WritingPaste.fromDOM) and drawn
   again from it (WritingHtml.toHTML), so a browser's own markup never
   stays on the page and never reaches the server.

   A caret is kept across a redraw as a line and an offset in it. A line
   is a paragraph, a heading, a list item or a table cell, in page order:
   the same before and after, since the page is drawn from the document. */
import type { WritingRun, WritingDoc } from '../types/strict/L0-04';

/** A place in the page as a line and an offset in it (a line is a paragraph, heading, list item or table cell). */
export interface WritingPoint {
  line: number;
  offset: number;
}
/** A point as the DOM has it: a node and an offset in it. */
type DomPoint = [Node, number];

export const WritingEdit = (function () {
  'use strict';
  const M = window.WritingModel;
  const Rule = window.WritingRule;
  const LINES = 'p,h1,h2,li,td';

  function linesOf(el: HTMLElement) {
    return Array.prototype.slice.call(el.querySelectorAll(LINES));
  }

  /**
   * The line a node is in (its nearest paragraph, heading, list item or cell).
   **/
  function lineOf(node: Node | null, sheet: HTMLElement | null): HTMLElement | null {
    for (let n = node; n && n !== sheet; n = n.parentNode) {
      if (n.nodeType === 1 && (n as HTMLElement).matches(LINES)) return n as HTMLElement;
    }
    return null;
  }

  /** The text nodes that belong to `line` itself: not those of a list inside a list item.*/
  function ownText(line: HTMLElement) {
    const out: Text[] = [];
    const walk = line.ownerDocument.createTreeWalker(line, 4);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      if (lineOf(t, null) === line) out.push(t as Text);
    }
    return out;
  }

  /**
   * A point on the page as {line, offset}: the line's own text from its start to the point.
   **/
  function pointOf(sheet: HTMLElement, node: Node, off: number) {
    const line = lineOf(node, sheet);
    if (!line) return { line: 0, offset: 0 };
    const pre = sheet.ownerDocument.createRange();
    pre.setStart(line, 0);
    pre.setEnd(node, off);
    let offset = 0;
    ownText(line).forEach(function (t) {
      if (t === node) offset += off;
      else if (pre.intersectsNode(t)) offset += t.data.length;
    });
    return { line: linesOf(sheet).indexOf(line), offset: offset };
  }

  /** The caret as {line, offset}, or null when it is not on the page.*/
  function caret(sheet: HTMLElement) {
    const sel = sheet.ownerDocument.getSelection();
    if (!sel || !sel.rangeCount) return null;
    const r = sel.getRangeAt(0);
    if (!sheet.contains(r.startContainer)) return null;
    return pointOf(sheet, r.startContainer, r.startOffset);
  }

  /**
   * {line, offset} as a DOM point (clamped to the page): [node, offset], or null with no lines.
   **/
  function spot(sheet: HTMLElement, at: WritingPoint | null): DomPoint | null {
    const lines = linesOf(sheet);
    if (!lines.length || !at) return null;
    const line = lines[Math.max(0, Math.min(at.line, lines.length - 1))];
    let left = Math.max(0, at.offset);
    const texts = ownText(line);
    for (let i = 0; i < texts.length; i++) {
      if (left <= texts[i].data.length) return [texts[i], left];
      left -= texts[i].data.length;
    }
    return texts.length ? [texts[texts.length - 1], texts[texts.length - 1].data.length] : [line, 0];
  }

  /**
   * The selection put back from `at` to `to` (both {line, offset}); the caret alone with no `to`.
   *
   */
  function place(sheet: HTMLElement, at: WritingPoint | null, to?: WritingPoint | null) {
    const a = spot(sheet, at);
    if (!a) return;
    const doc = sheet.ownerDocument;
    const range = doc.createRange();
    range.setStart(a[0], a[1]);
    const b = to ? spot(sheet, to) : null;
    if (b) range.setEnd(b[0], b[1]);
    else range.collapse(true);
    const sel = doc.getSelection();
    sel!.removeAllRanges();
    sel!.addRange(range);
  }

  /**
   * The page as a document, by the rule.
   **/
  function read(sheet: HTMLElement): WmDoc {
    return Rule.normalize(spaces(window.WritingPaste.fromDOM(sheet) as WmDoc)) as WmDoc;
  }

  /** A no-break space the browser typed for a plain one, plain again (the sheet keeps spaces as typed).*/
  function spaces(doc: WmDoc) {
    const fix = function (runs: WritingRun[] | undefined) {
      (runs || []).forEach(function (r) {
        r.x = r.x.replace(/\u00a0/g, ' ');
      });
    };
    doc.blocks.forEach(function (b) {
      if (b.items)
        b.items.forEach(function (it) {
          fix(it.c);
        });
      else if (b.rows)
        b.rows.forEach(function (row) {
          row.forEach(function (c) {
            fix(c.c);
          });
        });
      else fix(b.c);
    });
    return doc;
  }

  /**
   * The page drawn from `doc`, the caret kept (or put at `at`).
   *
   */
  function draw(sheet: HTMLElement, doc: WritingDoc, at?: WritingPoint | null) {
    const keep = at || caret(sheet);
    // html-safe: WritingHtml.toHTML escapes every text and address, and draws only the rule's elements.
    sheet.innerHTML = window.WritingHtml.toHTML(doc) || '<p><br></p>';
    if (keep) place(sheet, keep);
  }

  /** Read and drawn again: what the browser made, put in the rule's shape.*/
  function tidy(sheet: HTMLElement) {
    const doc = read(sheet);
    draw(sheet, doc);
    return doc;
  }

  /* Which block, and which line in it, a page line is: the lines of a document in page order. */
  function blockAt(doc: WmDoc, n: number) {
    for (let b = 0; b < doc.blocks.length; b++) {
      const blk = doc.blocks[b];
      const count =
        blk.t === 'ul' || blk.t === 'ol'
          ? blk.items!.length
          : blk.t === 'table'
            ? blk.rows!.length * blk.rows![0].length
            : 1;
      if (n < count) return { b: b, i: n };
      n -= count;
    }
    return null;
  }

  /**
   * The number of lines before block b.
   **/
  function linesBefore(doc: WmDoc, b: number) {
    let n = 0;
    for (let k = 0; k < b; k++) {
      const blk = doc.blocks[k];
      n +=
        blk.t === 'ul' || blk.t === 'ol'
          ? blk.items!.length
          : blk.t === 'table'
            ? blk.rows!.length * blk.rows![0].length
            : 1;
    }
    return n;
  }

  /**
   * Bold, Italic, Underline: the browser's own, then tidied.
   **/
  function toggleMark(sheet: HTMLElement, mark: string) {
    const doc = sheet.ownerDocument;
    doc.execCommand('styleWithCSS', false, 'false');
    doc.execCommand(mark === 'b' ? 'bold' : mark === 'i' ? 'italic' : 'underline');
    return read(sheet);
  }

  /**
   * Whether the caret's text is bold, italic or underlined.
   **/
  function marked(sheet: HTMLElement, mark: string) {
    const X = window.WritingMarkEdit; // Superscript and Subscript (s/writing-marks-edit.js)
    if (X && X.has(mark)) return X.marked(sheet, mark);
    try {
      return !!sheet.ownerDocument.queryCommandState(mark === 'b' ? 'bold' : mark === 'i' ? 'italic' : 'underline');
    } catch (e) {
      return false;
    }
  }

  /** The kind of block the caret is in: p, h1, h2, ul, ol or table.*/
  function kindAt(sheet: HTMLElement) {
    const at = caret(sheet);
    if (!at) return '';
    const doc = read(sheet);
    const where = blockAt(doc, at.line);
    return where ? doc.blocks[where.b].t : 'p';
  }

  /**
   * A heading, a smaller heading or a list, on or off where the caret is.
   **/
  function toggleBlock(sheet: HTMLElement, kind: string) {
    const at = caret(sheet) || { line: 0, offset: 0 };
    let doc = read(sheet);
    let where = blockAt(doc, at.line);
    if (!where) {
      doc.blocks.push(kind === 'ul' || kind === 'ol' ? { t: kind, items: [{ c: [] }] } : { t: kind, c: [] });
      where = { b: doc.blocks.length - 1, i: 0 };
    }
    const blk = doc.blocks[where.b];
    if (blk.t === 'table') return doc;
    const line = blk.t === 'ul' || blk.t === 'ol' ? blk.items![where.i].c : blk.c!;
    const lines =
      blk.t === 'ul' || blk.t === 'ol'
        ? blk.items!.map(function (it) {
            return it.c;
          })
        : [blk.c];
    let next: WmDoc['blocks'];
    if (kind === 'ul' || kind === 'ol') {
      // On a list of this kind: its lines become paragraphs. Otherwise the line becomes (or joins) a list.
      next =
        blk.t === kind
          ? lines.map(function (c) {
              return { t: 'p', c: c };
            })
          : [{ t: kind, items: blk.t === 'ul' || blk.t === 'ol' ? blk.items : [{ c: line }] }];
    } else if (blk.t === 'ul' || blk.t === 'ol') {
      // A heading inside a list: that item alone, the list split around it.
      next = [];
      if (where.i > 0) next.push({ t: blk.t, items: blk.items!.slice(0, where.i) });
      next.push({ t: kind, c: line });
      if (where.i < blk.items!.length - 1) next.push({ t: blk.t, items: blk.items!.slice(where.i + 1) });
    } else {
      next = [{ t: blk.t === kind ? 'p' : kind, c: line }];
    }
    doc.blocks.splice.apply(
      doc.blocks,
      ([where.b, 1] as (number | WmDoc['blocks'][number])[]).concat(next) as [number, number, ...WmDoc['blocks']],
    );
    doc = Rule.normalize(doc) as WmDoc;
    draw(sheet, doc, at);
    return doc;
  }

  /** A table of two rows of two cells after the caret's block; the caret in its first cell.*/
  function addTable(sheet: HTMLElement) {
    const at = caret(sheet) || { line: 0, offset: 0 };
    let doc = read(sheet);
    const where = blockAt(doc, at.line);
    const b = where ? where.b + 1 : doc.blocks.length;
    const row = function () {
      return [{ c: [] }, { c: [] }];
    };
    doc.blocks.splice(b, 0, { t: 'table', rows: [row(), row()] }, { t: 'p', c: [] });
    doc = Rule.normalize(doc) as WmDoc;
    draw(sheet, doc, { line: linesBefore(doc, b), offset: 0 });
    return doc;
  }

  /** Tab and Shift-Tab: in a list, the item one level in or out; in a table, the next or last cell (a new row
      after the last). Null when the caret is in neither, and Tab is the browser's.*/
  function tab(sheet: HTMLElement, back: boolean) {
    const at = caret(sheet);
    if (!at) return null;
    const doc = read(sheet);
    const where = blockAt(doc, at.line);
    if (!where) return null;
    const blk = doc.blocks[where.b];
    if (blk.t === 'ul' || blk.t === 'ol') {
      const it = blk.items![where.i];
      const before = where.i > 0 ? blk.items![where.i - 1].lvl || 0 : -1;
      const lvl = (it.lvl || 0) + (back ? -1 : 1);
      if (lvl < 0 || lvl > M.LIMITS.level || lvl > before + 1) return doc;
      if (lvl) it.lvl = lvl;
      else delete it.lvl;
      draw(sheet, doc, at);
      return doc;
    }
    if (blk.t !== 'table') return null;
    const first = linesBefore(doc, where.b);
    const cells = blk.rows!.length * blk.rows![0].length;
    let n = where.i + (back ? -1 : 1);
    if (n < 0) n = 0;
    if (n >= cells && blk.rows!.length < M.LIMITS.rows) {
      blk.rows!.push(
        blk.rows![0].map(function () {
          return { c: [] };
        }),
      );
      draw(sheet, doc, { line: first + n, offset: 0 });
      return doc;
    }
    place(sheet, { line: first + Math.min(n, cells - 1), offset: 0 });
    return doc;
  }

  /** A paste as a document: the copied page's markup, or its plain text. @param data (a DataTransfer) */
  function pasted(data: DataTransfer | null) {
    const html = data && data.getData ? data.getData('text/html') : '';
    const text = data && data.getData ? data.getData('text/plain') : '';
    return (html ? window.WritingPaste.fromHTML(html) : window.WritingPaste.fromText(text || '')) as WmDoc;
  }

  /**
   * The pasted document put in at the caret, then tidied.
   **/
  function insert(sheet: HTMLElement, doc: WmDoc) {
    const d = sheet.ownerDocument;
    const one = doc.blocks.length === 1 && doc.blocks[0].t === 'p';
    const html = one ? window.WritingHtml.toHTML(doc).replace(/^<p>|<\/p>$/g, '') : window.WritingHtml.toHTML(doc);
    // html-safe: WritingHtml.toHTML escapes every text and address, and draws only the rule's elements.
    d.execCommand('insertHTML', false, html);
    return tidy(sheet);
  }

  /** About how many characters the page holds, cheaply: its text and one per line.*/
  function roughCount(sheet: HTMLElement) {
    return M.cpLength(sheet.textContent || '') + linesOf(sheet).length;
  }

  return {
    caret: caret,
    pointOf: pointOf,
    place: place,
    read: read,
    draw: draw,
    tidy: tidy,
    toggleMark: toggleMark,
    marked: marked,
    kindAt: kindAt,
    toggleBlock: toggleBlock,
    addTable: addTable,
    tab: tab,
    pasted: pasted,
    insert: insert,
    roughCount: roughCount,
  };
})();

window.WritingEdit = WritingEdit; // bridge until the classic files that read it import it
