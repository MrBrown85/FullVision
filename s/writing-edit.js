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
export const WritingEdit = (function () {
  'use strict';
  var M = window.WritingModel;
  var Rule = window.WritingRule;
  var LINES = 'p,h1,h2,li,td';

  /** @param {any} el */
  function linesOf(el) {
    return Array.prototype.slice.call(el.querySelectorAll(LINES));
  }

  /** The line a node is in (its nearest paragraph, heading, list item or cell). @param {any} node @param {any} sheet */
  function lineOf(node, sheet) {
    for (var n = node; n && n !== sheet; n = n.parentNode) {
      if (n.nodeType === 1 && n.matches(LINES)) return n;
    }
    return null;
  }

  /** The text nodes that belong to `line` itself: not those of a list inside a list item. @param {any} line */
  function ownText(line) {
    var out = [];
    var walk = line.ownerDocument.createTreeWalker(line, 4);
    for (var t = walk.nextNode(); t; t = walk.nextNode()) {
      if (lineOf(t, null) === line) out.push(t);
    }
    return out;
  }

  /** A point on the page as {line, offset}: the line's own text from its start to the point. @param {any} sheet @param {any} node @param {number} off */
  function pointOf(sheet, node, off) {
    var line = lineOf(node, sheet);
    if (!line) return { line: 0, offset: 0 };
    var pre = sheet.ownerDocument.createRange();
    pre.setStart(line, 0);
    pre.setEnd(node, off);
    var offset = 0;
    ownText(line).forEach(function (t) {
      if (t === node) offset += off;
      else if (pre.intersectsNode(t)) offset += t.data.length;
    });
    return { line: linesOf(sheet).indexOf(line), offset: offset };
  }

  /** The caret as {line, offset}, or null when it is not on the page. @param {any} sheet */
  function caret(sheet) {
    var sel = sheet.ownerDocument.getSelection();
    if (!sel || !sel.rangeCount) return null;
    var r = sel.getRangeAt(0);
    if (!sheet.contains(r.startContainer)) return null;
    return pointOf(sheet, r.startContainer, r.startOffset);
  }

  /** {line, offset} as a DOM point (clamped to the page): [node, offset], or null with no lines. @param {any} sheet @param {any} at */
  function spot(sheet, at) {
    var lines = linesOf(sheet);
    if (!lines.length || !at) return null;
    var line = lines[Math.max(0, Math.min(at.line, lines.length - 1))];
    var left = Math.max(0, at.offset);
    var texts = ownText(line);
    for (var i = 0; i < texts.length; i++) {
      if (left <= texts[i].data.length) return [texts[i], left];
      left -= texts[i].data.length;
    }
    return texts.length ? [texts[texts.length - 1], texts[texts.length - 1].data.length] : [line, 0];
  }

  /** The selection put back from `at` to `to` (both {line, offset}); the caret alone with no `to`. @param {any} sheet @param {any} at @param {any} [to] */
  function place(sheet, at, to) {
    var a = spot(sheet, at);
    if (!a) return;
    var doc = sheet.ownerDocument;
    var range = doc.createRange();
    range.setStart(a[0], a[1]);
    var b = to ? spot(sheet, to) : null;
    if (b) range.setEnd(b[0], b[1]);
    else range.collapse(true);
    var sel = doc.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  /** The page as a document, by the rule. @param {any} sheet @returns {any} */
  function read(sheet) {
    return Rule.normalize(spaces(window.WritingPaste.fromDOM(sheet)));
  }

  /** A no-break space the browser typed for a plain one, plain again (the sheet keeps spaces as typed). @param {any} doc */
  function spaces(doc) {
    var fix = function (/** @type {any[]} */ runs) {
      (runs || []).forEach(function (r) {
        r.x = r.x.replace(/\u00a0/g, ' ');
      });
    };
    doc.blocks.forEach(function (/** @type {any} */ b) {
      if (b.items)
        b.items.forEach(function (/** @type {any} */ it) {
          fix(it.c);
        });
      else if (b.rows)
        b.rows.forEach(function (/** @type {any[]} */ row) {
          row.forEach(function (c) {
            fix(c.c);
          });
        });
      else fix(b.c);
    });
    return doc;
  }

  /** The page drawn from `doc`, the caret kept (or put at `at`). @param {any} sheet @param {any} doc @param {any} [at] */
  function draw(sheet, doc, at) {
    var keep = at || caret(sheet);
    // html-safe: WritingHtml.toHTML escapes every text and address, and draws only the rule's elements.
    sheet.innerHTML = window.WritingHtml.toHTML(doc) || '<p><br></p>';
    if (keep) place(sheet, keep);
  }

  /** Read and drawn again: what the browser made, put in the rule's shape. @param {any} sheet */
  function tidy(sheet) {
    var doc = read(sheet);
    draw(sheet, doc);
    return doc;
  }

  /* Which block, and which line in it, a page line is: the lines of a document in page order. */
  /** @param {any} doc @param {number} n */
  function blockAt(doc, n) {
    for (var b = 0; b < doc.blocks.length; b++) {
      var blk = doc.blocks[b];
      var count =
        blk.t === 'ul' || blk.t === 'ol'
          ? blk.items.length
          : blk.t === 'table'
            ? blk.rows.length * blk.rows[0].length
            : 1;
      if (n < count) return { b: b, i: n };
      n -= count;
    }
    return null;
  }

  /** The number of lines before block b. @param {any} doc @param {number} b */
  function linesBefore(doc, b) {
    var n = 0;
    for (var k = 0; k < b; k++) {
      var blk = doc.blocks[k];
      n +=
        blk.t === 'ul' || blk.t === 'ol'
          ? blk.items.length
          : blk.t === 'table'
            ? blk.rows.length * blk.rows[0].length
            : 1;
    }
    return n;
  }

  /** Bold, Italic, Underline: the browser's own, then tidied. @param {any} sheet @param {string} mark */
  function toggleMark(sheet, mark) {
    var doc = sheet.ownerDocument;
    doc.execCommand('styleWithCSS', false, 'false');
    doc.execCommand(mark === 'b' ? 'bold' : mark === 'i' ? 'italic' : 'underline');
    return read(sheet);
  }

  /** Whether the caret's text is bold, italic or underlined. @param {any} sheet @param {string} mark */
  function marked(sheet, mark) {
    var X = window.WritingMarkEdit; // Superscript and Subscript (s/writing-marks-edit.js)
    if (X && X.has(mark)) return X.marked(sheet, mark);
    try {
      return !!sheet.ownerDocument.queryCommandState(mark === 'b' ? 'bold' : mark === 'i' ? 'italic' : 'underline');
    } catch (e) {
      return false;
    }
  }

  /** The kind of block the caret is in: p, h1, h2, ul, ol or table. @param {any} sheet */
  function kindAt(sheet) {
    var at = caret(sheet);
    if (!at) return '';
    var doc = read(sheet);
    var where = blockAt(doc, at.line);
    return where ? doc.blocks[where.b].t : 'p';
  }

  /** A heading, a smaller heading or a list, on or off where the caret is. @param {any} sheet @param {string} kind */
  function toggleBlock(sheet, kind) {
    var at = caret(sheet) || { line: 0, offset: 0 };
    var doc = read(sheet);
    var where = blockAt(doc, at.line);
    if (!where) {
      doc.blocks.push(kind === 'ul' || kind === 'ol' ? { t: kind, items: [{ c: [] }] } : { t: kind, c: [] });
      where = { b: doc.blocks.length - 1, i: 0 };
    }
    var blk = doc.blocks[where.b];
    if (blk.t === 'table') return doc;
    var line = blk.t === 'ul' || blk.t === 'ol' ? blk.items[where.i].c : blk.c;
    var lines =
      blk.t === 'ul' || blk.t === 'ol'
        ? blk.items.map(function (/** @type {any} */ it) {
            return it.c;
          })
        : [blk.c];
    var next;
    if (kind === 'ul' || kind === 'ol') {
      // On a list of this kind: its lines become paragraphs. Otherwise the line becomes (or joins) a list.
      next =
        blk.t === kind
          ? lines.map(function (/** @type {any} */ c) {
              return { t: 'p', c: c };
            })
          : [{ t: kind, items: blk.t === 'ul' || blk.t === 'ol' ? blk.items : [{ c: line }] }];
    } else if (blk.t === 'ul' || blk.t === 'ol') {
      // A heading inside a list: that item alone, the list split around it.
      next = [];
      if (where.i > 0) next.push({ t: blk.t, items: blk.items.slice(0, where.i) });
      next.push({ t: kind, c: line });
      if (where.i < blk.items.length - 1) next.push({ t: blk.t, items: blk.items.slice(where.i + 1) });
    } else {
      next = [{ t: blk.t === kind ? 'p' : kind, c: line }];
    }
    doc.blocks.splice.apply(doc.blocks, /** @type {any} */ ([where.b, 1].concat(next)));
    doc = Rule.normalize(doc);
    draw(sheet, doc, at);
    return doc;
  }

  /** A table of two rows of two cells after the caret's block; the caret in its first cell. @param {any} sheet */
  function addTable(sheet) {
    var at = caret(sheet) || { line: 0, offset: 0 };
    var doc = read(sheet);
    var where = blockAt(doc, at.line);
    var b = where ? where.b + 1 : doc.blocks.length;
    var row = function () {
      return [{ c: [] }, { c: [] }];
    };
    doc.blocks.splice(b, 0, { t: 'table', rows: [row(), row()] }, { t: 'p', c: [] });
    doc = Rule.normalize(doc);
    draw(sheet, doc, { line: linesBefore(doc, b), offset: 0 });
    return doc;
  }

  /** Tab and Shift-Tab: in a list, the item one level in or out; in a table, the next or last cell (a new row
      after the last). Null when the caret is in neither, and Tab is the browser's. @param {any} sheet @param {boolean} back */
  function tab(sheet, back) {
    var at = caret(sheet);
    if (!at) return null;
    var doc = read(sheet);
    var where = blockAt(doc, at.line);
    if (!where) return null;
    var blk = doc.blocks[where.b];
    if (blk.t === 'ul' || blk.t === 'ol') {
      var it = blk.items[where.i];
      var before = where.i > 0 ? blk.items[where.i - 1].lvl || 0 : -1;
      var lvl = (it.lvl || 0) + (back ? -1 : 1);
      if (lvl < 0 || lvl > M.LIMITS.level || lvl > before + 1) return doc;
      if (lvl) it.lvl = lvl;
      else delete it.lvl;
      draw(sheet, doc, at);
      return doc;
    }
    if (blk.t !== 'table') return null;
    var first = linesBefore(doc, where.b);
    var cells = blk.rows.length * blk.rows[0].length;
    var n = where.i + (back ? -1 : 1);
    if (n < 0) n = 0;
    if (n >= cells && blk.rows.length < M.LIMITS.rows) {
      blk.rows.push(
        blk.rows[0].map(function () {
          return { c: [] };
        }),
      );
      draw(sheet, doc, { line: first + n, offset: 0 });
      return doc;
    }
    place(sheet, { line: first + Math.min(n, cells - 1), offset: 0 });
    return doc;
  }

  /** A paste as a document: the copied page's markup, or its plain text. @param {any} data (a DataTransfer) */
  function pasted(data) {
    var html = data && data.getData ? data.getData('text/html') : '';
    var text = data && data.getData ? data.getData('text/plain') : '';
    return html ? window.WritingPaste.fromHTML(html) : window.WritingPaste.fromText(text || '');
  }

  /** The pasted document put in at the caret, then tidied. @param {any} sheet @param {any} doc */
  function insert(sheet, doc) {
    var d = sheet.ownerDocument;
    var one = doc.blocks.length === 1 && doc.blocks[0].t === 'p';
    var html = one ? window.WritingHtml.toHTML(doc).replace(/^<p>|<\/p>$/g, '') : window.WritingHtml.toHTML(doc);
    // html-safe: WritingHtml.toHTML escapes every text and address, and draws only the rule's elements.
    d.execCommand('insertHTML', false, html);
    return tidy(sheet);
  }

  /** About how many characters the page holds, cheaply: its text and one per line. @param {any} sheet */
  function roughCount(sheet) {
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
