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
   (_studentWorkWindow), by the class's date (courseToday).

   Until End of Term ('term', no day stored) takes late work up to the last
   day of the class's reporting term that holds the due date
   (termLastDay, shared/data-work-until.js). It is offered only for a piece
   whose due date one of the terms holds; a piece that holds it with no such
   term any more reads, and is ticked, as Yes, Marked Late, as students get
   it, and stays stored as 'term' until the teacher chooses again. */
export const LateWork = (function () {
  'use strict';

  var G = /** @type {any} */ (window);

  var ICONS = /** @type {Record<string, string>} */ (LINE_ICONS);

  /** @typedef {{ value: string, label: string, icon: string }} Choice */
  /** @type {Choice[]} */
  var CHOICES = [
    { value: 'keep', label: 'Yes, Marked Late', icon: 'late' },
    { value: 'term', label: 'Until End of Term', icon: 'termEnd' },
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

  /* The piece's setting as students get it: { after_due, accept_until },
     exactly as stored, so a value this list does not name yet is written
     back unchanged by restore(). */
  /** @param {string} cid @param {string} aid */
  function setting(cid, aid) {
    var w = G.getAssessmentStudentWork(cid, aid);
    return { after_due: String(w.after_due || 'keep'), accept_until: w.accept_until || null };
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

  /* The last day of the term that holds the piece's due date, or ''. */
  /** @param {string} cid @param {any} a */
  function termEnd(cid, a) {
    return typeof G.termLastDay === 'function' ? G.termLastDay(cid, dueOf(a)) || '' : '';
  }

  /* Whether a choice is offered for a piece: Until End of Term only when a
     term holds its due date. */
  /** @param {string} cid @param {any} a @param {Choice} choice */
  function offered(cid, a, choice) {
    return choice.value !== 'term' || !!termEnd(cid, a);
  }

  /* The choice a piece reads as, for the ticked menu item: its setting,
     except Until End of Term with no term holding the due date, which
     students get as Yes, Marked Late (it stays stored as 'term', and reads
     as it again once a term holds the due date). */
  /** @param {string} cid @param {any} a */
  function chosen(cid, a) {
    var after = setting(cid, a.id).after_due;
    return after === 'term' && !termEnd(cid, a) ? 'keep' : after;
  }

  /* The words for one piece's setting: "Yes, Marked Late", "Until End of
     Term", "Until Feb 7" or "No". */
  /** @param {string} cid @param {string} aid */
  function words(cid, aid) {
    var s = setting(cid, aid);
    if (s.after_due === 'stop') return 'No';
    if (s.after_due === 'term' && termEnd(cid, _piece(cid, aid))) return CHOICES[1].label;
    if (s.after_due === 'until' && s.accept_until)
      return 'Until ' + G.formatShortDate(s.accept_until, G.courseToday(cid));
    return CHOICES[0].label;
  }

  /* The words with the day spelled out, for a title and a screen reader:
     "Until End of Term, Jan 26"; otherwise the same as words(). */
  /** @param {string} cid @param {string} aid */
  function fullWords(cid, aid) {
    var w = words(cid, aid);
    if (w !== CHOICES[1].label) return w;
    return w + ', ' + G.formatShortDate(termEnd(cid, _piece(cid, aid)), G.courseToday(cid));
  }

  /* A choice's words for one piece: the Until item names the piece's day when it has one. */
  /** @param {string} cid @param {string} aid @param {Choice} choice */
  function choiceLabel(cid, aid, choice) {
    var s = setting(cid, aid);
    if (choice.value === 'until' && s.after_due === 'until' && s.accept_until) return words(cid, aid);
    return choice.label;
  }

  /* Whether `day` can be saved as a piece's last day: a whole date, not before its due date. */
  /** @param {string} day @param {string} due */
  function validUntil(day, due) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < '1900' || day < (due || '')) return false;
    var d = new Date(day + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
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

  /* The piece's own Until day, or '' when it has none. Nothing is made up:
     a day is saved only when the teacher gives one. */
  /** @param {string} cid @param {string} aid */
  function untilDay(cid, aid) {
    var s = setting(cid, aid);
    return s.after_due === 'until' && s.accept_until ? s.accept_until : '';
  }

  /** @param {string} cid @param {string} id @param {{ after_due: string, accept_until: string | null }} to */
  function _write(cid, id, to) {
    var w = G.getAssessmentStudentWork(cid, id, true);
    G.saveAssessmentStudentWork(cid, id, Object.assign({}, w, to));
  }

  /* Sets Late Work on each of `ids`. 'until' needs its day: without one, a
     piece keeps its own Until day, and one with none is left as it is.
     'term' is set only where a term holds the due date; the rest are left.
     Returns what each changed piece held, for restore(). */
  /** @param {string} cid @param {string[]} ids @param {string} value @param {string} [until] */
  function set(cid, ids, value, until) {
    /** @type {Record<string, { after_due: string, accept_until: string | null }>} */
    var before = {};
    ids.forEach(function (id) {
      if (!_piece(cid, id)) return;
      var day = value === 'until' ? until || untilDay(cid, id) : null;
      if (value === 'until' && !day) return;
      if (value === 'term' && !termEnd(cid, _piece(cid, id))) return;
      var w = G.getAssessmentStudentWork(cid, id, true);
      before[id] = { after_due: w.after_due, accept_until: w.accept_until || null };
      _write(cid, id, { after_due: value, accept_until: day });
    });
    return before;
  }

  /* Puts back exactly what set() returned. */
  /** @param {string} cid @param {Record<string, { after_due: string, accept_until: string | null }>} before */
  function restore(cid, before) {
    Object.keys(before).forEach(function (id) {
      if (_piece(cid, id)) _write(cid, id, before[id]);
    });
  }

  return {
    CHOICES: CHOICES,
    icon: icon,
    setting: setting,
    applies: applies,
    words: words,
    fullWords: fullWords,
    offered: offered,
    chosen: chosen,
    termEnd: termEnd,
    choiceLabel: choiceLabel,
    validUntil: validUntil,
    closedNow: closedNow,
    weekAfter: weekAfter,
    untilDay: untilDay,
    set: set,
    restore: restore,
  };
})();

window.LateWork = LateWork; // bridge until the classic files that read it import it
