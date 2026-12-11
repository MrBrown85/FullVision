// @ts-check
/* dash-inbox-questions.js — a student's question, waiting, as one line in the
   Inbox above the stacks (Colin, Nov 26 2026: the Questions From Students card
   "is ugly … replies to student comments should really live somewhere else,
   less intrusive"; board E2). "Jordan Kim asked on Cell Microscope Lab: “How
   do I know …” [Answer]": the whole line and its button open the grader (the
   app's grey button, so it reads as something to press). Oldest first, two at most, then "+ 2 More" which
   opens the next. Answer opens the grader on that student's piece, as the card
   did (dashAnswerQuestion). The questions are this class's
   getQuestionsWaiting: the list the gradebook's dot and the Learner Profile
   read, so one answer clears all three. The Questions From Students card
   (DashOverview) and the To Grade card's "1 Question" read them here too. */
import { TeamHooks } from './team-hooks.js';
import { esc } from '../shared/html.js';

export const DashInboxQuestions = (function () {
  'use strict';

  /** The class's questions not answered yet: none where its student page or
   * Reflect on Feedback is off. @param {string} cid @returns {any[]} */
  function questionsIn(cid) {
    if (typeof getReflectOnFeedback !== 'function' || !getReflectOnFeedback(cid)) return [];
    return getQuestionsWaiting(cid);
  }

  /** The question waiting: a follow-up after an answer, or the first one. @param {any} r */
  function waitingWords(r) {
    var follow = !!(r.follow_up && !r.follow_up_answer);
    return {
      text: follow ? r.follow_up : r.question,
      at: follow ? r.sense_now_at || r.sent_at : r.sent_at,
    };
  }

  /** This class's questions waiting, oldest first: { st, a, text, at }.
   * @param {string} cid */
  function rows(cid) {
    /** @type {Record<string, any>} */
    var students = {};
    (getStudents(cid) || []).forEach(function (/** @type {any} */ s) {
      students[s.id] = s;
    });
    /** @type {Record<string, any>} */
    var pieces = {};
    (getAssignedAssessments(cid) || []).forEach(function (/** @type {any} */ a) {
      if (a && a.id) pieces[a.id] = a;
    });
    /** @type {any[]} */
    var out = [];
    questionsIn(cid).forEach(function (/** @type {any} */ r) {
      var w = waitingWords(r);
      var st = students[r.enrollment_id];
      var a = pieces[r.assessment_id];
      if (st && a && w.text) out.push({ st: st, a: a, text: w.text, at: String(w.at || '') });
    });
    return out.sort(function (x, y) {
      return x.at < y.at ? -1 : x.at > y.at ? 1 : 0;
    });
  }

  /** One button that opens the grader on a question's student.
   * @param {string} cid @param {any} row @param {string} label @param {string} cls @param {string} extra */
  function _btn(cid, row, label, cls, extra) {
    return (
      '<button type="button" class="' +
      cls +
      '" data-action="dashAnswerQuestion" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(row.a.id) +
      '" data-sid="' +
      esc(row.st.id) +
      '"' +
      extra +
      '>' +
      label +
      '</button>'
    );
  }

  /** One question's line, numbered so the row's fit can hide it.
   * @param {string} cid @param {any} row @param {number} n */
  // html-safe: names, titles and the student's words esc()'d; ids esc()'d
  function _line(cid, row, n) {
    return (
      '<div class="dash-inbox-q" data-q-line="' +
      n +
      '" data-action="dashAnswerQuestion" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(row.a.id) +
      '" data-sid="' +
      esc(row.st.id) +
      '"><span class="dash-inbox-q-text"><b>' +
      esc(displayNameWithLast(row.st)) +
      '</b> asked on ' +
      esc(row.a.title) +
      ': \u201c' +
      esc(row.text) +
      '\u201d</span>' +
      _btn(cid, row, 'Answer', 'btn btn-ghost dash-inbox-q-answer', '') +
      '</div>'
    );
  }

  /** The lines, '' with none waiting. All that could show are drawn: two lines and the words
   * that can follow them (none shown, one shown, two shown), one visible; the row's fit
   * (DashRowSize) shows the ones the stacks' height leaves room for (docs/DECISIONS.md, "The
   * Dashboard row fits the screen"). @param {string} cid */
  // html-safe: built by _line and _btn, which esc() everything
  function html(cid) {
    var list = rows(cid);
    if (!list.length) return '';
    var F = /** @type {any} */ (window).DashRowFit;
    var first = Math.min(list.length, 2);
    var lines = list.slice(0, 2).map(function (row, i) {
      return _line(cid, row, i + 1);
    });
    // The link after the lines: opens the first question not shown.
    [0, 1, 2].forEach(function (shown) {
      var text = F.moreQuestionsText(list.length, shown);
      if (!text || !list[shown]) return;
      var attrs = ' data-q-more="' + shown + '"' + (shown === first ? '' : ' hidden');
      lines.push(_btn(cid, list[shown], text, 'dash-inbox-q-more', attrs));
    });
    return (
      '<div class="dash-inbox-qs" data-n="' +
      list.length +
      '" aria-label="Questions from students">' +
      lines.join('') +
      '</div>'
    );
  }

  /** Whether the Inbox steps back to one line: nothing to grade or return,
   * and no question waiting. @param {any} view @param {any} queue @param {string} cid @param {boolean} targets */
  function quiet(view, queue, cid, targets) {
    var caughtUp = queue.on && queue.caughtUp && !(queue.returns && queue.returns.length) && !TeamHooks.inboxCards(cid);
    return !!(view.key === 'stacks' && caughtUp && targets && !rows(cid).length);
  }

  return {
    html: html,
    rows: rows,
    questionsIn: questionsIn,
    waitingWords: waitingWords,
    quiet: quiet,
  };
})();

window.DashInboxQuestions = DashInboxQuestions; // bridge until the classic files that read it import it
