// @ts-check
/* writing-rule.js — the writing's rule in the browser (Write Your Work, W2).
 *
 * validate(doc) answers what public._writing_plain would refuse (null when
 * the database accepts it), and normalize(doc) makes any document fit:
 * adjacent runs with the same marks joined, empty runs dropped, control
 * characters and unpaired surrogates taken out, a link that breaks the
 * address rule kept as plain text, list levels that jump kept one step
 * down, table rows made as long as the longest, and lists, tables and runs
 * past their limits split or joined. The 60,000-character limit is not
 * normalize's: the editor refuses what would pass it (WritingModel.LIMITS).
 *
 * The fixtures in tests/fixtures/writing-rule.json are checked against this
 * file and against the database's function, so the two cannot drift.
 */
export const WritingRule = (function () {
  'use strict';

  type WritingRun = import('../types/strict/L0-04').WritingRun;
  type WritingBlock = import('../types/strict/L0-04').WritingBlock;
  /** A piece of a document as it arrives, before the rule has looked at it. */
  type Loose = Record<string, unknown>;

  const M = window.WritingModel;
  const L = M.LIMITS;
  // Highlight, superscript and subscript, behind the build flag writingMarks (writing-marks-rule.js).
  const OFF = {
    runKeys: function () {
      return ['x', 'b', 'i', 'u', 'a'];
    },
    on: function () {
      return false;
    },
    check: function () {
      return null;
    },
    same: function () {
      return true;
    },
    copy: function (from: unknown, run: WritingRun) {
      return run;
    },
  };
  const MR = function () {
    return window.WritingMarkRule || OFF;
  };
  const LINE_KEYS: Record<string, string[]> = {
    p: ['t', 'c'],
    h1: ['t', 'c'],
    h2: ['t', 'c'],
    ul: ['t', 'items'],
    ol: ['t', 'items'],
    table: ['t', 'rows'],
  };

  function onlyKeys<T = Loose>(o: unknown, keys: string[]): o is T {
    return (
      !!o &&
      typeof o === 'object' &&
      !Array.isArray(o) &&
      Object.keys(o).every(function (k) {
        return keys.indexOf(k) >= 0;
      })
    );
  }

  /** What the database says of one line's runs, or null.*/
  function checkRuns(runs: unknown): string | null {
    if (!Array.isArray(runs) || runs.length > L.runs) return "a line's runs must be a list of at most 2000";
    for (let i = 0; i < runs.length; i++) {
      const r: unknown = runs[i];
      if (!onlyKeys<WritingRun>(r, MR().runKeys()) || typeof r.x !== 'string') return 'a run must be {x, b, i, u, a}';
      if (MR().on() && MR().check(r)) return MR().check(r);
      if (('b' in r && r.b !== true) || ('i' in r && r.i !== true) || ('u' in r && r.u !== true))
        return 'b, i and u must be true';
      if ('a' in r && typeof r.a !== 'string') return "a link's address must be a text";
      const n = M.cpLength(r.x);
      if (n < 1 || n > L.chars || M.CONTROL.test(r.x))
        return "a run's text must be 1 to 60000 characters with no control character";
      if (
        'a' in r &&
        (M.cpLength(r.a as string) < 1 || M.cpLength(r.a as string) > L.link || !M.LINK.test(r.a as string))
      )
        return "a link's address breaks the rule";
    }
    return null;
  }

  function checkBlock(b: unknown): string | null {
    const t = b && typeof b === 'object' && typeof (b as Loose).t === 'string' ? ((b as Loose).t as string) : null;
    if (!t || !LINE_KEYS[t]) return 'a block is a paragraph, a heading, a list or a table';
    if (!onlyKeys(b, LINE_KEYS[t])) return 'a block has a key the rule does not know';
    if (t === 'p' || t === 'h1' || t === 'h2') return checkRuns(b.c);
    if (t === 'ul' || t === 'ol') {
      if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > L.items)
        return 'a list has 1 to 1000 items';
      for (let i = 0; i < b.items.length; i++) {
        const it = b.items[i];
        if (!onlyKeys<import('../types/strict/L0-04').WritingItem>(it, ['c', 'lvl'])) return 'a list item is {c, lvl}';
        if ('lvl' in it && [0, 1, 2, 3].indexOf(it.lvl as number) < 0) return 'a list item level is 0 to 3';
        const e = checkRuns(it.c);
        if (e) return e;
      }
      return null;
    }
    if (!Array.isArray(b.rows) || b.rows.length < 1 || b.rows.length > L.rows) return 'a table has 1 to 100 rows';
    let width: number | null = null;
    for (let r = 0; r < b.rows.length; r++) {
      const row = b.rows[r];
      if (!Array.isArray(row) || row.length < 1 || row.length > L.cells || (width !== null && row.length !== width))
        return 'a table row has 1 to 20 cells, as many as the first row';
      width = row.length;
      for (let c = 0; c < row.length; c++) {
        if (!onlyKeys(row[c], ['c'])) return 'a table cell is {c}';
        const ce = checkRuns(row[c].c);
        if (ce) return ce;
      }
    }
    return null;
  }

  /** null when the database accepts doc as writing; else what it would say.*/
  function validate(doc: unknown) {
    if (!onlyKeys(doc, ['v', 'blocks']) || doc.v !== 1 || !Array.isArray(doc.blocks) || doc.blocks.length > L.blocks)
      return 'writing must be {v: 1, blocks: a list of at most 5000}';
    for (let i = 0; i < doc.blocks.length; i++) {
      const e = checkBlock(doc.blocks[i]);
      if (e) return e;
    }
    return null;
  }

  /** Text the rule accepts: no control characters (a tab or line break is a space), no unpaired surrogate.*/
  function cleanText(s: string) {
    return String(s)
      .replace(/[\t\n\r\v\f]/g, ' ')
      .replace(/[\u0000-\u0008\u000e-\u001f\u007f-\u009f]/g, '')
      .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, function (m, before) {
        return (before || '') + String.fromCharCode(0xfffd);
      });
  }

  function sameMarks(r: WritingRun, s: WritingRun) {
    return !!r.b === !!s.b && !!r.i === !!s.i && !!r.u === !!s.u && (r.a || '') === (s.a || '') && MR().same(r, s);
  }

  /** One line's runs as the rule wants them: cleaned, joined where the marks match, none empty.*/
  function normalizeRuns(runs: unknown) {
    const out: WritingRun[] = [];
    (Array.isArray(runs) ? runs : []).forEach(function (r: Partial<WritingRun> | null) {
      if (!r || typeof r.x !== 'string') return;
      const run: WritingRun & Record<string, string | boolean | undefined> = { x: cleanText(r.x) };
      if (!run.x) return;
      M.MARKS.forEach(function (k) {
        if ((r as Record<string, unknown>)[k]) run[k] = true;
      });
      if (typeof r.a === 'string' && M.LINK.test(r.a) && M.cpLength(r.a) <= L.link) run.a = r.a;
      MR().copy(r, run);
      const last = out[out.length - 1];
      if (last && sameMarks(last, run)) last.x += run.x;
      else out.push(run);
    });
    if (out.length > L.runs) {
      // Past 2,000 runs on one line the rest keeps its words and loses its marks.
      const tail = out.splice(L.runs - 1).map(function (r) {
        return r.x;
      });
      out.push({ x: tail.join('') });
    }
    return out;
  }

  /** A list's items: levels 0 to 3, never more than one step below the item before.*/
  function normalizeItems(items: import('../types/strict/L0-04').WritingItem[] | undefined) {
    let prev = -1;
    return (Array.isArray(items) ? items : []).map(function (it) {
      const asked = Number(it && it.lvl);
      const lvl = Math.max(0, Math.min(L.level, Number.isInteger(asked) ? asked : 0, prev + 1));
      prev = lvl;
      const out: import('../types/strict/L0-04').WritingItem = { c: normalizeRuns(it && it.c) };
      if (lvl) out.lvl = lvl;
      return out;
    });
  }

  /** A table's rows: at most 20 cells (the rest joined into the last), all as long as the longest.*/
  function normalizeRows(rows: { c: import('../types/strict/L0-04').WritingRun[] }[][] | undefined) {
    const list = (Array.isArray(rows) ? rows : []).filter(Array.isArray).map(function (row) {
      const cells = row.map(function (cell) {
        return normalizeRuns(cell && cell.c);
      });
      while (cells.length > L.cells) {
        const extra = cells.pop() || [];
        const last = cells[cells.length - 1];
        cells[cells.length - 1] = normalizeRuns(last.concat(last.length && extra.length ? [{ x: ' ' }] : [], extra));
      }
      return cells.length ? cells : [[]];
    });
    const width = list.reduce(function (w, row) {
      return Math.max(w, row.length);
    }, 1);
    return list.map(function (cells) {
      while (cells.length < width) cells.push([]);
      return cells.map(function (c) {
        return { c: c };
      });
    });
  }

  function chunks<T>(list: T[], size: number) {
    const out: T[][] = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
  }

  /** Any document as the rule wants it (the 5,000-block and 60,000-character limits aside).*/
  function normalize(doc: unknown) {
    const blocks: import('../types/strict/L0-04').WritingBlock[] = [];
    (doc && Array.isArray((doc as Loose).blocks) ? ((doc as Loose).blocks as WritingBlock[]) : []).forEach(function (
      b: import('../types/strict/L0-04').WritingBlock,
    ) {
      const t = b && b.t;
      if (t === 'p' || t === 'h1' || t === 'h2') blocks.push({ t: t, c: normalizeRuns(b.c) });
      else if (t === 'ul' || t === 'ol')
        chunks(normalizeItems(b.items), L.items).forEach(function (items) {
          blocks.push({ t: t, items: items });
        });
      else if (t === 'table')
        chunks(normalizeRows(b.rows), L.rows).forEach(function (rows) {
          blocks.push({ t: 'table', rows: rows });
        });
    });
    return { v: 1, blocks: blocks };
  }

  function offset(n: unknown) {
    return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 999999;
  }

  /** The teacher's pinned comments as public._writing_comment_list stores them: {list} sorted by start,
   * end, id, each text trimmed; or {error} for what the database would refuse.*/
  interface RuleComment {
    id: string;
    start: number;
    end: number;
    text: string;
  }

  function checkComments(list: unknown, chars: number) {
    if (!Array.isArray(list) || list.length > 300) return { error: 'comments must be a list of at most 300' };
    const ids: Record<string, boolean> = {};
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (
        !onlyKeys<RuleComment>(c, ['id', 'start', 'end', 'text']) ||
        typeof c.id !== 'string' ||
        typeof c.text !== 'string'
      )
        return { error: 'a comment is {id, start, end, text}' };
      const idLen = M.cpLength(c.id);
      if (idLen < 1 || idLen > 64 || !offset(c.start) || !offset(c.end))
        return { error: 'a comment is {id, start, end, text}' };
      if (c.start >= c.end || c.end > (chars || 0))
        return { error: "a comment's start and end must be within the writing" };
      const text = c.text.replace(/^[ \t\n\r]+|[ \t\n\r]+$/g, '');
      if (M.cpLength(text) < 1 || M.cpLength(text) > 1000) return { error: 'a comment must be 1 to 1000 characters' };
      if (ids[c.id]) return { error: "a comment's id is used twice" };
      ids[c.id] = true;
      out.push({ id: c.id, start: c.start, end: c.end, text: text });
    }
    out.sort(function (a, b) {
      return a.start - b.start || a.end - b.end || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    return { list: out };
  }

  return {
    validate: validate,
    normalize: normalize,
    normalizeRuns: normalizeRuns,
    cleanText: cleanText,
    checkComments: checkComments,
  };
})();

window.WritingRule = WritingRule; // bridge until the classic files that read it import it
