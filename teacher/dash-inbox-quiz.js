// @ts-check
/* dash-inbox-quiz.js — a quiz in the Dashboard Inbox (Quiz Answers Board, slice G6; Inbox.dc.html).
   A quiz with an answer waiting is one To Grade stack: marks and lines on its top sheet, the number
   of students waiting on its corner, and "N to Assess" under its title. It opens the quiz's card on
   Assignments (G3; QuizCardGrade). Behind the quizCard build switch:
   GraderQuiz.work answers null with it off, so no stack is made.
   The hooks are in dash-inbox-queue.js (stack) and dash-inbox-stacks.js (html, open, load).
   Nothing here counts or grades: the numbers are GraderWork's; text reaches the HTML only through esc. */
import { GraderQuiz } from '../shared/grader-quiz.js';
import { esc } from '../shared/html.js';

export const DashInboxQuiz = (function () {
  'use strict';

  let MAX_LAYERS = 4;

  /** @param {string} a @param {string} b */
  const _later = (a, b) => Date.parse(a) > Date.parse(b);

  /** The stack for one piece of the class's To Grade counts, or null when the piece is not a quiz with
   * an answer waiting. Like every stack: placed by its oldest waiting work (at), and new (the dot) when a student
   * sent a try since the teacher last looked (seen), a quiz try being always the student's own.
   * @param {string} cid @param {{ aid: string, tograde: number }} c @param {string} title @param {string | null} seen
   * @returns {any} */
  function stack(cid, c, title, seen) {
    let quiz = c.tograde > 0 ? GraderQuiz.work(cid, c.aid) : null;
    if (!quiz) return null;
    return {
      aid: c.aid,
      title: title,
      tograde: c.tograde,
      notin: 0,
      late: false,
      isNew: !!seen && !!quiz.at && _later(quiz.at, seen),
      at: quiz.from,
      top: null,
      quiz: { sent: quiz.sent, toAssess: quiz.toAssess, waiting: quiz.sids.length },
    };
  }

  /** The stacks in the Inbox's order, in place: newest work first, each by its oldest waiting work, then by title. A
   * quiz never goes ahead of late work: no stack of work with a late page is put behind a quiz, so a quiz's stacks
   * (many students at once, and newest) do not push late work under "+ N More". A quiz newer than the oldest late
   * stack goes just after it. @param {any[]} stacks */
  function order(stacks) {
    let late = '';
    stacks.forEach(s => {
      if (s.late && !s.quiz && (!late || _later(late, s.at))) late = s.at;
    });
    const key = (/** @type {any} */ s) => (s.quiz && late && !_later(late, s.at) ? late : s.at);
    stacks.sort((x, y) => {
      const a = key(x);
      const b = key(y);
      if (_later(a, b)) return -1;
      if (_later(b, a)) return 1;
      if (!x.quiz !== !y.quiz) return x.quiz ? 1 : -1; // at the same moment, the late work first
      return x.title < y.title ? -1 : x.title > y.title ? 1 : 0;
    });
  }

  /* The sheet's marks are drawn, not lettered: at 15 px a ✓ as text was 9 px type, under the app's 12 px floor. */
  /** @type {Record<string, string>} */
  const MARK = {
    'is-right': '<path d="M4.6 8.4 7 10.7 11.4 5.7"/>',
    'is-wrong': '<path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8"/>',
    'is-waiting': '<path d="M6.2 6.4a1.9 1.9 0 1 1 2.5 1.8c-.5.2-.7.6-.7 1.1v.3"/><path d="M8 11.7v.1"/>',
  };

  /** The marks and lines on the top sheet: decorative, as drawn.
   * @returns {string} */
  function _sheet() {
    return [
      ['is-right', 78],
      ['is-right', 56],
      ['is-wrong', 70],
      ['is-waiting', 62],
    ]
      .map(function (l) {
        return (
          '<span class="qz-line"><span class="quiz-mk ' +
          l[0] +
          '"><svg viewBox="0 0 16 16" focusable="false">' +
          MARK[/** @type {string} */ (l[0])] +
          '</svg></span><i style="width: ' +
          l[1] +
          '%"></i></span>'
        );
      })
      .join('');
  }

  /** The stack, drawn like the others in the Inbox. html-safe: fixed markup, numbers, and the title and
   * id through esc.
   * @param {any} s a stack from stack() */
  function stackHtml(s) {
    let q = s.quiz;
    let layers = Math.min(MAX_LAYERS, Math.max(0, s.tograde - 1));
    let back = '';
    for (let k = layers; k >= 1; k--) back += '<span class="dash-inbox-stack-layer" style="--k:' + k + '"></span>';
    let label =
      s.title +
      ', ' +
      s.tograde +
      ' to grade' +
      (q.toAssess > 0 ? ', ' + q.toAssess + ' to assess' : ', ready to confirm') +
      (s.isNew ? ', new work' : '') +
      '. Open the results.';
    let open = ' data-dash-inbox="stack-quiz" data-aid="' + esc(s.aid) + '"';
    return (
      '<div class="dash-inbox-stack-group" data-flip="' +
      esc(s.aid) +
      '"><button type="button" class="dash-inbox-stack" style="--n:' +
      layers +
      '"' +
      open +
      ' aria-label="' +
      esc(label) +
      '">' +
      back +
      '<span class="dash-inbox-stack-sheet qz-sheet" aria-hidden="true">' +
      _sheet() +
      '</span><span class="dash-inbox-stack-count" aria-hidden="true">' +
      s.tograde +
      '</span></button><div class="dash-inbox-stack-cap">' +
      (s.isNew ? '<span class="dash-inbox-stack-dot" role="img" aria-label="New work"></span>' : '') +
      '<button type="button" class="dash-inbox-stack-title"' +
      open +
      '>' +
      esc(s.title) +
      '</button><span class="aa-min qz-assess">' +
      esc(q.toAssess > 0 ? q.toAssess + ' to Assess' : 'Ready to Confirm') +
      '</span></div></div>'
    );
  }

  /** Open the quiz in its card on Assignments. A stack is only made with the quizCard switch on, so the card is
   * always there. True: it opened. @param {string} cid @param {string} aid */
  function openResults(cid, aid) {
    /** @type {any} */ (window).Router.navigate(
      '/assignments?course=' + encodeURIComponent(cid) + '&open=' + encodeURIComponent(aid),
    );
    return true;
  }

  /** The first quiz stack of the class, for Start Grading when only quizzes wait.
   * @param {any} queue a DashInboxQueue.build answer */
  function firstStack(queue) {
    return (
      (queue.stacks || []).filter(function (/** @type {any} */ s) {
        return !!s.quiz;
      })[0] || null
    );
  }

  /** Signed in, read the class's quizzes once for the count; `redraw` runs as each lands.
   * @param {string} cid @param {() => void} redraw */
  function loadWork(cid, redraw) {
    GraderQuiz.load(cid, redraw);
  }

  return { stack: stack, order: order, html: stackHtml, open: openResults, first: firstStack, load: loadWork };
})();

window.DashInboxQuiz = DashInboxQuiz; // bridge until the classic files that read it import it
