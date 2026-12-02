// @ts-check
/* shared/late-work.js — Late Work: what students may send after a piece's due date.

   The one place the choices are named (docs/plans/assignments-calendar-plan.md,
   rule 3): their value as the server stores it (`after_due`), their words and
   their icon. Bulk Edit's Late Work column (teacher/assign-list-work.js) and
   the calendar read them here, so a new choice is added once, below.

   It reads and saves through the class's student work: getAssessmentStudentWork
   and saveAssessmentStudentWork (shared/data-student-work.js), where an Until
   day before the due date reads and saves as Yes, Marked Late
   (shared/data-work-until.js). "Closed" is the student page's own window
   (_studentWorkWindow), by the class's date (courseToday). */
/** @type {any} */ (window).LateWork = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  /* Two icons the choices need that the app had not drawn yet. They join
     LINE_ICONS (shared/constants.js is at its size limit), drawn the same way. */
  var ICONS = /** @type {Record<string, string>} */ (LINE_ICONS);
  ICONS.calendar =
    ICONS.calendar ||
    _LINE_SVG + '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/></svg>';
  ICONS.unlock =
    ICONS.unlock ||
    _LINE_SVG + '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 4.9-.7"/></svg>';

  /** @typedef {{ value: string, label: string, icon: string }} Choice */
  /** @type {Choice[]} */
  var CHOICES = [
    { value: 'keep', label: 'Yes, Marked Late', icon: 'late' },
    { value: 'until', label: 'Until a Day…', icon: 'calendar' },
    { value: 'stop', label: 'No', icon: 'lock' },
  ];

  /* A choice's icon, or one named (LINE_ICONS.unlock for Reopen). */
  /** @param {Choice | string} choice */
  function icon(choice) {
    return ICONS[typeof choice === 'string' ? choice : choice.icon] || '';
  }

  /** @param {any} a */
  function dueOf(a) {
    return String((a && (a.dueDate || a.due_date)) || '').slice(0, 10);
  }

  /** @param {string} cid @param {string} aid */
  function _piece(cid, aid) {
    return (G.getAssessments(cid) || []).find(function (/** @type {any} */ x) {
      return x && x.id === aid;
    });
  }

  /* The piece's setting as students get it: { after_due, accept_until }. */
  /** @param {string} cid @param {string} aid */
  function setting(cid, aid) {
    var w = G.getAssessmentStudentWork(cid, aid);
    var after = w.after_due === 'until' || w.after_due === 'stop' ? w.after_due : 'keep';
    return { after_due: after, accept_until: after === 'until' ? w.accept_until || null : null };
  }

  /* Whether students send anything to the piece. */
  /** @param {string} cid @param {string} aid */
  function takes(cid, aid) {
    return (G.getAssessmentStudentWork(cid, aid).students_send || 'nothing') !== 'nothing';
  }

  /* Late Work means something only for a piece that takes work and has a due date. */
  /** @param {string} cid @param {any} a */
  function applies(cid, a) {
    return !!a && !!dueOf(a) && takes(cid, a.id);
  }

  /* The words for one piece's setting: "Yes, Marked Late", "Until Feb 7" or "No". */
  /** @param {string} cid @param {string} aid */
  function words(cid, aid) {
    var s = setting(cid, aid);
    if (s.after_due === 'stop') return 'No';
    if (s.after_due === 'until' && s.accept_until)
      return 'Until ' + G.formatShortDate(s.accept_until, G.courseToday(cid));
    return CHOICES[0].label;
  }

  /* True when the piece takes work and students cannot send to it today. */
  /** @param {string} cid @param {any} a */
  function closedNow(cid, a) {
    if (!a || !a.id || !takes(cid, a.id)) return false;
    return !G._studentWorkWindow(cid, a, G.getAssessmentStudentWork(cid, a.id)).open;
  }

  /* `day` (YYYY-MM-DD) and a week; Until starts there. */
  /** @param {string} day */
  function weekAfter(day) {
    var d = new Date(String(day).slice(0, 10) + 'T00:00:00Z');
    if (isNaN(d.getTime())) return '';
    d.setUTCDate(d.getUTCDate() + 7);
    return d.toISOString().slice(0, 10);
  }

  /* The day an Until starts at for a piece: the day it has, else a week after its due date. */
  /** @param {string} cid @param {string} aid */
  function untilDay(cid, aid) {
    var s = setting(cid, aid);
    return s.accept_until || weekAfter(dueOf(_piece(cid, aid)));
  }

  /* Sets Late Work on each of `ids` (until: the day, for 'until'; each
     piece's own untilDay when left out). Returns what each held, for undo. */
  /** @param {string} cid @param {string[]} ids @param {string} value @param {string} [until] */
  function set(cid, ids, value, until) {
    /** @type {Record<string, { after_due: string, accept_until: string | null }>} */
    var before = {};
    ids.forEach(function (id) {
      if (!_piece(cid, id)) return;
      var w = G.getAssessmentStudentWork(cid, id);
      before[id] = setting(cid, id);
      var day = value === 'until' ? until || untilDay(cid, id) : null;
      G.saveAssessmentStudentWork(cid, id, Object.assign({}, w, { after_due: value, accept_until: day }));
    });
    return before;
  }

  /* Puts back what set() returned. */
  /** @param {string} cid @param {Record<string, { after_due: string, accept_until: string | null }>} before */
  function restore(cid, before) {
    Object.keys(before).forEach(function (id) {
      set(cid, [id], before[id].after_due, before[id].accept_until || undefined);
    });
  }

  return {
    CHOICES: CHOICES,
    icon: icon,
    setting: setting,
    applies: applies,
    words: words,
    closedNow: closedNow,
    weekAfter: weekAfter,
    untilDay: untilDay,
    set: set,
    restore: restore,
  };
})();
