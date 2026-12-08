// @ts-check
/* Corrections in a quiz's card (Quiz Answers Board, slice H3; the board's Corrections artboard;
   docs/decisions/2026-12-08-quiz-corrections.md). A student whose quiz came back with answers Not Right may fix them
   once, and say What Went Wrong (s/quiz-fix.js). The card shows each fix on its answer: a chip that says how it went
   (Half Back, All Back or Fixed under None; Fix Not Right), what it was fixed to, in the colour of how it went and in
   words, and What Went Wrong. The card's line says "· N Sent Fixes" in place of "· N Changed", and the list's filter
   "N Students Sent Fixes", when the students whose grades changed are the ones who sent fixes. Update and Return is
   the card's own (teacher/quiz-card-update.js): a fix only moves a suggestion, as any other change does.

   Nothing here works out a grade: how each fix went is calc.js's (_quizFixed, the try's `fixed`). Text reaches the HTML
   only through esc. Dark until the quizCard build switch is on; Corrections itself waits for quizBlocks too. */
window.QuizCardFix = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  /** A right fix's chip, by the quiz's Points Back. */
  const BACK = /** @type {Record<string, string>} */ ({ none: 'Fixed', half: 'Half Back', all: 'All Back' });

  /** The fixes one try's student sent, by question. @param {any} raw a try as list_quiz_tries gives it */
  function byQuestion(raw) {
    /** @type {Record<string, any>} */
    const out = {};
    ((raw && raw.fixes) || []).forEach((/** @type {any} */ f) => (out[f.question_id] = f));
    return out;
  }

  /** The chip beside an answer's points: how the fix went. '' when the answer has no fix that counts.
   * @param {any} m QuizResults.model @param {any} x one answer of the card */
  function chip(m, x) {
    if (!x.fixed) return '';
    const no = x.fixed === 'not_right';
    const word = no ? 'Fix Not Right' : BACK[m.quiz.corrections] || BACK.none;
    return '<span class="quiz-grade-fixchip' + (no ? ' is-no' : '') + '">' + esc(word) + '</span>';
  }

  /** Under the answer: Fixed To (its words, a mark and the colour of how it went) and What Went Wrong.
   * @param {any} x one answer of the card */
  function lines(x) {
    if (!x.fix || !x.fixed) return '';
    const ok = x.fixed === 'back';
    return (
      '<div class="quiz-grade-fix"><div><span class="quiz-grade-rlabel">Fixed To</span> <span class="quiz-grade-fixans' +
      (ok ? ' is-ok' : ' is-no') +
      '">' +
      esc(G.QuizResults.parts.answerText(x.q, x.fix)) +
      '</span></div>' +
      (x.fix.why ? '<div><span class="quiz-grade-rlabel">What Went Wrong</span> ' + esc(x.fix.why) + '</div>' : '') +
      '</div>'
    );
  }

  /** Whether the students whose grades changed are all ones who sent fixes that count. @param {any} m @param {string[]} sids */
  function sentFixes(m, sids) {
    if (!m.quiz.corrections || !sids.length) return false;
    return sids.every(sid => {
      const s = m.students.find((/** @type {any} */ x) => x.sid === sid);
      const counted = s && s.sug.counted;
      return !!counted && Object.keys(counted.fixed || {}).length > 0;
    });
  }

  /** The card line's words for the changed grades: "2 Sent Fixes" or "2 Changed". @param {any} m @param {string[]} sids */
  function lineWords(m, sids) {
    return sids.length + (sentFixes(m, sids) ? ' Sent Fixes' : ' Changed');
  }

  /** The list filter's words: "2 Students Sent Fixes" or "2 Changed Students". @param {any} m @param {string[]} sids */
  function onlyWords(m, sids) {
    const plural = G.QuizCardGradeDraw.kit.plural;
    return sentFixes(m, sids)
      ? plural(sids.length, 'Student', 'Students') + ' Sent Fixes'
      : plural(sids.length, 'Changed Student', 'Changed Students');
  }

  return { byQuestion: byQuestion, chip: chip, lines: lines, lineWords: lineWords, onlyWords: onlyWords };
})();
