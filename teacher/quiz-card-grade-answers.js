// @ts-check
/* A quiz graded in its own card, By Student: one student's answers (Quiz Answers Board, slice G3; Overrides,
   Letter and Careers8 of the board): how each was marked, what the student said, a Text answer's points box and the
   comment on it with its For the Student / Only Me switch. Part of teacher/quiz-card-grade-draw.js, which loads
   first and hands over its buttons and figures. Every name, answer, prompt and note goes through esc. */
import { BuildFlags } from '../shared/build-flags.js';
import { esc } from '../shared/html.js';

export const QuizCardGradeAnswers = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  const { btn: _btn, outOf } = G.QuizCardGradeDraw.kit;
  const { ptsBox, noteBox } = G.QuizCardKit;

  /** An aria-label naming a link on an answer with its question, as each answer has the same links: "Change Points for
   * Question 3", or with ' on', "Doesn’t Count for Noor on Question 3". @param {string} word @param {any} x @param {string} [join] */
  const _named = (word, x, join) => ' aria-label="' + esc(word + (join || ' for') + ' Question ' + x.n) + '"';

  /** Given points by hand: a Text answer, or a Short Answer or a Number With a Unit To Assess or once given them.
   * @param {any} x */
  const _byHand = x =>
    (x.q.kind === 'text' && !quizByLevel(x.q)) ||
    ((x.q.kind === 'short' || x.q.kind === 'number') &&
      !!x.a &&
      (x.r.result === 'waiting' || x.a.given_points != null));

  /** The points box for a Text answer: typed, or by half a point, dashed until assessed. With `own` it is Change Points on
   * any other answer, a score the teacher gave this answer alone. @param {any} v @param {any} x @param {boolean} [own] */
  function _points(v, x, own) {
    const given = own ? Number(x.r.earned) : x.a.given_points == null ? null : Number(x.a.given_points);
    const at = own ? { ns: 'qq', step: 'cpts', typed: 'ctyped' } : { ns: 'qg', step: 'points', typed: 'typed' };
    const attrs = ' data-attempt="' + esc(v.attempt) + '" data-q="' + esc(x.q.id) + '"';
    return (
      '<div class="quiz-assess"><span class="quiz-assess-label">Points</span>' +
      ptsBox(
        Object.assign(at, { attrs: attrs, n: x.n }),
        given,
        Number(x.q.points) || 0,
        'Points for Question ' + x.n + ', ' + v.s.name,
      ) +
      '</div>'
    );
  }

  /** The comment on an answer and its switch, For the Student by default. @param {any} v @param {any} x */
  function _note(v, x) {
    if (!x.noteOpen) return '';
    return noteBox({
      ns: 'qg',
      note: 'note',
      who: 'who',
      attrs: ' data-attempt="' + esc(v.attempt) + '" data-q="' + esc(x.q.id) + '"',
      onlyMe: x.review ? !!x.review.note_only_me : !!x.onlyMe,
      label: 'Comment for ' + v.s.first + ' on Question ' + x.n,
      text: x.review && x.review.note ? x.review.note : '',
    });
  }

  /** How an answer was marked: the mark, and its points or what holds them back. A Complete/Incomplete quiz marks nothing.
   * @param {any} v @param {any} x */
  function _marked(v, x) {
    const { q, r } = x;
    if (v.kind === 'mark') return { mark: '', fig: '' };
    if (quizByLevel(q) && r.result !== 'out')
      return {
        mark: G.QuizCardLevel.mark(r),
        fig: r.result === 'waiting' ? '<span class="quiz-grade-chip">To Assess</span>' : G.QuizCardLevel.chip(r.level),
      };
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
          : G.QuizCardFix.chip(v.m, x) +
            (q.for_everyone === 'full_points' ? '<span class="quiz-tag">Full Points for Everyone</span>' : '') +
            '<span class="quiz-grade-qfig">' +
            esc(outOf(r.earned, Number(q.points) || 0)) +
            '</span>',
    };
  }

  /** What the student answered, and the right answer when it was not right. @param {any} v @param {any} x */
  function _said(v, x) {
    const { q, r, a } = x;
    if (v.kind === 'mark' && !(a && String(a.answer).trim()))
      return '<div class="quiz-tag-line"><span class="quiz-tag">Left Blank</span></div>';
    const P = G.QuizResults.parts;
    // With Full Points for everyone the answer is right whatever it was, so the key's answer shows when it was not that.
    // A right fix (Corrections) is the key's answer, so it is not shown again.
    const wrong = (x.plain || r.result) !== 'right' && x.fixed !== 'back';
    const right =
      v.kind !== 'mark' && q.kind !== 'text' && wrong && r.result !== 'out'
        ? '<span class="quiz-right"><span class="quiz-grade-rlabel">Right Answer</span> ' +
          esc(P.rightText(q)) +
          '</span>'
        : '';
    return '<div class="quiz-yours">' + esc(P.answerText(q, a)) + right + '</div>';
  }

  /** Change Points on an answer: the points box while it is open or set, with Back to the Key. On a Text answer it
   * takes the place of the answer's own box, as it counts first. @param {any} v @param {any} x */
  function _changed(v, x) {
    const set = !!x.review && x.review.reason === 'changed';
    if (v.kind === 'mark' || x.r.result === 'out' || !(x.edit || set)) return '';
    const key = ' data-attempt="' + esc(v.attempt) + '" data-q="' + esc(x.q.id) + '"';
    const back = set
      ? _btn('quiz-grade-link', 'data-qq="cback"' + key + _named('Back to the Key', x), 'back', 'Back to the Key')
      : '';
    return _points(v, x, true).replace('</div>', back + '</div>');
  }

  /** Change Points and Doesn't Count on one answer. @param {any} v @param {any} x */
  function _own(v, x) {
    if (v.kind === 'mark' || !x.a || x.q.for_everyone === 'dropped') return '';
    const key = ' data-attempt="' + esc(v.attempt) + '" data-q="' + esc(x.q.id) + '"';
    const out = x.r.result === 'out';
    const edit = x.edit ? 'Done' : 'Change Points';
    const change =
      _byHand(x) || out || quizByLevel(x.q)
        ? ''
        : _btn(
            'quiz-grade-link',
            'data-qq="edit"' + key + ' aria-expanded="' + !!x.edit + '"' + _named(edit, x),
            x.edit ? 'check' : 'pencil',
            edit,
          );
    const own = out ? 'Count It for ' + v.s.first : 'Doesn’t Count for ' + v.s.first;
    return (
      '<span class="quiz-grade-hov">' +
      change +
      _btn('quiz-grade-link', 'data-qq="out"' + key + _named(own, x, ' on'), 'out', own) +
      '</span>'
    );
  }

  /** @param {any} v @param {any} x */
  function _answer(v, x) {
    const { q, a } = x;
    const m = _marked(v, x);
    const asking = v.kind !== 'mark' && x.r.result === 'waiting';
    const attrs = ' data-attempt="' + esc(v.attempt) + '" data-q="' + esc(q.id) + '"';
    const said = x.noteOpen ? 'Remove Comment' : 'Add a Comment';
    const comment = _btn(
      'quiz-grade-link',
      'data-qg="comment"' + attrs + ' aria-expanded="' + x.noteOpen + '"' + _named(said, x),
      x.noteOpen ? 'remove' : 'comment',
      said,
    );
    return (
      '<li class="quiz-ans' +
      (asking ? ' quiz-grade-ask' : '') +
      (x.edit ? ' is-editing' : '') +
      (x.noteOpen ? ' has-note' : '') +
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
      // Given to an older version of the question (list_quiz_tries, 2026120901): the student saw other words.
      (x.a && x.a.before_change === true && BuildFlags.on('quizBlocks')
        ? '<div class="quiz-tag-line"><span class="quiz-tag">Answered Before the Change</span></div>'
        : '') +
      G.QuizCardFix.lines(x) +
      (v.kind !== 'mark' && _byHand(x) && a && x.r.result !== 'out' && !(x.review && x.review.reason === 'changed')
        ? _points(v, x)
        : '') +
      (v.kind !== 'mark' && quizByLevel(q) && a && x.r.result !== 'out'
        ? G.QuizCardLevel.pick(v.attempt, q, a, 'Level for Question ' + x.n + ', ' + v.s.name)
        : '') +
      _changed(v, x) +
      _note(v, x) +
      '<div class="quiz-grade-atools">' +
      comment +
      _own(v, x) +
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

window.QuizCardGradeAnswers = QuizCardGradeAnswers; // bridge until the classic files that read it import it
