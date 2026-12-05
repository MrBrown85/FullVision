// @ts-check
/* A quiz graded in its own card, By Student: one student's answers (Quiz Answers Board, slice G3; Overrides,
   Letter and Careers8 of the board): how each was marked, what the student said, a Text answer's points box and the
   comment on it with its For the Student / Only Me switch. Part of teacher/quiz-card-grade-draw.js, which loads
   first and hands over its buttons and figures. Every name, answer, prompt and note goes through esc. */
window.QuizCardGradeAnswers = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  const { btn: _btn, outOf, pts } = G.QuizCardGradeDraw.kit;

  /** The points box for a Text answer: typed, or by half a point, dashed until assessed. @param {any} v @param {any} x */
  function _points(v, x) {
    const given = x.a.given_points == null ? null : Number(x.a.given_points);
    const worth = Number(x.q.points) || 0;
    const attrs = ' data-attempt="' + esc(v.attempt) + '" data-q="' + esc(x.q.id) + '" data-max="' + worth + '"';
    const label = 'Points for Question ' + x.n + ', ' + v.s.name;
    return (
      '<div class="quiz-assess"><span class="quiz-assess-label">Points</span><span class="quiz-grade-pts" role="group" aria-label="' +
      esc(label) +
      '">' +
      '<button type="button" class="quiz-grade-pts-btn" data-qg="points" data-by="-0.5"' +
      attrs +
      ' aria-label="Half a Point Less"' +
      (given !== null && given <= 0 ? ' disabled' : '') +
      '>−</button>' +
      '<input class="quiz-grade-pts-box" type="text" inputmode="decimal" placeholder="–" data-qg="typed"' +
      attrs +
      ' value="' +
      (given === null ? '' : esc(pts(given))) +
      '" aria-label="' +
      esc(label) +
      '">' +
      '<span class="quiz-grade-pts-max">/ ' +
      esc(pts(worth)) +
      '</span>' +
      '<button type="button" class="quiz-grade-pts-btn" data-qg="points" data-by="0.5"' +
      attrs +
      ' aria-label="Half a Point More"' +
      (given !== null && given >= worth ? ' disabled' : '') +
      '>+</button>' +
      '</span></div>'
    );
  }

  /** The comment on an answer and its switch, For the Student by default. @param {any} v @param {any} x */
  function _note(v, x) {
    if (!x.noteOpen) return '';
    const onlyMe = x.review ? !!x.review.note_only_me : !!x.onlyMe;
    const label = 'Comment for ' + v.s.first + ' on Question ' + x.n;
    const key = ' data-attempt="' + esc(v.attempt) + '" data-q="' + esc(x.q.id) + '"';
    const side = (/** @type {boolean} */ me, /** @type {string} */ word) =>
      '<button type="button" class="seg-btn" data-qg="who"' +
      key +
      ' data-only="' +
      me +
      '" aria-pressed="' +
      (onlyMe === me) +
      '">' +
      word +
      '</button>';
    return (
      '<div class="quiz-grade-note"><textarea class="rsg-overall-comment" rows="2" data-qg="note"' +
      key +
      ' data-only="' +
      onlyMe +
      '" placeholder="' +
      esc(label) +
      '" aria-label="' +
      esc(label) +
      '">' +
      esc(x.review && x.review.note ? x.review.note : '') +
      '</textarea>' +
      '<div class="seg seg-sm" role="group" aria-label="Who sees this comment">' +
      side(false, 'For the Student') +
      side(true, 'Only Me') +
      '</div></div>'
    );
  }

  /** How an answer was marked: the mark, and its points or what holds them back. A Complete/Incomplete quiz marks nothing.
   * @param {any} v @param {any} x */
  function _marked(v, x) {
    const { q, r } = x;
    if (v.kind === 'mark') return { mark: '', fig: '' };
    if (r.result === 'out')
      return {
        mark: '<span class="quiz-mk is-waiting" role="img" aria-label="Doesn’t count">–</span>',
        fig: '<span class="quiz-tag">Doesn’t Count</span>',
      };
    return {
      mark: G.QuizResults.parts.mark(r.result),
      fig:
        r.result === 'waiting'
          ? '<span class="quiz-grade-chip">To Assess</span>'
          : '<span class="quiz-grade-qfig">' + esc(outOf(r.earned, Number(q.points) || 0)) + '</span>',
    };
  }

  /** What the student answered, and the right answer when it was not right. @param {any} v @param {any} x */
  function _said(v, x) {
    const { q, r, a } = x;
    if (v.kind === 'mark' && !(a && String(a.answer).trim()))
      return '<div class="quiz-tag-line"><span class="quiz-tag">Left Blank</span></div>';
    const P = G.QuizResults.parts;
    const right =
      v.kind !== 'mark' && q.kind !== 'text' && r.result !== 'right' && r.result !== 'out'
        ? '<span class="quiz-right"><span class="quiz-grade-rlabel">Right Answer</span> ' +
          esc(P.rightText(q)) +
          '</span>'
        : '';
    return '<div class="quiz-yours">' + esc(P.answerText(q, a)) + right + '</div>';
  }

  /** @param {any} v @param {any} x */
  function _answer(v, x) {
    const { q, a } = x;
    const m = _marked(v, x);
    const asking = v.kind !== 'mark' && x.r.result === 'waiting';
    const attrs = ' data-attempt="' + esc(v.attempt) + '" data-q="' + esc(q.id) + '"';
    const comment = _btn(
      'quiz-grade-link',
      'data-qg="comment"' + attrs + ' aria-expanded="' + x.noteOpen + '"',
      x.noteOpen ? 'remove' : 'comment',
      x.noteOpen ? 'Remove Comment' : 'Add a Comment',
    );
    return (
      '<li class="quiz-ans' +
      (asking ? ' quiz-grade-ask' : '') +
      (v.kind === 'mark' ? ' quiz-grade-plain' : '') +
      '">' +
      m.mark +
      '<div class="quiz-ans-body"><div class="quiz-grade-qline"><span class="quiz-grade-qtext"><b>Question ' +
      x.n +
      '</b> ' +
      esc(q.prompt) +
      '</span><span class="quiz-grade-qscore">' +
      m.fig +
      '</span></div>' +
      _said(v, x) +
      (v.kind !== 'mark' && q.kind === 'text' && a && x.r.result !== 'out' ? _points(v, x) : '') +
      _note(v, x) +
      '<div class="quiz-grade-atools">' +
      comment +
      '</div></div></li>'
    );
  }

  /** @param {any} v */
  function _answers(v) {
    if (v.s.locked || !v.answers.length) return '';
    return (
      '<ol class="quiz-ans-list quiz-grade-answers">' +
      v.answers.map((/** @type {any} */ x) => _answer(v, x)).join('') +
      '</ol>'
    );
  }

  return { list: _answers };
})();
