// @ts-check
/* assign-list-bulk.js — Bulk Edit's Late Work… and Dates… menus, and its way in and out.

   docs/plans/assignments-calendar-plan.md, slice A2. On the bar over the
   ticked rows (AssignList's _bulkHtml), two menus with an icon on each item:

   - Late Work…: shared/late-work.js's choices for the ticked rows it
     applies to (they take work and have a due date). Until a Day… opens a
     date field in the bar whose earliest day is the latest of their due
     dates, so no row's day falls before its own.
   - Dates…: Set Due Date (a date field in the bar), then All Dates 1 Day
     Later, 1 Week Later, 1 Day Earlier and 1 Week Earlier. All Dates moves
     each row's date assigned, due date and Until day together; other Late
     Work ('term' too) is kept. A move that takes work across a term's end
     asks first (GradeChange.datesQuestion, on GradeChange.moves).

   Dates and Late Work are written together through moveAssessmentDates
   (shared/data-assessment-dates.js), in the order the server accepts; Undo
   puts every row back the same way, dates and setting exactly. A bar's
   date field is saved only when committed (Enter, or leaving it), never
   while typing. Every change has the bar's Undo line.

   switchView(): the toolbar's Bulk Edit and Done Editing. Bulk Edit's page
   (.alv-page, data-hides-student-list) hides the student list, which keeps
   its place (teacher/student-list-keep.js); focus in it moves to Done
   Editing, and Done Editing puts focus on ⋯. */
/** @type {any} */ (window).AssignListBulk = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var ICONS = /** @type {Record<string, string>} */ (LINE_ICONS);
  var LATER = ICONS.later;
  var EARLIER = ICONS.earlier;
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
      _lateRows(cid).forEach(function (/** @type {any} */ a) {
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
          LW.CHOICES.filter(function (/** @type {any} */ c) {
            // Until End of Term only when a ticked row's due date is in a term.
            return (
              c.value !== 'term' ||
              _lateRows(cid).some(function (/** @type {any} */ a) {
                return !!LW.termEnd(cid, a);
              })
            );
          })
            .map(function (/** @type {any} */ c) {
              return _item('late', c.value, LW.icon(c), c.label);
            })
            .join(''),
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
    return late + dates + _fieldHtml(cid);
  }

  /* ── Changing ────────────────────────────────────────────── */
  /** @param {string} text @param {() => void} undo @param {string | null} focus */
  function _done(text, undo, focus) {
    _field = null;
    G.AssignList.setUndo({ text: text, undo: undo });
    G.AssignList.redraw(false, focus);
  }

  /* The ticked rows Late Work applies to: they take work and have a due date. */
  /** @param {string} cid */
  function _lateRows(cid) {
    return _pieces(cid, _ids).filter(function (/** @type {any} */ a) {
      return G.LateWork.applies(cid, a);
    });
  }

  /** @param {string} cid @param {string} value @param {string} [day] */
  function setLate(cid, value, day) {
    var ids = _lateRows(cid).map(function (/** @type {any} */ a) {
      return a.id;
    });
    var before = G.LateWork.set(cid, ids, value, day);
    var n = Object.keys(before).length;
    if (!n) {
      _field = null;
      return G.AssignList.redraw(false, 'bulk:late-menu');
    }
    // Rows it cannot apply to (nothing to send, no due date, no term) are left; the line says how many.
    var left = _ids.length - n;
    _done(
      'Set Late Work for ' +
        _plural(n) +
        (left ? '; ' + (left === 1 ? '1 left as it was' : left + ' left as they were') : '') +
        '.',
      function () {
        G.LateWork.restore(cid, before);
      },
      'bulk:late-menu',
    );
  }

  /* Each piece's three dates and Late Work as stored, for moveAssessmentDates. */
  /** @param {string} cid @param {any} a */
  function _now(cid, a) {
    var w = G.getAssessmentStudentWork(cid, a.id, true);
    return { dateAssigned: dateOf(a), dueDate: dueOf(a) || null, afterDue: w.after_due, acceptUntil: w.accept_until };
  }

  /* Moves each piece to `to[id]` through shared/data-assessment-dates.js,
     which sends the dates and Late Work in the order the server takes them.
     Signed in, a Late Work write that must follow the dates is queued a
     step later, so the page is drawn again once all are queued. */
  /** @param {string} cid @param {Record<string, any>} to */
  function _move(cid, to) {
    var all = Object.keys(to).map(function (id) {
      return G.moveAssessmentDates(cid, id, to[id]);
    });
    Promise.all(all).then(function () {
      if (G.AssignList.on()) G.AssignList.redraw(false, null);
    });
  }

  /* Puts every piece back exactly: its dates and its Late Work. */
  /** @param {string} cid @param {Record<string, any>} before */
  function _undoTo(cid, before) {
    return function () {
      _move(cid, before);
    };
  }

  /** @param {string} cid @param {string} day */
  function setDue(cid, day) {
    var pieces = _pieces(cid, _ids);
    /** @type {Record<string, any>} */
    var before = {};
    /** @type {Record<string, any>} */
    var to = {};
    pieces.forEach(function (/** @type {any} */ a) {
      before[a.id] = _now(cid, a);
      to[a.id] = { dueDate: day };
    });
    _move(cid, to);
    _done('Set Due Date for ' + _plural(pieces.length) + '.', _undoTo(cid, before), 'bulk:dates-menu');
  }

  /* Every date of the ticked rows `n` days later (or earlier): date
     assigned, due date and an Until day. Other Late Work ('term' too) is
     kept. A move that takes work across a term's end asks first. */
  /** @param {string} cid @param {number} n */
  function moveDates(cid, n) {
    var pieces = _pieces(cid, _ids);
    if (!pieces.length) return;
    /** @type {Record<string, any>} */
    var before = {};
    /** @type {Record<string, any>} */
    var to = {};
    /** @type {Record<string, string>} */
    var assigned = {};
    pieces.forEach(function (/** @type {any} */ a) {
      var now = _now(cid, a);
      before[a.id] = now;
      to[a.id] = { dateAssigned: shift(now.dateAssigned, n), dueDate: now.dueDate ? shift(now.dueDate, n) : null };
      if (now.afterDue === 'until' && now.acceptUntil) to[a.id].acceptUntil = shift(now.acceptUntil, n);
      assigned[a.id] = to[a.id].dateAssigned;
    });
    var s = SHIFTS.filter(function (x) {
      return x.days === n;
    })[0];
    function go() {
      _move(cid, to);
      _done(
        'Moved all dates ' + s.done + ' for ' + _plural(pieces.length) + '.',
        _undoTo(cid, before),
        'bulk:dates-menu',
      );
    }
    var ask = G.GradeChange.datesQuestion(cid, pieces, assigned, s.label);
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
    var after = list ? G.StudentListKeep.hide('.atb-end [data-alv-view="cards"]') : null;
    G.AssignList.setView(list);
    if (G.PageAssignments) G.PageAssignments.render();
    if (after) return after();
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
