// @ts-check
/* dash-inbox-quiz.js — a quiz in the Dashboard Inbox (Quiz Answers Board, slice G6; Inbox.dc.html).
   A quiz with an answer waiting is one To Grade stack: marks and lines on its top sheet, the number
   of students waiting on its corner, and "N to Assess" under its title. It opens the quiz's card on
   Assignments (G3; QuizCardGrade). Behind the quizCard build switch:
   GraderQuiz.work answers null with it off, so no stack is made.
   The hooks are in dash-inbox-queue.js (stack) and dash-inbox-stacks.js (html, open, load).
   Nothing here counts or grades: the numbers are GraderWork's; text reaches the HTML only through esc. */
window.DashInboxQuiz = (function () {
  'use strict';

  let MAX_LAYERS = 4;

  /** The stack for one piece of the class's To Grade counts, or null when the piece is not a quiz with
   * an answer waiting.
   * @param {string} cid @param {{ aid: string, tograde: number }} c @param {string} title
   * @returns {any} */
  function stack(cid, c, title) {
    let quiz = c.tograde > 0 ? GraderQuiz.work(cid, c.aid) : null;
    if (!quiz) return null;
    return {
      aid: c.aid,
      title: title,
      tograde: c.tograde,
      notin: 0,
      late: false,
      isNew: false,
      at: quiz.at,
      top: null,
      quiz: { sent: quiz.sent, toAssess: quiz.toAssess, waiting: quiz.sids.length },
    };
  }

  /** The marks and lines on the top sheet: decorative, as drawn.
   * @returns {string} */
  function _sheet() {
    return [
      ['is-right', '✓', 78],
      ['is-right', '✓', 56],
      ['is-wrong', '✗', 70],
      ['is-waiting', '?', 62],
    ]
      .map(function (l) {
        return (
          '<span class="qz-line"><span class="quiz-mk ' +
          l[0] +
          '">' +
          l[1] +
          '</span><i style="width: ' +
          l[2] +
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
      '</span></button><div class="dash-inbox-stack-cap"><button type="button" class="dash-inbox-stack-title"' +
      open +
      '>' +
      esc(s.title) +
      '</button><span class="aa-min qz-assess">' +
      esc(q.toAssess > 0 ? q.toAssess + ' to Assess' : 'Ready to Confirm') +
      '</span></div></div>'
    );
  }

  /** Open the quiz in its card on Assignments, or its results where the card is not drawn; the Inbox is drawn
   * again as they close. True when it opened.
   * @param {string} cid @param {string} aid @param {() => void} redraw */
  function openResults(cid, aid, redraw) {
    let router = /** @type {any} */ (window).Router;
    if (router && /** @type {any} */ (window).QuizCardGrade) {
      router.navigate('/assignments?course=' + encodeURIComponent(cid) + '&open=' + encodeURIComponent(aid));
      return true;
    }
    let QR = /** @type {any} */ (window).QuizResults;
    if (!QR || !QR.open) return false;
    QR.open(cid, aid, { onClose: redraw });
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

  return { stack: stack, html: stackHtml, open: openResults, first: firstStack, load: loadWork };
})();
