// @ts-check
/* ── assign-calendar.js — the Assignments calendar ─────────────────────
   Every assessment as a bar from its date assigned to its due date, with
   the days late work is taken after it, a month at a time
   (docs/plans/assignments-calendar-plan.md, section B; Colin, Dec 1: "this
   is for bulk editing and visualizing for teachers when things are due").
   It shows nothing about students or their work. Behind the build flag
   assignCalendar until its last slice.

   This slice (B1) only shows: nothing is changed here yet. A click on a bar
   opens the assessment's form, as Open does in Bulk Edit.

   The way in and out is the toolbar's (assign-toolbar.js), as Bulk Edit's
   is: Calendar in the ⋯ menu, Back to List where Done Editing sits; both
   carry data-acal, which _onClick answers. PageAssignments asks on() while
   it draws and puts html() in #main (assign-form-tips.js); init adds
   listen()'s listeners. Open, the calendar hides the student list
   (assign-calendar.css, while .acal-page is on the page) and Back to List
   brings it back where it was.

   Kept on the device: whether the calendar is open (fv-assign-calendar, as
   Bulk Edit keeps fv-assign-view) and the modules hidden in each class
   (gb-assign-cal-hidden-<class>). Nothing about either goes to the
   server. */
/** @type {any} */ (window).AssignCalendar = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var VIEW_KEY = 'fv-assign-calendar';
  var HIDDEN_KEY = 'gb-assign-cal-hidden-';
  var GREY = '#8e8e93';

  var _S =
    '<svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">';
  var ICONS = {
    calendar:
      _S + '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/></svg>',
    back: _S + '<path d="M13 8H3M7 4L3 8l4 4"/></svg>',
    prev: _S + '<path d="M10 3L5 8l5 5"/></svg>',
    next: _S + '<path d="M6 3l5 5-5 5"/></svg>',
    down: _S + '<path d="M4 6l4 4 4-4"/></svg>',
    up: _S + '<path d="M4 10l4-4 4 4"/></svg>',
  };

  var _on = _read(VIEW_KEY) === '1';
  /** @type {string | null} */
  var _cid = null;
  var _month = '';
  /** @type {Record<number, boolean>} */
  var _openWeeks = {};
  /** @type {{ el: Element, top: number }[]} */
  var _listScroll = [];

  /** @param {string} key */
  function _read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  /** @param {string} key @param {string | null} value */
  function _write(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) {
      /* a private window keeps it for this page only */
    }
  }

  function on() {
    return _on && !!G.BuildFlags && G.BuildFlags.on('assignCalendar');
  }
  /** @param {boolean} open */
  function setOn(open) {
    _on = !!open;
    _write(VIEW_KEY, _on ? '1' : null);
    if (_on && G.AssignList && G.AssignList.on()) G.AssignList.setView(false);
  }

  /** @param {string} cid */
  function _today(cid) {
    return typeof G.courseToday === 'function' ? G.courseToday(cid) : new Date().toISOString().slice(0, 10);
  }

  // Another class, or the page opened again: the month holding today.
  /** @param {string} cid */
  function _forClass(cid) {
    if (cid === _cid) return;
    _cid = cid;
    _month = _today(cid).slice(0, 7);
    _openWeeks = {};
  }

  /** @param {string} cid @returns {string[]} */
  function hiddenModules(cid) {
    try {
      var v = JSON.parse(_read(HIDDEN_KEY + cid) || '[]');
      return Array.isArray(v) ? v.map(String) : [];
    } catch (e) {
      return [];
    }
  }
  /** @param {string} cid @param {string} mid */
  function toggleModule(cid, mid) {
    var hid = hiddenModules(cid);
    var i = hid.indexOf(mid);
    if (i >= 0) hid.splice(i, 1);
    else hid.push(mid);
    _write(HIDDEN_KEY + cid, hid.length ? JSON.stringify(hid) : null);
  }

  /* ── What a bar reads ──────────────────────────────────── */
  /** @param {any} a */
  function _dateOf(a) {
    return String(a.date || a.dateAssigned || a.assigned_at || a.date_assigned || '').slice(0, 10);
  }
  /** @param {any} a */
  function _dueOf(a) {
    return String(a.dueDate || a.due_date || '').slice(0, 10);
  }
  // Whether the class takes student work at all (Bulk Edit's Students Send column asks the same).
  /** @param {string} cid */
  function _takesWork(cid) {
    return (
      !!G.CmStudentPage &&
      typeof G.CmStudentPage.workSettings === 'function' &&
      G.CmStudentPage.workSettings(cid).send_work === true &&
      typeof G.getAssessmentStudentWork === 'function'
    );
  }

  /* The last day late work is taken: Infinity for Yes, Marked Late; the
     Until day; null for No, for a piece that takes nothing, and for a class
     that takes no work. */
  /** @param {string} cid @param {string} aid @param {number | null} due @param {boolean} work */
  function _close(cid, aid, due, work) {
    if (!work || due == null) return null;
    var w = G.getAssessmentStudentWork(cid, aid) || {};
    if (!w.students_send || w.students_send === 'nothing') return null;
    if (w.after_due === 'keep') return Infinity;
    if (w.after_due === 'until') return G.AssignCalendarLayout.dayOf(w.accept_until);
    return null;
  }

  /* The class's assessments as the calendar's pieces, without the hidden
     modules'. assessments: the ones the page's filters leave, as the List
     gets them (Drafts included, marked). */
  /** @param {string} cid @param {any[]} assessments */
  function pieces(cid, assessments) {
    var L = G.AssignCalendarLayout;
    var colors = {};
    (G.getModules(cid) || []).forEach(function (/** @type {any} */ m) {
      colors[m.id] = m.color || GREY;
    });
    var hid = hiddenModules(cid);
    var work = _takesWork(cid);
    return assessments
      .filter(function (a) {
        return !(a.moduleId && hid.indexOf(a.moduleId) >= 0);
      })
      .map(function (a) {
        var d = L.dayOf(_dueOf(a));
        var start = L.dayOf(_dateOf(a));
        return {
          id: a.id,
          title: a.title || '',
          draft: !!a.isDraft,
          color: (a.moduleId && colors[a.moduleId]) || GREY,
          a: start != null ? start : d,
          d: d,
          close: _close(cid, a.id, d, work),
        };
      })
      .filter(function (p) {
        return p.a != null;
      });
  }

  /** The days terms end on, with their words ('Term 1 Ends'). @param {string} cid */
  function _termEnds(cid) {
    /** @type {Record<number, string>} */
    var out = {};
    var terms = typeof G.getReportingTerms === 'function' ? G.getReportingTerms(cid) || [] : [];
    terms.forEach(function (/** @type {any} */ t, /** @type {number} */ i) {
      var n = G.AssignCalendarLayout.dayOf(t.ends_on);
      if (n != null) out[n] = (t.label || 'Term ' + (i + 1)) + ' Ends';
    });
    return out;
  }

  /** 'December 2026'. @param {string} ym */
  function monthName(ym) {
    return new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1)).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  /* ── The page ──────────────────────────────────────────── */
  // html-safe: fixed words and month names
  function _barHtml() {
    var prev = G.AssignCalendarLayout.addMonths(_month, -1);
    var next = G.AssignCalendarLayout.addMonths(_month, 1);
    return (
      '<div class="acal-top">' +
      '<button type="button" class="atb-icon-btn" data-acal="prev" data-acal-f="prev" aria-label="' +
      monthName(prev) +
      '" title="' +
      monthName(prev) +
      '">' +
      ICONS.prev +
      '</button><h2 class="acal-month" aria-live="polite">' +
      monthName(_month) +
      '</h2><button type="button" class="atb-icon-btn" data-acal="next" data-acal-f="next" aria-label="' +
      monthName(next) +
      '" title="' +
      monthName(next) +
      '">' +
      ICONS.next +
      '</button><button type="button" class="tb-action-btn tb-action-secondary" data-acal="today" data-acal-f="today">' +
      ICONS.calendar +
      'Today</button></div>'
    );
  }

  /* The foot: each module as a button that hides or shows its bars, and
     the key. Only modules some assessment is in. */
  // html-safe: module names and ids through esc; colours are rgb() of numbers
  /** @param {string} cid */
  function _footHtml(cid) {
    var used = {};
    (G.getAssessments(cid) || []).forEach(function (/** @type {any} */ a) {
      if (a && a.moduleId) used[a.moduleId] = true;
    });
    var hid = hiddenModules(cid);
    var mods = (G.getModules(cid) || [])
      .filter(function (/** @type {any} */ m) {
        return used[m.id];
      })
      .map(function (/** @type {any} */ m) {
        var off = hid.indexOf(m.id) >= 0;
        var name = G.esc(m.name || 'Untitled');
        return (
          '<button type="button" class="acal-mod' +
          (off ? ' is-hidden' : '') +
          '" data-acal="mod" data-acal-mod="' +
          G.esc(m.id) +
          '" data-acal-f="mod:' +
          G.esc(m.id) +
          '" aria-pressed="' +
          !off +
          '" title="' +
          (off ? 'Show ' : 'Hide ') +
          name +
          '"><span class="acal-sw" style="--acal-c:' +
          G.AssignCalendarDraw.tint(m.color || GREY, 1) +
          '"></span>' +
          name +
          '</button>'
        );
      })
      .join('');
    return (
      '<div class="acal-foot">' +
      (mods ? '<div class="acal-mods" role="group" aria-label="Modules">' + mods + '</div>' : '') +
      '<div class="acal-key" aria-label="Key"><span class="acal-key-item"><span class="acal-sw acal-sw-due"></span>Assigned to Due</span>' +
      '<span class="acal-key-item"><span class="acal-sw acal-sw-late"></span>Late Work</span></div></div>'
    );
  }

  /* The calendar, in #main: the form's place (formHtml, as the cards and
     the List have it), the month's bar, the six weeks and the foot. */
  // html-safe: each part builds its own (see above and assign-calendar-draw.js)
  /** @param {string} cid @param {any[]} assessments @param {string} formHtml */
  function html(cid, assessments, formHtml) {
    _forClass(cid);
    var L = G.AssignCalendarLayout;
    var grid = L.monthGrid(_month);
    var view = { grid: grid, today: L.dayOf(_today(cid)), ends: _termEnds(cid), openWeeks: _openWeeks, icons: ICONS };
    return (
      '<div class="acal-page">' +
      formHtml +
      _barHtml() +
      G.AssignCalendarDraw.gridHtml(pieces(cid, assessments), view) +
      _footHtml(cid) +
      '</div>'
    );
  }

  /* ── Events ──────────────────────────────────────────────── */
  /** @param {string} [focus] what to focus after the page is drawn again */
  function _redraw(focus) {
    if (G.PageAssignments) G.PageAssignments.render();
    var el = focus && /** @type {HTMLElement | null} */ (document.querySelector(focus));
    if (el) el.focus({ preventScroll: true });
  }

  // The student list's scroll, kept while the calendar hides it.
  function _keepListScroll() {
    _listScroll = [];
    document.querySelectorAll('#sidebar-mount, #sidebar-mount *').forEach(function (el) {
      if (el.scrollTop > 0) _listScroll.push({ el: el, top: el.scrollTop });
    });
  }
  function _restoreListScroll() {
    _listScroll.forEach(function (k) {
      if (k.el.isConnected) k.el.scrollTop = k.top;
    });
    _listScroll = [];
  }

  /** @param {HTMLElement} el */
  function _act(el) {
    var act = el.dataset.acal;
    var key = el.dataset.acalF ? '[data-acal-f="' + CSS.escape(el.dataset.acalF) + '"]' : '';
    if (act === 'open') {
      _keepListScroll();
      setOn(true);
      return _redraw('.atb-end [data-acal="close"]');
    }
    if (act === 'close') {
      setOn(false);
      _redraw('.atb-more-wrap [data-atb="more"]');
      return _restoreListScroll();
    }
    if (!_cid || !el.closest('.acal-page')) return;
    if (act === 'prev' || act === 'next' || act === 'today') {
      _month =
        act === 'today' ? _today(_cid).slice(0, 7) : G.AssignCalendarLayout.addMonths(_month, act === 'prev' ? -1 : 1);
      _openWeeks = {};
    } else if (act === 'more') {
      var ws = Number(el.dataset.acalWeek);
      _openWeeks[ws] = !_openWeeks[ws];
    } else if (act === 'mod') {
      toggleModule(_cid, el.dataset.acalMod || '');
    } else return;
    _redraw(key);
  }

  /** @param {MouseEvent} e */
  function _onClick(e) {
    var t = /** @type {HTMLElement} */ (e.target);
    var el = t && t.closest ? /** @type {HTMLElement | null} */ (t.closest('[data-acal]')) : null;
    if (el) _act(el);
  }

  /* Its listeners, on the page's document while the Assignments page is
     open (PageAssignments adds and removes them with its own). Opening the
     page again starts at the month holding today. */
  /** @param {(type: string, handler: (e: any) => void) => void} add */
  function listen(add) {
    _cid = null;
    add('click', _onClick);
  }

  return {
    ICONS: ICONS,
    on: on,
    setOn: setOn,
    listen: listen,
    html: html,
    // For tests: what the calendar reads.
    pieces: pieces,
    hiddenModules: hiddenModules,
    toggleModule: toggleModule,
    monthName: monthName,
  };
})();
