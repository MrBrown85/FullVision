// @ts-check
/* ── assign-calendar.js — the Assignments calendar ─────────────────────
   Every assessment as a bar from its date assigned to its due date, with
   the days late work is taken after it, a month at a time
   (docs/plans/assignments-calendar-plan.md, section B; Colin, Dec 1: "this
   is for bulk editing and visualizing for teachers when things are due").
   It shows nothing about students or their work. On for every teacher
   since B4 (the build flag assignCalendar is retired).

   This slice (B1) only shows: nothing is changed here yet. A click on a bar
   opens the assessment's form, as Open does in Bulk Edit.

   The way in and out is the toolbar's (assign-toolbar.js), as Bulk Edit's
   is: Calendar in the ⋯ menu, Back to List where Done Editing sits; both
   carry data-acal, which _onClick answers. PageAssignments asks on() while
   it draws and puts html() in #main (assign-form-tips.js); init adds
   listen()'s listeners. Open, the calendar takes the student list's room
   (data-hides-student-list, teacher/student-list-keep.css, as Bulk Edit
   does) and Back to List gives it back as it was.

   Kept on the device: whether the calendar is open (fv-assign-calendar, as
   Bulk Edit keeps fv-assign-view) and the modules hidden in each class
   (gb-assign-cal-hidden-<class>). Nothing about either goes to the
   server. */
/** @type {any} */ (window).AssignCalendar = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var VIEW_KEY = 'fv-assign-calendar';
  var HIDDEN_KEY = 'gb-assign-cal-hidden-';

  /* The calendar's icons, all LINE_ICONS (shared/constants.js and
     shared/line-icons-more.js), read when drawn. */
  var ICONS = /** @type {Record<string, string>} */ ({});
  ['calendar', 'prev', 'next', 'down', 'up', 'undo', 'edit'].forEach(function (k) {
    Object.defineProperty(ICONS, k, {
      get: function () {
        return /** @type {any} */ (LINE_ICONS)[k] || '';
      },
    });
  });
  Object.defineProperty(ICONS, 'back', {
    get: function () {
      return /** @type {any} */ (LINE_ICONS).earlier || '';
    },
  });

  var _on = _read(VIEW_KEY) === '1';
  /** @type {string | null} */
  var _cid = null;
  var _month = '';
  /** @type {Record<number, boolean>} */
  var _openWeeks = {};
  /** @type {any} */
  var _view = null;
  /** @type {any[]} */
  var _shown = [];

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
    return _on;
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

  /* Another class picked in the calendar (the calendar still on the page
     as it draws again): the same month, so the teacher compares like with
     like. The page opened again, or the calendar opened on another class
     than it last showed: the month holding today. */
  /** @param {string} cid */
  function _forClass(cid) {
    if (cid === _cid) return;
    var shown = !!_cid && !!_month && !!document.querySelector('.acal-page');
    if (!shown) _month = _today(cid).slice(0, 7);
    _cid = cid;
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

  /* A piece's late work: the stored setting (late: after_due, passed
     through untouched; until: its Until day) and close, the last day late
     work is taken: Infinity for Yes, Marked Late; the Until day; the end of
     the term holding the due date for Until End of Term ('term', Yes,
     Marked Late when no term holds it); null for No, for a piece that takes
     nothing, and in a class that takes no work. */
  /** @param {string} cid @param {string} aid @param {number | null} due @param {boolean} work */
  function _late(cid, aid, due, work) {
    var L = G.AssignCalendarLayout;
    // The setting as stored, always: a change writes it only when it changes it.
    var w = (typeof G.getAssessmentStudentWork === 'function' && G.getAssessmentStudentWork(cid, aid)) || {};
    var takes = work && !!w.students_send && w.students_send !== 'nothing';
    var out = { takes: takes, late: String(w.after_due || 'keep'), until: L.dayOf(w.accept_until || '') };
    return Object.assign(out, { close: closeFor(cid, { d: due, late: out.late, until: out.until }, takes) });
  }

  /* close for dates a change would give ({ d, late, until }), as _late
     works it out from what is stored. */
  /** @param {string} cid @param {{ d: number | null, late: string, until: number | null }} to @param {boolean} takes */
  function closeFor(cid, to, takes) {
    if (!takes || to.d == null) return null;
    if (to.late === 'keep') return Infinity;
    if (to.late === 'until') return to.until;
    if (to.late === 'term')
      return G.AssignCalendarLayout.dayOf(_termEnd(cid, G.AssignCalendarLayout.isoOf(to.d))) || Infinity;
    return null;
  }
  // The last day of the reporting term holding `day` ('' with none).
  /** @param {string} cid @param {string} day */
  function _termEnd(cid, day) {
    if (typeof G.termLastDay === 'function') return G.termLastDay(cid, day);
    var terms = typeof G.getReportingTerms === 'function' ? G.getReportingTerms(cid) || [] : [];
    var t = terms.filter(function (/** @type {any} */ x) {
      return x.starts_on <= day && day <= x.ends_on;
    })[0];
    return t ? t.ends_on : '';
  }

  /* The class's assessments as the calendar's pieces, without the hidden
     modules'. assessments: the ones the page's filters leave, as the List
     gets them (Drafts included, marked). A piece with no date assigned
     starts on its due date. A piece with neither date has no day to be
     drawn on and is left out on purpose: the date assigned is required
     (the form and Bulk Edit ask for it), and the list still shows it. */
  /* all: every piece, those hidden from the calendar too (No School moves them). */
  /** @param {string} cid @param {any[]} assessments @param {boolean} [all] */
  function pieces(cid, assessments, all) {
    var L = G.AssignCalendarLayout;
    /** @type {Record<string, string>} */
    var colors = {};
    (G.getModules(cid) || []).forEach(function (/** @type {any} */ m) {
      colors[m.id] = m.color || '';
    });
    var K = G.AssignCalendarKeep;
    var hid = all ? [] : hiddenModules(cid).concat(K.hiddenPieces(cid));
    var noDue = !all && K.undatedHidden(cid);
    var work = _takesWork(cid);
    return assessments
      .filter(function (a) {
        return hid.indexOf(a.id) < 0 && !(a.moduleId && hid.indexOf(a.moduleId) >= 0) && !(noDue && !_dueOf(a));
      })
      .map(function (a) {
        var d = L.dayOf(_dueOf(a));
        var start = L.dayOf(_dateOf(a));
        var late = _late(cid, a.id, d, work);
        return {
          id: a.id,
          title: a.title || '',
          draft: !!a.isDraft,
          moduleId: a.moduleId || '',
          // A module's colour ('' for one with none); null for no module.
          color: a.moduleId && a.moduleId in colors ? colors[a.moduleId] : null,
          a: start != null ? start : d,
          // No date assigned stored: the bar starts on its due date, and none is saved unless set.
          noA: start == null,
          d: d,
          close: late.close,
          late: late.late,
          until: late.until,
          takes: late.takes,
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
      var words = (t.label || 'Term ' + (i + 1)) + ' Ends';
      // Two terms that end on one day both say so.
      if (n != null) out[n] = out[n] ? out[n] + ', ' + words : words;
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
  /* The month's bar: previous, the month, next, Today, then the line
     naming the last change with Undo, or, while a bar is selected, Undo
     alone and its fields (assign-calendar-selbar.js). */
  // html-safe: fixed words and month names; the fields and the line build their own
  /** @param {string} fields the selected piece's fields, '' with none */
  function _barHtml(fields) {
    var prev = G.AssignCalendarLayout.addMonths(_month, -1);
    var next = G.AssignCalendarLayout.addMonths(_month, 1);
    return (
      '<div class="acal-top' +
      (fields ? ' is-sel' : '') +
      '">' +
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
      'Today</button>' +
      G.AssignCalendarEdit.lineHtml(ICONS, !!fields) +
      fields +
      '</div>'
    );
  }

  /* The foot (assign-calendar-draw.js): the modules some assessment is
     in, each hidden or not, and whether a shown piece is in no module. */
  /** @param {string} cid @param {any[]} shown */
  function _footHtml(cid, shown) {
    /** @type {Record<string, boolean>} */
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
        return { id: m.id, name: m.name, color: m.color || '', hidden: hid.indexOf(m.id) >= 0 };
      });
    var loose = shown.some(function (p) {
      return p.color == null;
    });
    return G.AssignCalendarDraw.footHtml(mods, loose, G.AssignCalendarAct.footHtml(cid));
  }

  /* The calendar, in #main: the form's place (formHtml, as the cards and
     the List have it), the month's bar, the six weeks and the foot. */
  // html-safe: each part builds its own (see above and assign-calendar-draw.js)
  /** @param {string} cid @param {any[]} assessments @param {string} formHtml */
  function html(cid, assessments, formHtml) {
    if (cid !== _cid) G.AssignCalendarEdit.reset();
    _forClass(cid);
    var L = G.AssignCalendarLayout;
    var E = G.AssignCalendarEdit;
    var shown = pieces(cid, assessments);
    var sel = E.selected(shown);
    if (!sel) E.select(null);
    _shown = shown;
    _view = {
      grid: L.monthGrid(_month),
      today: L.dayOf(_today(cid)),
      ends: _termEnds(cid),
      openWeeks: _openWeeks,
      icons: ICONS,
      sel: E.sel(),
      off: G.AssignCalendarKeep.noSchool(cid),
    };
    G.AssignCalendarForm.drawn();
    return (
      '<div class="acal-page" data-hides-student-list>' +
      formHtml +
      _barHtml(G.AssignCalendarSelbar.html(cid, sel, E.askUntil(), ICONS)) +
      G.AssignCalendarDraw.gridHtml(shown, _view) +
      _footHtml(cid, shown) +
      '<span class="acal-pill" aria-hidden="true" hidden></span></div>'
    );
  }

  /* ── What the other parts ask ───────────────────────────── */
  /* The month moves ('prev', 'next', 'today'), a week opens or shuts. */
  /** @param {string} act */
  function nav(act) {
    if (!_cid) return;
    _month =
      act === 'today' ? _today(_cid).slice(0, 7) : G.AssignCalendarLayout.addMonths(_month, act === 'prev' ? -1 : 1);
    _openWeeks = {};
  }
  /** @param {number} ws */
  function toggleWeek(ws) {
    _openWeeks[ws] = !_openWeeks[ws];
  }
  /* What was drawn last: the class, the view and the pieces shown. */
  function state() {
    return { cid: _cid, view: _view, pieces: _shown };
  }

  /* Opening the page again starts at the month holding today, with nothing
     selected (assign-calendar-events.js adds the listeners). */
  /** @param {(type: string, handler: (e: any) => void, capture?: boolean) => void} add */
  function listen(add) {
    _cid = null;
    G.AssignCalendarEdit.reset();
    G.AssignCalendarEvents.listen(add);
  }

  return {
    ICONS: ICONS,
    on: on,
    setOn: setOn,
    listen: listen,
    html: html,
    nav: nav,
    toggleWeek: toggleWeek,
    state: state,
    closeFor: closeFor,
    // For tests: what the calendar reads.
    pieces: pieces,
    hiddenModules: hiddenModules,
    toggleModule: toggleModule,
    monthName: monthName,
  };
})();
