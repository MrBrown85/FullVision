// @ts-check
/* writing-marks-edit.js — Highlight, Superscript and Subscript in Write in FullVision (W1 of
   docs/plans/audio-submissions-plan.md; artboard 74). Behind the build flag writingMarks.

   Words selected: the page is put in the rule's shape first (WritingEdit.read and draw, the selection kept as
   lines and offsets), the mark set or taken off the selected words in the document, and the page drawn again
   from it with the same words still selected. So what the page shows is always what is saved, in every
   browser. Superscript or Subscript on words that already have it takes it off; one takes the other's place.

   Nothing selected: Superscript and Subscript are the browser's own, for the next letters typed (cm, then
   Superscript, then 3). A highlight with nothing selected changes the whole highlighted stretch the caret is
   in, or highlights what is typed next.

   Keys: Ctrl or ⌘ with . for Superscript and , for Subscript (as in Google Docs), and Ctrl or ⌘ Shift H for
   the last highlight colour (yellow at first), or none when the caret is in a highlight. Each change is said
   aloud through the bar's own polite line (s/writing-symbols.js). */
import type { WritingBlock, WritingRun } from '../types/strict/L0-04';
import type { WritingPoint } from './writing-edit.ts';
export type MarkRun = { x: string };

/** The selection on the page as two points. */
interface WmSelection {
  a: WritingPoint;
  b: WritingPoint;
  collapsed: boolean;
}

export const WritingMarkEdit = (function () {
  'use strict';
  var M = window.WritingModel;
  var Rule = window.WritingRule;
  var MR = window.WritingMarkRule;
  var E = window.WritingEdit;
  var last = 'y'; // the last highlight colour chosen, for the keys

  function has(t: string) {
    return t === 'sup' || t === 'sub';
  }

  // One run of text in the writing; it may carry marks (bold, highlight, and so on).

  /** The selection on the page as two {line, offset} points, or null.*/
  function selection(sheet: HTMLElement): WmSelection | null {
    var sel = sheet.ownerDocument.getSelection();
    if (!sel || !sel.rangeCount) return null;
    var r = sel.getRangeAt(0);
    if (!sheet.contains(r.startContainer) || !sheet.contains(r.endContainer)) return null;
    return {
      a: E.pointOf(sheet, r.startContainer, r.startOffset),
      b: E.pointOf(sheet, r.endContainer, r.endOffset),
      collapsed: r.collapsed,
    };
  }

  /**
   * A page point as an offset in the document's plain text (code points).
   **/
  function offsetIn(doc: WmDoc, at: WritingPoint) {
    var flat: string[] = [];
    M.lines(doc).forEach(function (cells) {
      cells.forEach(function (runs) {
        flat.push(
          runs
            .map(function (r: import('../types/strict/L0-04').WritingRun) {
              return r.x;
            })
            .join(''),
        );
      });
    });
    var n = 0;
    for (var i = 0; i < Math.min(at.line, flat.length); i++) n += M.cpLength(flat[i]) + 1;
    var line = flat[Math.min(at.line, flat.length - 1)] || '';
    return n + M.toCodePoints(line, Math.min(at.offset, line.length));
  }

  /** Each line's runs, as arrays the change can replace.*/
  function lineLists(doc: WmDoc) {
    var out: { c?: MarkRun[] }[] = [];
    doc.blocks.forEach(function (b: WritingBlock) {
      if (b.items) out.push.apply(out, b.items);
      else if (b.rows)
        b.rows.forEach(function (row) {
          out.push.apply(out, row);
        });
      else out.push(b);
    });
    return out;
  }

  /** The document with change(run) made to every run (or piece of one) inside [start, end): the runs split
      where the range starts and ends. Pure: unit tested.*/
  function markRange(doc: WmDoc, start: number, end: number, change: (run: WritingRun) => void) {
    var out: WmDoc = JSON.parse(JSON.stringify(doc));
    var at = 0;
    lineLists(out).forEach(function (holder, i) {
      if (i > 0) at++;
      var runs: MarkRun[] = [];
      (holder.c || []).forEach(function (r) {
        var chars = Array.from(r.x);
        var from = at;
        at += chars.length;
        var cut = function (x: number) {
          return Math.max(0, Math.min(chars.length, x - from));
        };
        var cuts = [0, cut(start), cut(end), chars.length];
        for (var k = 0; k < 3; k++) {
          if (cuts[k + 1] <= cuts[k]) continue;
          var piece = Object.assign({}, r, { x: chars.slice(cuts[k], cuts[k + 1]).join('') });
          if (k === 1) change(piece);
          runs.push(piece);
        }
      });
      holder.c = runs;
    });
    return Rule.normalize(out) as WmDoc;
  }

  /**
   * fn(run, start, end) for every run, its offsets in the plain text.
   **/
  function eachRun(doc: WmDoc, fn: (r: WritingRun, a: number, b: number) => void) {
    var at = 0;
    lineLists(doc).forEach(function (holder, i) {
      if (i > 0) at++;
      (holder.c || []).forEach(function (r) {
        var n = M.cpLength(r.x);
        fn(r, at, at + n);
        at += n;
      });
    });
  }

  /**
   * Whether every run in [start, end) has `key`.
   **/
  function allHave(doc: WmDoc, start: number, end: number, key: string) {
    var all = true;
    eachRun(doc, function (r, a, b) {
      if (b > start && a < end && !r[key as keyof WritingRun]) all = false;
    });
    return all;
  }

  /**
   * The highlighted stretch (the run) at offset `at`, or null.
   **/
  function highlightRun(doc: WmDoc, at: number) {
    var found = null as { start: number; end: number } | null;
    eachRun(doc, function (r, a, b) {
      if (!found && r.h && a <= at && at <= b) found = { start: a, end: b };
    });
    return found;
  }

  /** The page put in the rule's shape, `fn` making the new document from it and its range; drawn, selection kept.
   */
  function change(sheet: HTMLElement, sel: WmSelection, fn: (doc: WmDoc, start: number, end: number) => WmDoc) {
    var doc = E.read(sheet);
    var next = fn(doc, offsetIn(doc, sel.a), offsetIn(doc, sel.b));
    E.draw(sheet, next, sel.a);
    E.place(sheet, sel.a, sel.collapsed ? null : sel.b);
    sheet.dispatchEvent(new Event('input', { bubbles: true })); // writing.js: changed, and saved
    return next;
  }

  /**
   * Superscript or Subscript, on or off for the selected words. → the words to say, or ''.
   **/
  function raise(sheet: HTMLElement, key: string) {
    var sel = selection(sheet);
    if (!sel) return '';
    var name = key === 'sup' ? 'Superscript' : 'Subscript';
    if (sel.collapsed) {
      sheet.ownerDocument.execCommand(key === 'sup' ? 'superscript' : 'subscript');
      return name + (marked(sheet, key) ? ' On' : ' Off');
    }
    var off = false;
    change(sheet, sel, function (doc, start, end) {
      off = allHave(doc, start, end, key);
      return markRange(doc, start, end, function (r) {
        delete r.sup;
        delete r.sub;
        if (!off) r[key as 'sup' | 'sub'] = true;
      });
    });
    return name + (off ? ' Off' : ' On');
  }

  /**
   * A highlight colour on the selected words, or none ('' takes it off). → the words to say.
   **/
  function highlight(sheet: HTMLElement, code: string) {
    var sel = selection(sheet);
    if (!sel) return '';
    if (code) last = code;
    var said = code ? 'Highlighted ' + MR.NAMES[code] : 'Highlight Removed';
    var doc = E.read(sheet);
    var at = sel.collapsed ? highlightRun(doc, offsetIn(doc, sel.a)) : null;
    if (sel.collapsed && !at) {
      if (!code) return '';
      // Nothing selected and no highlight here: what is typed next is highlighted.
      var d = sheet.ownerDocument;
      d.execCommand('styleWithCSS', false, 'true');
      d.execCommand('hiliteColor', false, MR.HEX[code]);
      d.execCommand('styleWithCSS', false, 'false');
      return said;
    }
    change(sheet, sel, function (doc, start, end) {
      if (at) {
        start = at.start;
        end = at.end;
      }
      return markRange(doc, start, end, function (r) {
        if (code) r.h = code;
        else delete r.h;
      });
    });
    return said;
  }

  /** The highlight colour where the caret is ('' for none).*/
  function highlightAt(sheet: HTMLElement) {
    var sel = sheet.ownerDocument.getSelection();
    var n = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    for (; n && n !== sheet; n = n.parentNode) {
      if (n.nodeType !== 1) continue;
      var m = /\bwm-hl-([ygbp])\b/.exec((n as HTMLElement).getAttribute('class') || '');
      if (m) return m[1];
      var bg = (n as HTMLElement).style && (n as HTMLElement).style.backgroundColor;
      if (bg) return MR.nearest(bg);
    }
    return '';
  }

  /**
   * Whether the caret's text is raised or lowered.
   **/
  function marked(sheet: HTMLElement, key: string) {
    var sel = sheet.ownerDocument.getSelection();
    var n = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    if (!n || !sheet.contains(n)) return false;
    for (; n && n !== sheet; n = n.parentNode) if (n.nodeType === 1 && (n as HTMLElement).matches(key)) return true;
    try {
      return !!sheet.ownerDocument.queryCommandState(key === 'sup' ? 'superscript' : 'subscript');
    } catch (e) {
      return false;
    }
  }

  /**
   * The keys, from writing-keys.js: true when one was taken.
   **/
  function key(e: KeyboardEvent, sheet: HTMLElement) {
    if (!MR.on() || !(e.metaKey || e.ctrlKey) || e.altKey) return false;
    var k = (e.key || '').toLowerCase();
    var said = '';
    if (!e.shiftKey && k === '.') said = raise(sheet, 'sup');
    else if (!e.shiftKey && k === ',') said = raise(sheet, 'sub');
    else if (e.shiftKey && k === 'h') said = highlight(sheet, highlightAt(sheet) ? '' : last);
    else return false;
    e.preventDefault();
    if (window.WritingSymbols) window.WritingSymbols.say(said);
    return true;
  }

  return {
    has: has,
    marked: marked,
    raise: raise,
    highlight: highlight,
    highlightAt: highlightAt,
    key: key,
    markRange: markRange,
    offsetIn: offsetIn,
  };
})();

window.WritingMarkEdit = WritingMarkEdit; // bridge until the classic files that read it import it
