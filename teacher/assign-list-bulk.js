// @ts-check
/* assign-list-bulk.js — Bulk Edit's Late Work… and Dates… menus, and its way in and out.

   docs/plans/assignments-calendar-plan.md, slice A2. On the bar over the
   ticked rows (AssignList's _bulkHtml), two menus with an icon on each item:

   - Late Work…: shared/late-work.js's choices for every ticked row. Until a
     Day… opens a date field in the bar whose earliest day is the latest due
     date ticked, so no row's day falls before its own due date.
   - Dates…: Set Due Date (a date field in the bar, as before), then All
     Dates 1 Day Later, 1 Week Later, 1 Day Earlier and 1 Week Earlier. All
     Dates moves each row's date assigned, due date and Until day together;
     a row whose Late Work is anything else keeps it. A move that takes work
     across a term's end asks first, as Bulk Edit's Date Assigned does
     (GradeChange.moves and GradeChange.question).

   A bar's date field is saved only when the teacher commits it (Enter, or
   leaving it), never while typing. Every change has the bar's Undo line.

   switchView(): the toolbar's Bulk Edit and Done Editing. Bulk Edit hides
   the student list (teacher/assign-list-work.css), and Done Editing brings
   it back as it was (teacher/student-list-keep.js). */
/** @type {any} */ (window).AssignListBulk = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var _S =
    '<svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">';
  var LATER = _S + '<path d="M3 8h10M9 4l4 4-4 4"/></svg>';
  var EARLIER = _S + '<path d="M13 8H3M7 4L3 8l4 4"/></svg>';
  var SHIFTS = [
    { days: 1, label: 'All Dates 1 Day Later', done: '1 day later', icon: LATER },
    { days: 7, label: 'All Dates 1 Week Later', done: '1 week later', icon: LATER },
    { days: -1, label: 'All Dates 1 Day Earlier', done: '1 day earlier', icon: EARLIER },
    { days: -7, label: 'All Dates 1 Week Earlier', done: '1 week earlier', icon: EARLIER },
  ];

  /** @type {string | null} */
  var _cid = null;
  /** @type {string[]} */
  var _ids = [];
  // The bar's open date field: 'due' or 'until'.
  /** @type {string | null} */
  var _field = null;

  /** @param {any} a */
  function dateOf(a) {
    return String(a.date || a.dateAssigned || a.assigned_at || a.date_assigned || '').slice(0, 10);
  }
  /** @param {any} a */
  function dueOf(a) {
    return String(a.dueDate || a.due_date || '').slice(0, 10);
  }
  /** @param {string} day @param {number} n */
  function shift(day, n) {
    var d = new Date(day + 'T00:00:00Z');
    if (!day || isNaN(d.getTime())) return day;
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  /** @param {number} n */
  function _plural(n) {
    return n === 1 ? '1 assessment' : n + ' assessments';
  }
  /** @param {string} cid @param {string[]} ids */
  function _pieces(cid, ids) {
    var list = G.getAssessments(cid) || [];
    return ids
      .map(function (id) {
        return list.find(function (/** @type {any} */ x) {
          return x && x.id === id;
        });
      })
      .filter(Boolean);
  }

  /* ── Drawing ─────────────────────────────────────────────── */
  /** @param {string} act @param {string} value @param {string} icon @param {string} label */
  function _item(act, value, icon, label) {
    return (
      '<button type="button" role="menuitem" class="assess-menu-item" data-alv-bulk-' +
      act +
      '="' +
      value +
      '" data-alv-f="bulk:' +
      act +
      '-' +
      value +
      '">' +
      icon +
      '<span>' +
      G.esc(label) +
      '</span></button>'
    );
  }

  /** @param {string} key @param {string} icon @param {string} label @param {string} items */
  function _menu(key, icon, label, items) {
    return (
      '<span class="assess-menu-wrap alv-bulk-wrap"><button type="button" class="alv-bulk-btn" data-action="toggleCardMenu" data-alv-menu-open aria-haspopup="menu" aria-expanded="false" data-alv-f="bulk:' +
      key +
      '">' +
      icon +
      label +
      '</button><div class="assess-menu alv-late-menu" role="menu" aria-label="' +
      label.replace('…', '') +
      '" hidden>' +
      items +
      '</div></span>'
    );
  }

  /* The bar's date field, for a due date or a last day for late work. */
  /** @param {string} cid */
  function _fieldHtml(cid) {
    if (!_field) return '';
    var min = '';
    if (_field === 'until')
      _pieces(cid, _ids).forEach(function (/** @type {any} */ a) {
        if (dueOf(a) > min) min = dueOf(a);
      });
    return (
      '<label class="alv-bar-date"><span>' +
      (_field === 'due' ? 'Set Due Date' : 'Late Work Until') +
      '</span><input type="date" data-alv-bulk-day="' +
      _field +
      '" data-alv-f="bulk:day"' +
      (min ? ' min="' + min + '"' : '') +
      '></label>'
    );
  }

  /* Late Work… (in a class that takes work) and Dates…, for the ticked `ids`. */
  // html-safe: fixed labels and icons through esc; dates are YYYY-MM-DD from the class's own pieces
  /** @param {string} cid @param {string[]} ids @param {boolean} work */
  function html(cid, ids, work) {
    if (cid !== _cid) _field = null;
    _cid = cid;
    _ids = ids.slice();
    var LW = G.LateWork;
    var late = work
      ? _menu(
          'late-menu',
          LW.icon('late'),
          'Late Work…',
          LW.CHOICES.map(function (/** @type {any} */ c) {
            return _item('late', c.value, LW.icon(c), c.label);
          }).join(''),
        )
      : '';
    var dates = _menu(
      'dates-menu',
      LW.icon('calendar'),
      'Dates…',
      _item('date', 'due', LW.icon('calendar'), 'Set Due Date') +
        SHIFTS.map(function (s) {
          return _item('date', String(s.days), s.icon, s.label);
        }).join(''),
    );
    return dates + late + _fieldHtml(cid);
  }

  /* ── Changing ────────────────────────────────────────────── */
  /** @param {string} text @param {() => void} undo @param {string | null} focus */
  function _done(text, undo, focus) {
    _field = null;
    G.AssignList.setUndo({ text: text, undo: undo });
    G.AssignList.redraw(false, focus);
  }

  /** @param {string} cid @param {string} value @param {string} [day] */
  function setLate(cid, value, day) {
    var before = G.LateWork.set(cid, _ids, value, day);
    var n = Object.keys(before).length;
    if (!n) return G.AssignList.redraw(false, 'bulk:late-menu');
    _done(
      'Set Late Work for ' + _plural(n) + '.',
      function () {
        G.LateWork.restore(cid, before);
      },
      'bulk:late-menu',
    );
  }

  /** @param {string} cid @param {string} day */
  function setDue(cid, day) {
    var ids = _ids.slice();
    var before = G.AssignList.setField(cid, ids, 'due', day);
    _done(
      'Set Due Date for ' + _plural(ids.length) + '.',
      function () {
        Object.keys(before).forEach(function (id) {
          G.AssignList.setField(cid, [id], 'due', before[id]);
        });
      },
      'bulk:dates-menu',
    );
  }

  /* Every date of the ticked rows `n` days later (or earlier): date
     assigned, due date and an Until day. Late Work is written before the
     due date when moving later and after it when moving earlier, so a last
     day is never before its due date on the way (shared/data-work-until.js). */
  /** @param {string} cid @param {Record<string, { date: string, due: string, until: string }>} to @param {boolean} later */
  function _writeDates(cid, to, later) {
    function late() {
      Object.keys(to).forEach(function (id) {
        if (to[id].until) G.LateWork.set(cid, [id], 'until', to[id].until);
      });
    }
    if (later) late();
    var list = G.getAssessments(cid);
    list.forEach(function (/** @type {any} */ a) {
      var t = a && to[a.id];
      if (!t) return;
      a.date = t.date;
      a.dateAssigned = t.date;
      a.dueDate = t.due || undefined;
    });
    G.saveAssessments(cid, list);
    if (!later) late();
  }

  /** @param {string} cid @param {number} n */
  function moveDates(cid, n) {
    var pieces = _pieces(cid, _ids);
    if (!pieces.length) return;
    /** @type {Record<string, { date: string, due: string, until: string }>} */
    var from = {};
    /** @type {Record<string, { date: string, due: string, until: string }>} */
    var to = {};
    pieces.forEach(function (/** @type {any} */ a) {
      var until = G.LateWork.untilDay(cid, a.id);
      from[a.id] = { date: dateOf(a), due: dueOf(a), until: until };
      to[a.id] = { date: shift(dateOf(a), n), due: shift(dueOf(a), n), until: until ? shift(until, n) : '' };
    });
    var s = SHIFTS.filter(function (x) {
      return x.days === n;
    })[0];
    function go() {
      _writeDates(cid, to, n > 0);
      _done(
        'Moved all dates ' + s.done + ' for ' + _plural(pieces.length) + '.',
        function () {
          _writeDates(cid, from, n < 0);
        },
        'bulk:dates-menu',
      );
    }
    var hit = pieces.filter(function (/** @type {any} */ a) {
      return G.GradeChange.moves(cid, a, 'date', to[a.id].date);
    });
    var ask = hit.length ? G.GradeChange.question(cid, [hit[0]], 'date', to[hit[0].id].date, true) : null;
    if (!ask || typeof G.showConfirm !== 'function') return go();
    G.AssignList.redraw(false, 'bulk:dates-menu');
    G.showConfirm(ask.title, ask.message, ask.ok, 'primary', go);
  }

  /* A bar date field committed: saved when it holds a whole day. */
  /** @param {HTMLInputElement} el @param {string | null} focus */
  function _commit(el, focus) {
    var cid = _cid;
    var kind = el.dataset.alvBulkDay;
    var min = el.getAttribute('min') || '';
    if (!cid || !G.LateWork.validUntil(el.value, min)) {
      _field = null;
      return G.AssignList.redraw(false, focus);
    }
    if (kind === 'due') setDue(cid, el.value);
    else setLate(cid, 'until', el.value);
  }

  /* ── Events ──────────────────────────────────────────────── */
  /** @param {MouseEvent} e */
  function _onClick(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    if (!t.closest || !t.closest('.alv-page') || !_cid) return;
    var cid = _cid;
    var open = /** @type {HTMLElement | null} */ (t.closest('[data-alv-menu-open]'));
    var menu = open && /** @type {HTMLElement | null} */ (open.nextElementSibling);
    if (open && menu && !menu.hidden) return G.AssignListWork.place(open, menu);
    var late = /** @type {HTMLElement | null} */ (t.closest('[data-alv-bulk-late]'));
    var date = /** @type {HTMLElement | null} */ (t.closest('[data-alv-bulk-date]'));
    if (late) {
      var v = late.dataset.alvBulkLate || '';
      if (v !== 'until') return setLate(cid, v);
      _field = 'until';
      G.AssignList.redraw(false, 'bulk:day');
    } else if (date) {
      var d = date.dataset.alvBulkDate || '';
      if (d !== 'due') return moveDates(cid, Number(d));
      _field = 'due';
      G.AssignList.redraw(false, 'bulk:day');
    }
  }

  /** @param {KeyboardEvent} e */
  function _onKeydown(e) {
    var el = /** @type {HTMLInputElement} */ (e.target);
    if (!el || !el.dataset || !el.dataset.alvBulkDay || (e.key !== 'Enter' && e.key !== 'Escape')) return;
    e.preventDefault();
    var back = el.dataset.alvBulkDay === 'due' ? 'bulk:dates-menu' : 'bulk:late-menu';
    if (e.key === 'Enter') return _commit(el, back);
    _field = null;
    G.AssignList.redraw(false, back);
  }

  /* Leaving the field commits it, a moment later and only while it is
     still there (a draw also takes focus away). */
  /** @param {FocusEvent} e */
  function _onFocusOut(e) {
    var el = /** @type {HTMLInputElement} */ (e.target);
    if (!el || !el.dataset || !el.dataset.alvBulkDay) return;
    setTimeout(function () {
      if (!el.isConnected || !_field || document.activeElement === el) return;
      var to = /** @type {HTMLElement | null} */ (document.activeElement);
      _commit(el, (to && to.dataset && to.dataset.alvF) || null);
    }, 0);
  }

  /* Bulk Edit (list) or Done Editing: the student list hidden while it is
     open, and back as it was after. */
  /** @param {boolean} list */
  function switchView(list) {
    if (list === G.AssignList.on()) return;
    var after = list ? G.StudentListKeep.keep('.atb-end [data-alv-view="cards"]') : null;
    G.AssignList.setView(list);
    if (G.PageAssignments) G.PageAssignments.render();
    if (after) return after();
    G.StudentListKeep.restore();
    var more = /** @type {HTMLElement | null} */ (document.querySelector('.atb-more-wrap [data-atb="more"]'));
    if (more) more.focus({ preventScroll: true });
  }

  /** @param {(type: string, handler: (e: any) => void, options?: boolean) => void} add */
  function listen(add) {
    add('click', _onClick);
    add('keydown', _onKeydown);
    add('focusout', _onFocusOut);
  }

  return {
    html: html,
    listen: listen,
    switchView: switchView,
    // For tests: what the menus write.
    setLate: setLate,
    setDue: setDue,
    moveDates: moveDates,
    shift: shift,
  };
})();
