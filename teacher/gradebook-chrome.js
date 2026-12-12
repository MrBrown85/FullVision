// @ts-check
/* gradebook-chrome.js — the Gradebook grid's chrome: row and column hover, scroll sync,
   header height, slanted headers. Moved from teacher/page-gradebook.js on 2026-11-12. */
import { StudentOutlook } from './student-outlook.js';
import { getRubricAssessmentScore } from '../shared/calc.js';
import { getViewPref } from '../shared/data-term-ratings.js';

export const GradebookChrome = (function () {
  'use strict';

  /* ── 4-quadrant grid: row hover sync between Q3 and Q4 ───── */
  function initGridHoverSync() {
    var data = /** @type {HTMLElement} */ (document.getElementById('gb-data')); // null is checked on the line below
    var rowheads = /** @type {HTMLElement} */ (document.getElementById('gb-rowheads')); // null is checked on the line below
    if (!data || !rowheads) return;
    // A student's row lights up their name, and their name the row. The
    // two panes listen, not each row, so a row drawn again on its own
    // (page-gradebook.js, _redrawStudent) keeps it. Class Average lights nothing.
    var ROW = 'tr:not(.gb-stats-row)';
    var NAME = '.gb-grid-rowhead:not(.gb-grid-rowhead-stats)';
    /** @type {Element | null} */
    var lit = null;
    /**
     * @param {HTMLElement} pane
     * @param {string} sel
     * @param {HTMLElement} other
     * @param {string} otherSel
     */
    function hover(pane, sel, other, otherSel) {
      /** @type {Element | null} */
      var at = null;
      pane.addEventListener('mouseover', function (e) {
        var el = /** @type {HTMLElement} */ (e.target).closest
          ? /** @type {HTMLElement} */ (e.target).closest(sel)
          : null;
        if (el === at) return;
        at = el;
        var i =
          el && pane.contains(el)
            ? Array.prototype.indexOf.call(/** @type {ParentNode} */ (el.parentNode).children, el)
            : -1;
        if (lit) lit.classList.remove('gb-row-hover');
        lit = i >= 0 ? other.querySelectorAll(otherSel)[i] || null : null;
        if (lit) lit.classList.add('gb-row-hover');
      });
      pane.addEventListener('mouseleave', function () {
        if (lit) lit.classList.remove('gb-row-hover');
        lit = at = null;
      });
    }
    hover(data, ROW, rowheads, NAME);
    hover(rowheads, NAME, data, ROW);

    // Hover a Q4 cell → highlight its column too, header and all, so a
    // score reads against both its student and its assignment.
    data.addEventListener('mouseover', function (e) {
      var td = /** @type {HTMLElement} */ (e.target).closest
        ? /** @type {HTMLElement} */ (e.target).closest('td')
        : null;
      var idx = td && data.contains(td) ? td.cellIndex : -1;
      if (idx === _hoveredColIdx) return;
      hideColTooltip();
      if (idx < 0) return;
      _hoveredColIdx = idx;
      showColTooltip(_colHeadAt(idx), idx);
    });
    data.addEventListener('mouseleave', hideColTooltip);
  }

  /* A column's header: the slanted heading (Scores) or the competency code
     under its assessment (Competencies). */
  /** @param {number} idx
   * @returns {Element | null} */
  function _colHeadAt(idx) {
    return document.querySelectorAll('#gb-colheads .gb-grid-colhead, #gb-colheads .gb-grid-tag-header')[idx] || null;
  }

  /* ── 4-quadrant grid scroll sync ─────────────────────────── */
  /** @type {{ el: HTMLElement, fn: () => void, resize: () => void, win: Window } | null} */
  var _gridScrollHandler = null;
  function initGridScrollSync() {
    // Remove previous listener to prevent stacking
    if (_gridScrollHandler && _gridScrollHandler.el) {
      _gridScrollHandler.el.removeEventListener('scroll', _gridScrollHandler.fn);
      _gridScrollHandler.win.removeEventListener('resize', _gridScrollHandler.resize);
    }
    var data = /** @type {HTMLElement} */ (document.getElementById('gb-data')); // null is checked below
    var colheads = document.getElementById('gb-colheads');
    var colheadsInner = /** @type {HTMLElement | null} */ (
      colheads && colheads.querySelector('.gb-grid-colheads-inner')
    );
    var rowheads = /** @type {HTMLElement} */ (document.getElementById('gb-rowheads')); // null is checked below
    if (!data || !colheads || !rowheads) return;
    // A scroll only moves the headers and the names along: it reads no layout.
    var fn = function () {
      if (colheadsInner) colheadsInner.style.transform = 'translateX(-' + data.scrollLeft + 'px)';
      rowheads.scrollTop = data.scrollTop;
    };
    // The data area's horizontal scrollbar shortens its view; the names
    // get the same room at the bottom so the last rows still line up.
    // Worked out after a draw and when the window is resized, in the frame
    // that lays the page out anyway.
    var pad = 0;
    var waiting = false;
    var fit = function () {
      waiting = false;
      if (!data.isConnected) return;
      var gap = data.scrollHeight - data.clientHeight - (rowheads.scrollHeight - rowheads.clientHeight);
      if (gap && pad + gap >= 0) {
        pad += gap;
        rowheads.style.setProperty('--gb-hscroll', pad + 'px');
        rowheads.scrollTop = data.scrollTop;
      }
    };
    var resize = function () {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(fit);
    };
    resize();
    var win = data.ownerDocument.defaultView || window;
    win.addEventListener('resize', resize);
    data.addEventListener('scroll', fn, { passive: true });
    // A name that takes the focus (Tab, or ← from a score) scrolls the
    // names' column into view; the scores follow so the rows stay in line.
    rowheads.addEventListener(
      'scroll',
      function () {
        if (Math.abs(rowheads.scrollTop - data.scrollTop) > 1) data.scrollTop = rowheads.scrollTop;
      },
      { passive: true },
    );
    _gridScrollHandler = { el: data, fn: fn, resize: resize, win: win };
  }

  /* Put the data area back at a saved position and line the headers up with
     it now, not on the next scroll event. */
  /** @param {GbcPos} pos */
  function restoreGridScroll(pos) {
    var data = document.getElementById('gb-data');
    if (!data) return;
    data.scrollTop = pos.top;
    data.scrollLeft = pos.left;
    if (_gridScrollHandler) _gridScrollHandler.fn();
  }

  /* ── Header row height (Scores view) ─────────────────────── */
  /* The slanted header's height: the one the teacher dragged to (saved), or just tall enough
     for the longest title, up to 170px; 120px in a short window (gradebook.css, max-height:
     700px), where 40px is a student. A longer title ends in "…" and shows whole on hover. */
  function _headerHeightPref() {
    return parseInt(getViewPref('gb_headerHeight') || '0', 10) || 0;
  }
  var _savedHeaderHeight = _headerHeightPref();
  var _headMax = () => (typeof matchMedia === 'function' && matchMedia('(max-height: 700px)').matches ? 120 : 170);
  var _headerHeight = _savedHeaderHeight || _headMax();

  /** @type {CanvasRenderingContext2D | null} */
  var _measureCtx = null;
  // The titles' two fonts, read once from the first titles drawn.
  /** @type {{ name: string, meta: string } | null} */
  var _titleFonts = null;
  /** @type {GbcTitle[]} */ var _titles = [];
  var _unsized = false; // the last draw's titles still wait for their height
  /** @param {GbcTitle[]} titles
   * @returns {number} */
  function _fittedHeaderHeight(titles) {
    var widest = 0;
    if (!_measureCtx) _measureCtx = document.createElement('canvas').getContext('2d');
    const ctx = _measureCtx;
    const fonts = _titleFonts;
    // Nothing to measure with: the same 100 a draw with no titles gets.
    if (!ctx || !fonts) return 100;
    // Each title's own width in its font (the box it sits in is cut to the
    // header, so the page can't tell how long the words are).
    titles.forEach(function (t) {
      ctx.font = fonts.name;
      widest = Math.max(widest, ctx.measureText(t.name).width);
      ctx.font = fonts.meta;
      widest = Math.max(widest, ctx.measureText(t.meta).width);
    });
    // A title runs at 45°: its length is the height × √2 less the 40px the
    // label starts in (gradebook.css), plus a little air.
    return Math.max(100, Math.min(_headMax(), Math.ceil((widest + 48) / Math.SQRT2)));
  }

  /* The header's height for a draw whose titles are `titles` ({ name,
     meta }: the two lines' text), worked out before the draw is written, so
     the page writes it with the HTML and never measures the table. Null on
     the first draw with titles, whose fonts are not known yet:
     initHeaderResize sets it once that draw is on the page. */
  /**
   * @param {GbcTitle[]} titles
   * @returns {number | null}
   */
  function headerHeight(titles) {
    // After signing in, the saved height arrives after this file loads.
    _savedHeaderHeight = _headerHeightPref();
    _titles = titles;
    _unsized = !_savedHeaderHeight && titles.length > 0 && !_titleFonts;
    if (_unsized) return null;
    _headerHeight = _savedHeaderHeight || (titles.length ? _fittedHeaderHeight(titles) : 100);
    return _headerHeight;
  }

  function initHeaderResize() {
    var colheads = document.getElementById('gb-colheads');
    if (!colheads) return;
    // The drag handle at the bottom of the headers (drawn with them).
    var handle = /** @type {HTMLElement | null} */ (colheads.querySelector('.gb-header-resize-handle'));
    if (!handle) {
      handle = document.createElement('div');
      handle.className = 'gb-header-resize-handle';
      colheads.appendChild(handle);
    }
    handle.addEventListener('mousedown', function (e) {
      e.preventDefault();
      var startY = /** @type {MouseEvent} */ (e).clientY;
      var startH = _headerHeight;
      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';

      /** @param {MouseEvent} ev */
      function onMove(ev) {
        _headerHeight = Math.max(80, Math.min(400, startH + ev.clientY - startY));
        applyHeaderHeight();
      }
      function onUp() {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        _savedHeaderHeight = _headerHeight;
        saveViewPref('gb_headerHeight', _headerHeight);
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
    if (!_unsized) return;
    // The first draw with titles: their fonts, as gradebook.css sets them.
    /** @param {Element} el
     * @returns {string} */
    var font = function (el) {
      var cs = getComputedStyle(el);
      return cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    };
    var name = colheads.querySelector('.gb-scores-assess-name');
    var meta = colheads.querySelector('.gb-scores-assess-meta');
    if (!name || !meta) return;
    _titleFonts = { name: font(name), meta: font(meta) };
    _unsized = false;
    _headerHeight = _fittedHeaderHeight(_titles);
    applyHeaderHeight();
  }

  function applyHeaderHeight() {
    var container = document.getElementById('gb-colheads');
    // The tilted label's length, and the room the data area keeps for the
    // last labels, are derived from this in gradebook.css.
    var grid = /** @type {HTMLElement | null} */ (container && container.closest('.gb-grid'));
    if (grid) grid.style.setProperty('--gb-head-h', _headerHeight + 'px');
    var colheads = /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#gb-colheads .gb-grid-colhead'));
    colheads.forEach(function (el) {
      el.style.height = _headerHeight + 'px';
    });
  }

  /* ── The selected cell ─────────────────────────────────── */
  /* The selected cell comes into view in the next frame, when the page is
     laid out anyway, and only if it is out of the grid's view or the
     window's: scrolling at once laid the page out again after each draw. */
  /** @type {HTMLElement | null} */
  var _scrollCell = null;
  /** @param {HTMLElement} td */
  function scrollToCell(td) {
    var waiting = _scrollCell;
    _scrollCell = td;
    if (waiting) return;
    requestAnimationFrame(function () {
      var cell = _scrollCell;
      var grid = /** @type {HTMLElement} */ (document.getElementById('gb-data')); // read only when g is set, and g is null without it
      _scrollCell = null;
      if (!cell || !cell.isConnected) return;
      var r = cell.getBoundingClientRect();
      var g = grid && grid.contains(cell) ? grid.getBoundingClientRect() : null;
      var top = g ? Math.max(0, g.top + grid.clientTop) : 0;
      var left = g ? Math.max(0, g.left + grid.clientLeft) : 0;
      var bottom = Math.min(window.innerHeight, g ? g.top + grid.clientTop + grid.clientHeight : Infinity);
      var right = Math.min(window.innerWidth, g ? g.left + grid.clientLeft + grid.clientWidth : Infinity);
      if (r.top < top || r.left < left || r.bottom > bottom || r.right > right)
        cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  /* ── Column hover with 45-degree skew-aware hit-testing ── */
  var _hoveredColIdx = -1;

  /* The slanted header column under a point: { idx, el }, or null. Each
     title leans over the columns to its right, so the box under the pointer
     is often a different column; this follows the slant instead, the same
     band the hover highlights. */
  /**
   * @param {number} clientX
   * @param {number} clientY
   * @returns {{ idx: number, el: Element } | null}
   */
  function _slantedColAt(clientX, clientY) {
    var inner = document.querySelector('#gb-colheads .gb-grid-colheads-inner');
    if (!inner) return null;
    var cols = inner.querySelectorAll('.gb-grid-colhead');
    if (!cols.length) return null;
    var innerRect = inner.getBoundingClientRect();
    var colW = cols[0].getBoundingClientRect().width;
    // innerRect.left already accounts for scroll — no scrollLeft needed
    var mouseX = clientX - innerRect.left;
    var mouseY = clientY - innerRect.top;
    // Skew correction: skewX(-45deg) with transform-origin:bottom-right
    // shifts fill RIGHT as you go up. At height h from bottom, column i's
    // fill spans [i*colW + h, (i+1)*colW + h]. To find column index:
    var hFromBottom = innerRect.height - mouseY;
    var idx = Math.floor((mouseX - hFromBottom) / colW);
    if (idx < 0 || idx >= cols.length) return null;
    return { idx: idx, el: cols[idx] };
  }

  /** @param {Element | null} target
   * @returns {boolean} */
  function _inSlantedHeads(target) {
    return !!(
      target &&
      target.closest &&
      target.closest('#gb-colheads .gb-grid-colheads-inner:not(.gb-grid-colheads-comp)')
    );
  }

  function initColHoverTooltip() {
    var colheads = document.getElementById('gb-colheads');
    if (!colheads) return;
    // Use mousemove for skew-aware hit-testing instead of DOM hover
    colheads.addEventListener('mousemove', function (e) {
      var hit = /** @type {{ idx: number, el: Element }} */ (
        _slantedColAt(/** @type {MouseEvent} */ (e).clientX, /** @type {MouseEvent} */ (e).clientY)
      ); // idx is -1 when hit is null, and that returns below
      var idx = hit ? hit.idx : -1;
      if (idx < 0) {
        if (_hoveredColIdx >= 0) hideColTooltip();
        return;
      }
      if (idx !== _hoveredColIdx) {
        hideColTooltip();
        _hoveredColIdx = idx;
        showColTooltip(hit.el, idx);
      }
    });
    colheads.addEventListener('mouseleave', function () {
      hideColTooltip();
    });
  }

  // The header and cells lit now, so the next column clears only them.
  /** @type {Element[]} */ var _colLit = [];
  /**
   * @param {Element | null} colEl
   * @param {number} colIdx
   */
  function showColTooltip(colEl, colIdx) {
    // Highlight the column header and its score cells; no card, so
    // nothing covers the scores below.
    if (colEl) _colLit.push(colEl);
    var table = document.querySelector('#gb-data table');
    if (table) {
      table.querySelectorAll('tbody tr').forEach(function (row) {
        if (row.children[colIdx]) _colLit.push(row.children[colIdx]);
      });
    }
    _colLit.forEach(function (el) {
      el.classList.add('gb-col-hover');
    });
  }

  function hideColTooltip() {
    _hoveredColIdx = -1;
    _colLit.forEach(function (el) {
      el.classList.remove('gb-col-hover');
    });
    _colLit = [];
  }

  /* The card on a student's name (StudentOutlook.cardHtml), built when it
     opens: under the student's row, or over it near the bottom of the
     window, so the row and its scores stay in view. Not while a menu is
     open. True when the card is showing. */
  /**
   * @param {HTMLElement} name
   * @param {string} cid
   * @returns {boolean}
   */
  function showNameTip(name, cid) {
    var gbTip = document.getElementById('gb-tooltip');
    var student = /** @type {FvStudent[]} */ (getStudents(cid)).find(function (s) {
      return s.id === name.dataset.sid;
    });
    if (!gbTip || !student || document.querySelector('.gb-ctx-menu')) return false;
    gbTip.className = 'gb-tip-student';
    // html-safe: StudentOutlook.cardHtml escapes names, titles, categories and grade text.
    gbTip.innerHTML = StudentOutlook.cardHtml(cid, student);
    gbTip.style.display = 'block';
    var rect = (name.closest('.gb-grid-rowhead') || name).getBoundingClientRect();
    var top = rect.bottom + 4;
    if (top + gbTip.offsetHeight > window.innerHeight - 8) top = rect.top - gbTip.offsetHeight - 4;
    if (top < 8) top = 8;
    if (top + gbTip.offsetHeight > window.innerHeight - 8) top = window.innerHeight - gbTip.offsetHeight - 8;
    gbTip.style.left = rect.left + 8 + 'px';
    gbTip.style.top = top + 'px';
    return true;
  }

  /* ── Sorting ─────────────────────────────────────────────── */
  /* The rows in the order `sortCol` ({ key, dir, by }) gives, or as they are. */
  /**
   * @param {string} cid
   * @param {FvStudent[]} students
   * @param {GbcSortCol | null | undefined} sortCol
   * @returns {FvStudent[]}
   */
  function sortRows(cid, students, sortCol) {
    if (!sortCol) return students;
    var key = sortCol.key;
    var dir = sortCol.dir === 'asc' ? 1 : -1;
    return students.slice().sort(function (a, b) {
      var va, vb;
      if (key === 'name') {
        var af = (a.firstName || '').toLowerCase();
        var al = (a.lastName || '').toLowerCase();
        var bf = (b.firstName || '').toLowerCase();
        var bl = (b.lastName || '').toLowerCase();
        va = sortCol.by === 'first' ? af + ' ' + al : al + ' ' + af;
        vb = sortCol.by === 'first' ? bf + ' ' + bl : bl + ' ' + bf;
        return va < vb ? -dir : va > vb ? dir : 0;
      } else if (key === 'overall' && courseGradeMode(cid) === 'letter') {
        va = (getCourseLetterData(cid, a.id) || {}).R || 0;
        vb = (getCourseLetterData(cid, b.id) || {}).R || 0;
      } else if (key === 'overall') {
        va = getOverallProficiency(cid, a.id);
        vb = getOverallProficiency(cid, b.id);
      } else if (key === 'coverage') {
        va = getCompletionPct(cid, a.id);
        vb = getCompletionPct(cid, b.id);
      } else if (key === 'grade') {
        va = (getCourseLetterData(cid, a.id) || {}).R || 0;
        vb = (getCourseLetterData(cid, b.id) || {}).R || 0;
      } else if (key.startsWith('grp-')) {
        var grpId = key.slice(4);
        va = getGroupProficiency(cid, a.id, grpId);
        vb = getGroupProficiency(cid, b.id, grpId);
      } else if (key.startsWith('sec-')) {
        var secId = key.slice(4);
        va = getSectionProficiency(cid, a.id, secId);
        vb = getSectionProficiency(cid, b.id, secId);
      } else if (key.startsWith('avg-')) {
        var aid = key.slice(4);
        var sc = /** @type {Record<string, FvScoreEntry[]>} */ (getScores(cid));
        var assess = /** @type {FvAssessment} */ (
          /** @type {FvAssessment[]} */ (getAssignedAssessments(cid)).find(function (a) {
            return a.id === aid;
          })
        );
        var tagIds = /** @type {string[]} */ (assess ? scoreTagIds(assess, cid) : []);
        /** @param {string} sid */
        var getAvg = function (sid) {
          var ss = sc[sid] || [];
          var ts = tagIds
            .map(function (tid) {
              var e = ss.find(function (e) {
                return e.assessmentId === aid && e.tagId === tid;
              });
              return e ? scoreModValue(e) : 0;
            })
            .filter(function (v) {
              return v > 0;
            });
          var rubricVal = getRubricAssessmentScore(cid, assess, ss);
          if (rubricVal !== undefined) return rubricVal || 0;
          return ts.length > 0
            ? ts.reduce(function (x, y) {
                return x + y;
              }, 0) / ts.length
            : 0;
        };
        va = getAvg(a.id);
        vb = getAvg(b.id);
      } else {
        va = getOverallProficiency(cid, a.id);
        vb = getOverallProficiency(cid, b.id);
      }
      return (va - vb) * dir;
    });
  }

  /* ── Drawing again only what changed ─────────────────── */
  /* The piece's drafts and work to grade among the students shown, counted
     again into `_drafts` and `_work` as page-gradebook.js's _countDrafts and
     _countWork count them. */
  /**
   * @param {GbcDrafts | null} _drafts
   * @param {GbcWork | null} _work
   * @param {string} cid
   * @param {FvAssessment} a
   * @param {string[]} ids
   */
  function recountPiece(_drafts, _work, cid, a, ids) {
    /** @param {Record<string, string[]>} byAid */
    var mark = function (byAid) {
      /** @type {Record<string, boolean>} */ var bySid = {};
      Object.keys(byAid).forEach(function (k) {
        byAid[k].forEach(function (s) {
          bySid[s] = true;
        });
      });
      return bySid;
    };
    if (_drafts) {
      var waiting = GraderWork.draftsIn(cid, a.id, ids);
      _drafts.total += waiting.length - (_drafts.byAid[a.id] || []).length;
      delete _drafts.byAid[a.id];
      delete _drafts.returns[a.id];
      if (waiting.length) {
        _drafts.byAid[a.id] = waiting;
        _drafts.returns[a.id] = GraderWork.draftsReturned(cid, a.id, ids);
      }
      _drafts.bySid = mark(_drafts.byAid);
    }
    if (_work) {
      var c = GraderWork.workCounts(cid, a.id, ids);
      _work.total += c.tograde - (_work.n[a.id] || 0);
      _work.n[a.id] = c.tograde;
      delete _work.byAid[a.id];
      if (c.ids.tograde.length) _work.byAid[a.id] = c.ids.tograde;
      _work.bySid = mark(_work.byAid);
    }
  }

  /**
   * @param {Element | null} old
   * @param {string} html
   * @param {Element | null} before
   */
  /* Put `html` in place of `old`, or before `before` when there is no
     `old`; '' takes `old` away. html-safe: the page hands it a part of its
     own draw (page-gradebook.js), escaped there. */
  function swapHtml(old, html, before) {
    if (old && html) old.outerHTML = html;
    else if (old) old.remove();
    // html-safe: as above, the page's own draw.
    else if (html && before) before.insertAdjacentHTML('beforebegin', html);
  }

  /* Write only the parts of draw `b` (page-gradebook.js, _build) that differ
     from `d`, the draw on the page: students' rows and names, the Class Average row, the
     toolbar. -1 when anything else differs (the columns, the rows' order),
     and nothing is written; else how many parts were. */
  /**
   * @param {GbcDraw | null} d
   * @param {GbcDraw} b
   * @returns {number}
   */
  function patch(d, b) {
    var data = document.getElementById('gb-data');
    var heads = /** @type {HTMLElement} */ (document.getElementById('gb-rowheads')); // null is checked before it is read
    var bar = document.querySelector('#main > .gb-toolbar');
    if (!d || d.cid !== b.cid || d.frame !== b.frame || d.sids.join() !== b.sids.join() || !bar) return -1;
    var n = 0;
    /**
     * @param {Element} el
     * @param {string} was
     * @param {string} now
     */
    var put = function (el, was, now) {
      if (was !== now) {
        // html-safe: `b`'s parts are page-gradebook.js's draw, escaped by its builders.
        el.outerHTML = now;
        n++;
      }
    };
    if (b.sids.length) {
      var trs = data ? data.querySelectorAll('tr') : [];
      if (!heads || trs.length !== b.rows.length + 1 || heads.children.length !== b.rows.length + 1) return -1;
      b.rows.forEach(function (row, i) {
        put(trs[i], d.rows[i], row);
        put(heads.children[i], d.rowheads[i], b.rowheads[i]);
      });
      put(trs[trs.length - 1], d.stats, b.stats);
      put(/** @type {Element} */ (heads.lastElementChild), d.statsHead, b.statsHead);
    }
    put(bar, d.toolbar, b.toolbar);
    return n;
  }

  return {
    initGridHoverSync: initGridHoverSync,
    initGridScrollSync: initGridScrollSync,
    restoreGridScroll: restoreGridScroll,
    headerHeight: headerHeight,
    scrollToCell: scrollToCell,
    initHeaderResize: initHeaderResize,
    initColHoverTooltip: initColHoverTooltip,
    _slantedColAt: _slantedColAt,
    _inSlantedHeads: _inSlantedHeads,
    showNameTip: showNameTip,
    sortRows: sortRows,
    swapHtml: swapHtml,
    patch: patch,
    recountPiece: recountPiece,
  };
})();

window.GradebookChrome = GradebookChrome; // bridge until the classic files that read it import it
