// @ts-check
/* dash-row-fit.js — the arithmetic that makes the Dashboard's middle row fit
   the screen (board "Dashboard Row, Revised After Review", Colin, Nov 28
   2026; DECISIONS, "The Dashboard row fits the screen"). Pure: numbers in,
   numbers out, no DOM and no grades, so tests pin every rule. DashOverview
   reads the page's sizes and counts, asks plan(), and writes the answer
   (sizeRow); nothing else here touches the page.

   Every length is a multiple of 4 where it can be (the 4 px grid); widths
   that share a row are fractions of it. */
export const DashRowFit = (function () {
  'use strict';

  var K = {
    TILE_Y: 16,
    TILE_X: 20,
    GAP: 12,
    HEAD: 32,
    ROW: 40,
    BAND: 24,
    TITLE: 32,
    STRIP: 56,
    NOTE_MAX: 168,
    ROW_MIN: 420,
    SHORT_WINDOW: 760,
    COMP_MIN: 260,
    COMP_MAX: 340,
    BUL_MIN: 164,
    BUL_ROWS_MIN: 200,
    BUL_ROWS_NATURAL: 240,
    BUL_NATURAL: 236,
    QUIET: 64,
    PAGE_MAX: 208,
    PAGE_MAX_ONE: 420,
    ROW_GAP: 24,
    PAGE_MIN: 112,
    STACK_MIN: 100,
    STACK_MAX: 220,
    STACK_MAX_ONE: 320,
    RETURN_EXTRA: 40,
    MAX_RECENT: 12,
    MAX_COMING_ROWS: 3,
  };

  /** @param {number} v */
  function g4(v) {
    return Math.trunc(v / 4) * 4;
  }

  /** @param {number} v @param {number} a @param {number} b */
  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  /** Whether the window is short enough that the top bar's cards become one line each.
   * @param {number} winH */
  function glanceCompact(winH) {
    return winH < K.SHORT_WINDOW;
  }

  /** The tallest the row may be: the window less where the row starts and one gap, never under 420.
   * @param {number} winH @param {number} rowTop */
  function screenHeight(winH, rowTop) {
    return Math.max(K.ROW_MIN, Math.round(winH - rowTop - K.GAP));
  }

  /** The Competencies tile's width as a number, for the tests: 22% of the row clamped 260 to 340 until anything is assessed this term, else a third.
   * (The page draws it in CSS from the same two rules.)
   * @param {number} rowW @param {boolean} assessed */
  function compWidth(rowW, assessed) {
    return assessed ? g4((rowW - K.GAP) / 3) : g4(clamp(rowW * 0.22, K.COMP_MIN, K.COMP_MAX));
  }

  /** How many question lines the Inbox shows: two while the stacks keep 112 px of page, else one while they keep 88, else none.
   * @param {number} room the share less the tile's fixed parts
   * @param {number} qn the questions waiting
   * @param {number} [line] a question line's height (a finger-sized tile's are taller) */
  function questionLines(room, qn, line) {
    var L = Math.min(qn, 2);
    if (L === 2 && room - qBlock(2, qn, line) < 112) L = 1;
    if (L === 1 && room - qBlock(1, qn, line) < 88) L = 0;
    return L;
  }

  /** The height the question block takes above the stacks: L lines, then "+ N More Questions" or, with none shown, one link.
   * @param {number} L @param {number} qn @param {number} [line] */
  function qBlock(L, qn, line) {
    if (!qn) return 0;
    if (!L) return 8 + 24;
    return 12 + L * (line || K.ROW) + (L - 1) * 8 + (qn > L ? 8 + 24 : 0);
  }

  /** What the Inbox's stacks look like in `share` px of tile height and `IW` px of room across.
   * units: stacks to grade and piles to return; upcoming: Coming Up cards there are to show.
   * head and line: the tile's head and a question line as laid out (the board's 32 and 40 unless a finger-sized control makes them taller).
   * @param {{ share: number, IW: number, units: number, upcoming: number, qn: number, hasReturn: boolean, head?: number, line?: number }} i */
  /** The page height, columns and rows the Inbox's stacks take in `room` px (the share less the
   * tile's fixed parts and question lines). Each count of rows is tried at the largest page that
   * shows the most stacks; the choice shows the most stacks, then the largest page. One row may
   * shrink a little to hold every stack (an iPad: 4, not 3 and "+ 1 More"), or grow to 420 px when
   * they all fit; extra rows keep at least 120 px of page. Never an empty Bulletins tile from
   * stacks held small.
   * @param {number} room @param {number} units @param {(h: number, max?: number) => { S: number, cols: number }} lay */
  function stackRows(room, units, lay) {
    var extra = K.ROW_GAP + 8 + K.TITLE;
    /** @type {{ pageH: number, l: { S: number, cols: number }, rows: number } | null} */
    var all = null;
    /** @type {{ pageH: number, l: { S: number, cols: number }, rows: number } | null} */
    var most = null;
    for (var k = 1; k <= 6; k++) {
      var top = Math.min(K.PAGE_MAX_ONE, g4((room - (k - 1) * extra) / k));
      var least = k === 1 ? K.PAGE_MIN : 120;
      if (top < least) break;
      var lt = lay(Math.min(top, K.PAGE_MAX));
      if (!most || Math.min(top, K.PAGE_MAX) > most.pageH) most = { pageH: Math.min(top, K.PAGE_MAX), l: lt, rows: k };
      for (var h = top; h >= least; h -= 4) {
        var lh = lay(h, h > K.PAGE_MAX ? K.STACK_MAX_ONE : undefined);
        if (k * lh.cols < units) continue;
        if (!all || h > all.pageH) all = { pageH: h, l: lh, rows: k };
        break;
      }
    }
    // Every stack showing beats a bigger page with some hidden; with some hidden, the biggest page.
    var best = all || most || { pageH: K.PAGE_MIN, l: lay(K.PAGE_MIN), rows: 1 };
    best.rows = Math.max(1, Math.min(best.rows, Math.ceil(units / best.l.cols)));
    return best;
  }

  /** @param {{ share: number, IW: number, units: number, upcoming: number, qn: number, hasReturn: boolean, head?: number, line?: number }} i */
  function inboxPlan(i) {
    var fixed = K.TILE_Y + (i.head || K.HEAD) + K.BAND + 8 + K.TITLE + K.TILE_Y + (i.hasReturn ? K.RETURN_EXTRA : 0);
    var L = questionLines(i.share - fixed, i.qn, i.line);
    var q = qBlock(L, i.qn, i.line);
    var G = i.IW < 720 ? 16 : 24;
    /** Columns for a page height: as many whole steady-size cards as fit, which then share the
     * spare width, so a card only ever grows to fill the row (never shrinks to squeeze one more in).
     * @param {number} h @param {number} [max] */
    var lay = function (h, max) {
      var S = clamp(Math.round(h * 0.76), K.STACK_MIN, max || K.STACK_MAX);
      return { S: S, cols: Math.max(1, Math.floor((i.IW + G) / (S + G))) };
    };
    var pick = stackRows(i.share - fixed - q, i.units, lay);
    var pageH = pick.pageH;
    var l = pick.l;
    var rows = pick.rows;
    var S = l.S;
    var cols = l.cols;
    var slotH = fixed + q + pageH + (rows - 1) * (K.ROW_GAP + pageH + 8 + K.TITLE);
    var ghosts = i.units < cols ? Math.min(cols - i.units, i.upcoming) : 0;
    var divider = ghosts ? G + 1 : 0;
    // Enough cards to fill the row: they share it. Fewer: they keep the steady size.
    var fills = i.units >= cols || i.units + ghosts >= cols;
    // 1 px short: the room is measured in whole pixels, and a card that does not fit wraps.
    var w = fills ? (i.IW - 1 - (cols - 1) * G - divider) / cols : S;
    w = Math.trunc(w * 100) / 100;
    return {
      lines: L,
      pageH: pageH,
      slotH: slotH,
      rows: rows,
      gap: G,
      steady: S,
      cols: cols,
      ghosts: ghosts,
      divider: divider,
      cardW: w,
      moreQuestions: moreQuestionsText(i.qn, L),
    };
  }

  /** What the "more" line under the question lines says.
   * @param {number} total @param {number} shown */
  function moreQuestionsText(total, shown) {
    if (!total) return '';
    if (shown) {
      var more = total - shown;
      return more > 0 ? '+ ' + more + ' More ' + (more === 1 ? 'Question' : 'Questions') : '';
    }
    return total + (total === 1 ? ' Question' : ' Questions') + ' From Students →';
  }

  /** How many rows of Recent Assessments show: those the tile has room for, at least one.
   * @param {number} slotH @param {number} recent @param {number} coming @param {boolean} hint @param {number} [head] */
  function recentRows(slotH, recent, coming, hint, head) {
    var comingH = coming ? 32 + coming * K.ROW : 0;
    var room = slotH - (K.TILE_Y + (head || K.HEAD) + (hint ? 32 : 0) + K.TILE_Y) - comingH;
    return Math.min(recent, Math.max(1, Math.floor(room / K.ROW)));
  }

  /** The Bulletins' height wanted and least wanted.
   * @param {string} mode 'none' (not drawn), 'strip' (nothing posted) or 'notes'
   * @returns {{ want: number, least: number }} */
  function bulNeed(mode) {
    if (mode === 'strip') return { want: K.GAP + K.STRIP, least: K.GAP + K.STRIP };
    if (mode === 'notes') return { want: K.GAP + K.BUL_NATURAL, least: K.GAP + K.BUL_MIN };
    // Under 580 px across the tile stays in rows: the header and three of them.
    if (mode === 'rows') return { want: K.GAP + K.BUL_ROWS_NATURAL, least: K.GAP + K.BUL_ROWS_MIN };
    return { want: 0, least: 0 };
  }

  /** The row: its height and what the left column's two tiles get.
   * screenH: the tallest it may be; compNat: the Competencies tile's own height with all its rows.
   * kind: 'recent', 'stacks' (the Inbox, closed, with units), 'quiet' (the Inbox's one line) or 'fill' (anything that wants the room: Roll Call, an open stack).
   * @param {{ screenH: number, compNat: number, bul: string, kind: string, IW?: number, units?: number, upcoming?: number, qn?: number, hasReturn?: boolean, recent?: number, coming?: number, hint?: boolean, head?: number, line?: number }} i
   * @returns {{ rowH: number, slotH: number, bulH: number, inbox: ReturnType<typeof inboxPlan> | null, recentShown: number }} */
  function plan(i) {
    var b = bulNeed(i.bul);
    var screenH = i.screenH;
    var rowH = screenH;
    var slotH = screenH;
    /** @type {ReturnType<typeof inboxPlan> | null} */
    var inbox = null;
    var recentShown = 0;
    // What the Inbox slot has to spend before the row shrinks to its content.
    var share =
      i.bul === 'strip'
        ? screenH - K.GAP - K.STRIP
        : i.bul === 'notes' || i.bul === 'rows'
          ? // Bulletins keeps its natural height where the screen allows, its least where it does not;
            // the Inbox has the rest, for bigger stacks or a second row (never an empty Bulletins tile).
            Math.min(Math.max(g4((screenH - K.GAP) * (i.qn ? 0.7 : 0.6)), screenH - b.want), screenH - b.least)
          : screenH;
    var nat = share;
    if (i.kind === 'recent') {
      var listNat = (i.recent ? Math.min(i.recent, K.MAX_RECENT) * K.ROW : 96) + (i.coming ? 32 + i.coming * K.ROW : 0);
      nat = K.TILE_Y + (i.head || K.HEAD) + listNat + (i.hint ? 32 : 0) + K.TILE_Y;
    } else if (i.kind === 'stacks') {
      inbox = inboxPlan({
        share: share,
        IW: i.IW || 0,
        units: i.units || 0,
        upcoming: i.upcoming || 0,
        qn: i.qn || 0,
        hasReturn: !!i.hasReturn,
        head: i.head,
        line: i.line,
      });
      nat = inbox.slotH;
    } else if (i.kind === 'quiet') {
      nat = K.QUIET;
    }
    // The row always fills the window: the Students bar and cards start below the fold at
    // every window size (Colin, Nov 28). It never shrinks to its tiles. Stacks are never
    // shrunk below 112 px of page either: on a short screen the row runs past the bottom.
    rowH = screenH;
    if (i.kind === 'stacks') rowH = Math.max(rowH, nat + b.least);
    if (i.bul === 'strip') slotH = rowH - K.GAP - K.STRIP;
    else if (i.bul === 'notes' || i.bul === 'rows') slotH = i.kind === 'fill' ? share : Math.min(nat, rowH - b.least);
    else slotH = rowH;
    if (i.kind === 'recent') recentShown = recentRows(slotH, i.recent || 0, i.coming || 0, !!i.hint, i.head);
    var bulH = i.bul === 'none' ? 0 : rowH - K.GAP - slotH;
    return { rowH: rowH, slotH: slotH, bulH: bulH, inbox: inbox, recentShown: recentShown };
  }

  /** The widest notes each fit in the Bulletins tile: columns of at least 240 px with 16 px between.
   * @param {number} BW the room across the tile's inside */
  function noteColumns(BW) {
    return Math.max(1, Math.floor((BW + 16) / (240 + 16)));
  }

  return {
    K: K,
    g4: g4,
    glanceCompact: glanceCompact,
    screenHeight: screenHeight,
    compWidth: compWidth,
    questionLines: questionLines,
    qBlock: qBlock,
    inboxPlan: inboxPlan,
    recentRows: recentRows,
    bulNeed: bulNeed,
    plan: plan,
    noteColumns: noteColumns,
    moreQuestionsText: moreQuestionsText,
  };
})();

window.DashRowFit = DashRowFit; // bridge until the classic files that read it import it
