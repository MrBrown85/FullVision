// @ts-check
/* dash-row-size.js — fits the Dashboard's middle row to the screen: reads
   the row on the page (its width, where it starts, what each tile holds),
   asks DashRowFit for the sizes, and writes them back (board "Dashboard Row,
   Revised After Review", Colin, Nov 28 2026). DashOverview.sizeRow calls
   apply() after every draw, on every resize and when something above the
   row changes height.

   What it writes: the row's height (--dash-row-h), the left column's two
   rows, the stacks' size, gap and card width (--dash-inbox-sh, --dash-gap,
   --dash-w), which question lines, Coming Up cards and Recent Assessments
   rows show (the rest are hidden), and whether the Competencies tile is
   narrow. The page is drawn with everything in it; this only sets sizes and
   hides what has no room, in the same frame, so nothing is seen to jump.
   Where the tiles stack (under 900 px, an iPad upright) the heights are the
   CSS's own and only the inside of each tile is fitted. */
import { DashNotesNeed } from './dash-notes-need.js';

export const DashRowSize = (function () {
  'use strict';

  // The height last written, so a redraw starts from it and nothing jumps.
  /** @type {number | null} */
  var _rowH = null;
  /** @type {ResizeObserver | null} */
  var _watch = null;
  /** @type {Element | null} */
  var _watched = null;
  var _watchW = 0;
  // The tile is notes from 580 px across inside its padding and border (dash-bulletins.css, the container's width).
  var NOTES_FROM = 580 + 42;

  /** @returns {any} */
  function _F() {
    return /** @type {any} */ (window).DashRowFit;
  }

  /** @param {Element | null} el @param {boolean} on */
  function _show(el, on) {
    if (!el) return;
    if (on) el.removeAttribute('hidden');
    else el.setAttribute('hidden', '');
  }

  /** Whether the class has anything assessed this term (this year when it has no term): a draft is not assessed.
   * The Competencies tile is narrow until it does. Fixed to the term, so Term | Year never changes the width.
   * @param {string} cid
   * @returns {boolean} */
  function assessedThisTerm(cid) {
    var DC = /** @type {any} */ (window).DashCompetencies;
    if (!cid || !DC || typeof getAssignedAssessments !== 'function') return false;
    var period = DC.periodOf({ cid: cid, compSpan: 'term' });
    return (getAssignedAssessments(cid) || []).some(function (/** @type {any} */ a) {
      var d = String((a && (a.date || a.dateAssigned || a.assigned_at || a.date_assigned)) || '').slice(0, 10);
      if (period.span === 'term' && !(d && d >= period.term.starts_on && d <= period.term.ends_on)) return false;
      return !!(a && ((a.tagIds && a.tagIds.length) || (a.coreCompetencyIds && a.coreCompetencyIds.length)));
    });
  }

  /** Where the row starts on the page (at scroll 0): the photo-expiry line above the top bar counts.
   * @param {Element} row */
  function _top(row) {
    var main = document.getElementById('main');
    return row.getBoundingClientRect().top + (main ? main.scrollTop : 0) + (window.scrollY || 0);
  }

  /** The Competencies tile as tall as all its rows: the tile less the shown list's box, plus the list's whole content.
   * @param {Element} row */
  function _compNatural(row) {
    var tile = /** @type {HTMLElement | null} */ (row.querySelector('.dash-comp-tile'));
    var list = /** @type {HTMLElement | null} */ (tile && tile.querySelector('.dash-comp-page.is-on .dash-comp-list'));
    var box = list && list.parentElement;
    var last = /** @type {HTMLElement | null} */ (list && list.lastElementChild);
    if (!tile || !list || !box || !last) return 0;
    // The list's padding-bottom is its fade's room.
    var pad = parseFloat(getComputedStyle(list).paddingBottom) || 0;
    var content = last.offsetTop - list.offsetTop + last.offsetHeight + pad;
    return Math.ceil(tile.offsetHeight - box.offsetHeight + content);
  }

  /** @param {Element} row
   * @returns {boolean | null} */
  function _stacked(row) {
    // No layout (a unit test's page): nothing to fit.
    if (typeof getComputedStyle !== 'function') return null;
    var cols = String(getComputedStyle(row).gridTemplateColumns || '')
      .split(/\s+/)
      .filter(Boolean);
    return cols.length < 2;
  }

  /** What the row holds, read from the page.
   * @param {Element} row */
  function _facts(row) {
    var q = function (/** @type {string} */ s) {
      return row.querySelector(s);
    };
    var n = function (/** @type {string} */ s) {
      return row.querySelectorAll(s).length;
    };
    var inbox = /** @type {HTMLElement | null} */ (q('#dash-inbox'));
    var stacks = /** @type {HTMLElement | null} */ (q('#dash-inbox-stacks'));
    var units = n('.dash-inbox-stack-group') + n('.dash-inbox-return');
    var open = !!(stacks && stacks.classList.contains('has-open'));
    var kind = q('.dash-recent')
      ? 'recent'
      : !inbox
        ? 'fill'
        : inbox.classList.contains('is-quiet') && !inbox.classList.contains('is-rest')
          ? 'quiet'
          : 'fill';
    if (inbox && stacks && !open && units && kind === 'fill') kind = 'stacks';
    var bul = q('.dash-row-bulletins');
    var qs = /** @type {HTMLElement | null} */ (q('.dash-inbox-qs'));
    var head = /** @type {HTMLElement | null} */ (q('.dash-inbox-head') || q('.dash-recent-head'));
    var line = /** @type {HTMLElement | null} */ (q('.dash-inbox-q:not([hidden])'));
    return {
      head: head ? head.offsetHeight : 0,
      line: line ? line.offsetHeight : 0,
      kind: kind,
      inbox: inbox,
      stacks: stacks,
      open: open,
      units: units,
      upcoming: n('.dash-coming-card'),
      hasReturn: !!q('.dash-inbox-return'),
      qn: qs ? Number(qs.getAttribute('data-n')) || 0 : 0,
      qs: qs,
      recent: n('.dash-recent-list:not(.dash-coming-list) .dash-recent-row'),
      coming: n('.dash-coming-list .dash-recent-row'),
      hint: !!q('.dash-recent-hint'),
      bul: !bul ? 'none' : q('[data-bul="empty"]') ? 'strip' : bul.clientWidth < NOTES_FROM ? 'rows' : 'notes',
      left: /** @type {HTMLElement | null} */ (q('.dash-row-left')),
    };
  }

  /** Which question lines and "more" link show.
   * @param {HTMLElement | null} qs @param {number} lines @param {number} qn */
  function _questions(qs, lines, qn) {
    if (!qs) return;
    qs.querySelectorAll('[data-q-line]').forEach(function (el) {
      _show(el, Number(el.getAttribute('data-q-line')) <= lines);
    });
    qs.querySelectorAll('[data-q-more]').forEach(function (el) {
      var on = Number(el.getAttribute('data-q-more')) === lines;
      // With every question shown there is nothing more to say.
      _show(el, on && qn > lines);
    });
  }

  /** The stacks' size and the cards that show: the plan written to the page.
   * @param {ReturnType<typeof _facts>} f @param {any} ip the inbox's plan */
  function _writeStacks(f, ip) {
    var st = f.stacks;
    if (!st) return;
    st.style.setProperty('--dash-inbox-sh', ip.pageH + 'px');
    st.style.setProperty('--dash-gap', ip.gap + 'px');
    st.style.setProperty('--dash-w', ip.cardW + 'px');
    st.querySelectorAll('.dash-coming-card').forEach(function (el, i) {
      _show(el, i < ip.ghosts);
    });
    _show(st.querySelector('.dash-coming'), ip.ghosts > 0);
    var cards = /** @type {HTMLElement | null} */ (st.querySelector('.dash-inbox-stacks-cards'));
    var rowEl = st.querySelector('#dash-inbox-stacks-row');
    if (rowEl) rowEl.classList.remove('is-more');
    _moreStacks(st, cards);
    // The stacks' own sizing (dash-inbox-stacks.js) can settle after this: check again when the cards change size.
    if (cards && typeof ResizeObserver !== 'undefined') {
      if (_cardsWatch) _cardsWatch.disconnect();
      var c = cards;
      var s = st;
      _cardsWatch = new ResizeObserver(function () {
        _moreStacks(s, c);
      });
      _cardsWatch.observe(c);
      c.querySelectorAll('.dash-inbox-stack-group').forEach(function (g) {
        if (_cardsWatch) _cardsWatch.observe(g);
      });
    }
  }

  /** @type {ResizeObserver | null} */
  var _cardsWatch = null;

  /** "+ N More" in the Inbox's head: the stacks below the first row, which the row hides.
   * @param {HTMLElement} st the stacks @param {HTMLElement | null} cards */
  function _moreStacks(st, cards) {
    var tile = /** @type {HTMLElement | null} */ (st.closest('.dash-inbox'));
    if (!tile) return;
    var head = /** @type {HTMLElement | null} */ (tile.querySelector('.dash-inbox-head'));
    if (!head) return;
    // What the tile shows ends at its own foot, less its 16 px padding. A card that does not
    // fit whole above it is hidden, never shown cut; the stacks among them are the count.
    var foot = tile.getBoundingClientRect().bottom - 16;
    var hidden = 0;
    if (cards)
      cards.querySelectorAll('.dash-inbox-stack-group, .dash-inbox-return, .dash-coming-card').forEach(function (el) {
        var g = /** @type {HTMLElement} */ (el);
        var cut = g.getBoundingClientRect().bottom > foot + 6; // hidden or not, a card has its place
        g.style.visibility = cut ? 'hidden' : '';
        if (cut && g.classList.contains('dash-inbox-stack-group')) hidden++;
      });
    var el = /** @type {HTMLElement | null} */ (head.querySelector('.dash-inbox-more'));
    if (!hidden) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('a');
      el.className = 'dash-inbox-more';
      el.setAttribute('role', 'link');
      el.setAttribute('tabindex', '0');
      var cid = typeof getActiveCourse === 'function' ? getActiveCourse() : '';
      el.setAttribute('data-href', '/assignments?course=' + encodeURIComponent(cid || '') + '&show=tograde');
      var title = head.querySelector('.dash-inbox-switch, .seg, [role="tablist"]');
      if (title && title.nextSibling) head.insertBefore(el, title.nextSibling);
      else head.appendChild(el);
    }
    if (el.textContent !== '+ ' + hidden + ' More') el.textContent = '+ ' + hidden + ' More'; // unchanged: no redraw
    el.setAttribute('aria-label', hidden + ' more to grade: open To Grade on Assignments');
  }

  /** Recent Assessments: as many rows as the tile has room for.
   * @param {HTMLElement} row @param {number} shown */
  function _writeRecent(row, shown) {
    row.querySelectorAll('.dash-recent-list:not(.dash-coming-list) .dash-recent-row').forEach(function (el, i) {
      _show(el, i < shown);
    });
  }

  /** The inbox tile's inside width.
   * @param {HTMLElement | null} inbox */
  function _innerW(inbox) {
    var body = inbox && inbox.querySelector('.dash-inbox-body');
    return body ? body.clientWidth : 0;
  }

  /** Whether the notes' words are set a little larger: Windows draws a pixel smaller than a Mac at the same size.
   * @returns {boolean} */
  function _windows() {
    var n = typeof navigator !== 'undefined' ? navigator : null;
    return !!n && /Win/.test(String(n.platform || '') + ' ' + String(n.userAgent || ''));
  }

  /** Bulletins notes: columns of at least 240 px, as many as fit, as tall as the tile leaves; the rest go behind "+ N More".
   * @param {HTMLElement} row @param {number} bulH the tile's slot height */
  function _fitNotes(row, bulH) {
    var F = _F();
    var tile = /** @type {HTMLElement | null} */ (row.querySelector('.dash-bulletins-tile[data-bul="notes"]'));
    if (!tile) return;
    // Under 580 px across the tile stays in rows (dash-bulletins.css).
    if (tile.clientWidth < NOTES_FROM) return tile.classList.remove('is-fit');
    tile.classList.add('is-notes', 'is-fit');
    var ol = /** @type {HTMLElement | null} */ (tile.querySelector('.dash-bulletins-rows'));
    if (!ol) return;
    var BW = tile.clientWidth - 42;
    var cols = F.noteColumns(BW);
    var notes = /** @type {HTMLElement[]} */ (Array.prototype.slice.call(ol.querySelectorAll('.dash-bulletins-row')));
    var shown = Math.min(notes.length, cols);
    var noteH = F.g4(Math.min(bulH - 76, F.K.NOTE_MAX));
    // With room to spare the blank note is one more column: every note and Write a Bulletin
    // share the row in equal parts, up to 420 px each, so the blank is never a wide empty box.
    var room0 = notes.length < cols;
    var parts = room0 ? notes.length + 1 : cols;
    var w = Math.min(420, Math.trunc(((BW - (parts - 1) * 16) / parts) * 100) / 100);
    notes.forEach(function (el, i) {
      if (i < shown) el.style.removeProperty('display');
      else el.style.setProperty('display', 'none', 'important');
    });
    var blank = /** @type {HTMLElement | null} */ (ol.querySelector('.dash-bulletins-blank'));
    var room = shown < cols;
    if (blank) {
      if (room) blank.style.removeProperty('display');
      else blank.style.setProperty('display', 'none', 'important');
    }
    ol.style.setProperty(
      'grid-template-columns',
      room ? 'repeat(' + (shown + 1) + ', ' + w + 'px)' : 'repeat(' + shown + ', minmax(0, 1fr))',
      'important',
    );
    ol.style.setProperty('--dbn-font', _windows() ? '15px' : '14px');
    noteH = DashNotesNeed.grow(ol, notes, shown, noteH, F.g4(bulH - 76)); // a long message grows into spare room
    var lines = Math.max(1, Math.trunc((noteH - 24 - 16 - 16) / 20));
    ol.style.setProperty('--dbn-h', Math.max(noteH, 0) + 'px');
    ol.style.setProperty('--dbn-lines', String(lines));
    ol.style.setProperty('--dbn-lines-rem', String(Math.max(1, lines - 1)));
    var more = tile.querySelector('.dash-bulletins-more');
    if (more) {
      more.textContent = notes.length > cols ? '+ ' + (notes.length - cols) + ' More' : '';
      _show(more, notes.length > cols);
    }
  }

  /** Where the tiles stack: the CSS gives every height, the tiles' insides are fitted to them.
   * @param {HTMLElement} row @param {ReturnType<typeof _facts>} f */
  function _fitStacked(row, f) {
    var F = _F();
    var slot = /** @type {HTMLElement | null} */ (row.querySelector('.dash-row-inbox'));
    var share = slot ? slot.clientHeight : 0;
    if (f.kind === 'recent') return _writeRecent(row, F.recentRows(share, f.recent, f.coming, f.hint, f.head));
    if (f.kind === 'stacks') {
      var ip = F.inboxPlan({
        share: share,
        IW: _innerW(f.inbox),
        units: f.units,
        upcoming: f.upcoming,
        qn: f.qn,
        hasReturn: f.hasReturn,
        head: f.head,
        line: f.line,
      });
      _questions(f.qs, ip.lines, f.qn);
      _writeStacks(f, ip);
    } else _questions(f.qs, F.questionLines(share - 128, f.qn, f.line), f.qn);
  }

  /** @param {HTMLElement} row @param {ReturnType<typeof _facts>} f @param {number} winH */
  function _fitWide(row, f, winH) {
    var F = _F();
    var screenH = F.screenHeight(winH, _top(row));
    var p = F.plan({
      screenH: screenH,
      compNat: _compNatural(row),
      bul: f.bul,
      kind: f.kind,
      IW: _innerW(f.inbox),
      units: f.units,
      upcoming: f.upcoming,
      qn: f.qn,
      hasReturn: f.hasReturn,
      recent: f.recent,
      coming: f.coming,
      hint: f.hint,
      head: f.head,
      line: f.line,
    });
    _rowH = p.rowH;
    row.style.setProperty('--dash-row-h', p.rowH + 'px');
    // The one-line Inbox's rows are the CSS's: 64 px, or its usual share while the targets show.
    if (f.left)
      f.left.style.gridTemplateRows = f.bul === 'none' || f.kind === 'quiet' ? '' : p.slotH + 'px minmax(0, 1fr)';
    if (f.bul === 'notes') _fitNotes(row, p.bulH);
    else if (f.bul === 'rows') {
      var t = row.querySelector('.dash-bulletins-tile.is-fit');
      if (t) t.classList.remove('is-fit');
    }
    if (p.inbox) {
      _questions(f.qs, p.inbox.lines, f.qn);
      _writeStacks(f, p.inbox);
    } else if (f.kind === 'recent') _writeRecent(row, p.recentShown);
    else _questions(f.qs, F.questionLines(p.slotH - 128, f.qn, f.line), f.qn);
  }

  /** Re-fits the row when its width changes (the sidebar, a zoom): the window's own resize is page-dashboard's.
   * @param {HTMLElement} row */
  function _observe(row) {
    if (typeof ResizeObserver === 'undefined') return;
    if (_watch) _watch.disconnect();
    _watched = row;
    _watchW = row.clientWidth;
    _watch = new ResizeObserver(function () {
      var w = row.clientWidth;
      if (Math.abs(w - _watchW) < 1) return;
      _watchW = w;
      apply();
    });
    _watch.observe(row);
  }

  /** Fits the row on the page. Returns its height, or null with no row.
   * @returns {number | null} */
  function apply() {
    var row = /** @type {HTMLElement | null} */ (document.querySelector('.dash-row'));
    if (!row || !_F()) return null;
    var stacked = _stacked(row);
    if (stacked === null) return null;
    var f = _facts(row);
    if (stacked) {
      row.style.removeProperty('--dash-row-h');
      if (f.left) f.left.style.gridTemplateRows = '';
      _fitStacked(row, f);
      _rowH = null;
    } else _fitWide(row, f, window.innerHeight);
    if (_watched !== row) _observe(row);
    return _rowH;
  }

  // Web fonts change what a tile needs: fit again once they are in.
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready)
    document.fonts.ready.then(function () {
      apply();
    });

  return {
    apply: apply,
    assessedThisTerm: assessedThisTerm,
    last: function () {
      return _rowH;
    },
  };
})();

window.DashRowSize = DashRowSize; // bridge until the classic files that read it import it
