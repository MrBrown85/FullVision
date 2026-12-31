// @ts-check
/* writing-model.js — a student's typed work as data (Write Your Work, W2).
 *
 * Writing is a small JSON document, never HTML (DECISIONS, "Students' typed
 * work"; docs/plans/student-writing-plan.md):
 *
 *   {v: 1, blocks: [...]}                    at most 5,000 blocks
 *     {t: 'p' | 'h1' | 'h2', c: runs}        paragraph, heading, smaller heading
 *     {t: 'ul' | 'ol', items: [{c, lvl?}]}   bulleted or numbered list, lvl 0 to 3
 *     {t: 'table', rows: [[{c: runs}]]}      every row as long as the first
 *     run: {x: text, b?, i?, u?, a?}         bold, italic, underline, a link's
 *                                            address (shown as text, never a link)
 *
 * The database checks every write against the same rule
 * (public._writing_plain, migrations/2026112702_student_writing.sql). This
 * file is its twin in the browser: validate() says what the database would
 * refuse, normalize() makes any document fit the rule, plainText() is the
 * text the 60,000-character limit counts and pinned comments point into.
 * Lengths and offsets count code points, as PostgreSQL's length() does, not
 * JavaScript's UTF-16 units: an emoji is one character here and there.
 *
 * Plain functions over plain data, no DOM: the student page, the grader and
 * the phone load it alike. writing-paste.js turns HTML into a document.
 */
export const WritingModel = (function () {
  'use strict';

  type Run = { x: string; b?: true; i?: true; u?: true; a?: string };
  type Item = { c: Run[]; lvl?: number };
  type Block = { t: string; c?: Run[]; items?: Item[]; rows?: { c: Run[] }[][] };
  type Doc = { v: 1; blocks: Block[] };

  const LIMITS = {
    chars: 60000,
    bytes: 600000,
    blocks: 5000,
    items: 1000,
    rows: 100,
    cells: 20,
    runs: 2000,
    link: 2000,
    level: 3,
  };
  // The database's [[:cntrl:]] under collate "C" (PostgreSQL 17, measured on live Nov 30 2026): U+0000 to
  // U+001F and U+007F to U+009F. Its [[:space:]] is ASCII only: tab, line feed, vertical tab, form feed,
  // carriage return and space.
  const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
  // A link's address: http://, https:// or mailto:, then no space or control character.
  const LINK = /^(https?:\/\/|mailto:)[^\u0000-\u0020\u007f-\u009f]+$/;
  const MARKS = ['b', 'i', 'u'];

  /** @typedef {{x: string, b?: true, i?: true, u?: true, a?: string}} Run */
  /** @typedef {{c: Run[], lvl?: number}} Item */
  /** @typedef {{t: string, c?: Run[], items?: Item[], rows?: {c: Run[]}[][]}} Block */
  /** @typedef {{v: 1, blocks: Block[]}} Doc */

  /** Characters as PostgreSQL counts them: code points.*/
  function cpLength(s: string) {
    let n = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        const d = s.charCodeAt(i + 1);
        if (d >= 0xdc00 && d <= 0xdfff) i++;
      }
      n++;
    }
    return n;
  }

  /**
   * A UTF-16 index in s as a code point offset.
   **/
  function toCodePoints(s: string, i: number) {
    return cpLength(s.slice(0, i));
  }

  /**
   * A code point offset in s as a UTF-16 index.
   **/
  function toUtf16(s: string, cp: number) {
    let i = 0;
    for (let n = 0; n < cp && i < s.length; n++) {
      const c = s.charCodeAt(i);
      const pair = c >= 0xd800 && c <= 0xdbff && i + 1 < s.length;
      i += pair && s.charCodeAt(i + 1) >= 0xdc00 && s.charCodeAt(i + 1) <= 0xdfff ? 2 : 1;
    }
    return i;
  }

  function empty(): Doc {
    return { v: 1, blocks: [] };
  }

  /** Each line's runs, in order: a paragraph or heading, a list item, a table row (its cells).*/
  function lines(doc: Doc) {
    const out: Run[][][] = [];
    (doc.blocks || []).forEach(function (b: Block) {
      if (b.t === 'ul' || b.t === 'ol') {
        (b.items || []).forEach(function (it: Item) {
          out.push([it.c]);
        });
      } else if (b.t === 'table') {
        (b.rows || []).forEach(function (row: { c: Run[] }[]) {
          out.push(
            row.map(function (cell: { c: Run[] }) {
              return cell.c;
            }),
          );
        });
      } else out.push([b.c || []]);
    });
    return out;
  }

  function runsText(runs: Run[]) {
    return runs
      .map(function (r) {
        return r.x;
      })
      .join('');
  }

  /** The plain text: lines joined by a line break, a row's cells by a tab.*/
  function plainText(doc: Doc) {
    return lines(doc)
      .map(function (cells) {
        return cells.map(runsText).join('\t');
      })
      .join('\n');
  }

  /** The count the limit reads.*/
  function charCount(doc: Doc) {
    return cpLength(plainText(doc));
  }

  function isEmpty(doc: Doc) {
    return charCount(doc) === 0;
  }

  /** Where each run sits in the plain text, in code points: [{line, cell, run, start, end}].*/
  function spans(doc: Doc) {
    const out: { line: number; cell: number; run: number; start: number; end: number }[] = [];
    let at = 0;
    lines(doc).forEach(function (cells, line) {
      if (line > 0) at++;
      cells.forEach(function (runs, cell) {
        if (cell > 0) at++;
        runs.forEach(function (r, run) {
          const n = cpLength(r.x);
          out.push({ line: line, cell: cell, run: run, start: at, end: at + n });
          at += n;
        });
      });
    });
    return out;
  }

  return {
    LIMITS: LIMITS,
    CONTROL: CONTROL,
    LINK: LINK,
    MARKS: MARKS,
    cpLength: cpLength,
    toCodePoints: toCodePoints,
    toUtf16: toUtf16,
    empty: empty,
    lines: lines,
    plainText: plainText,
    charCount: charCount,
    isEmpty: isEmpty,
    spans: spans,
  };
})();

window.WritingModel = WritingModel; // bridge until the classic files that read it import it
