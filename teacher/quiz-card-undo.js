// @ts-check
/* The Undo on a quiz's card after Confirm or an Update (Quiz Answers Board, slice G5): what Grader.confirmQuiz did,
   kept with the drafts it left. A return can't be taken back (docs/decisions/2026-12-05-quiz-no-linked-blocks.md),
   so the Undo goes once one of those drafts is returned. Writes nothing. Dark until the quizCard build switch is on. */
export const QuizCardUndo = (function () {
  'use strict';

  const G = /** @type {any} */ (window);

  /** Keep what Confirm or an Update did on the card, for its Undo; null for none. @param {any} m @param {any} done */
  function keep(m, done) {
    if (done)
      done.drafts = G.GradeState.draftsIn(
        m.cid,
        m.aid,
        m.students.map((/** @type {any} */ s) => s.sid),
      );
    G.QuizCardGrade.state(m.aid).done = done;
  }

  /** What the Undo would take back, while every draft it left is still a draft. @param {any} m @param {any} done */
  function of(m, done) {
    const kept = (/** @type {string} */ sid) => G.GradeState.stateOf(m.cid, sid, m.aid) === G.GradeState.DRAFT;
    return done && done.drafts.every(kept) ? done : null;
  }

  /** The words by the Undo: what an Update said, or "3 levels confirmed." @param {any} v */
  function text(v) {
    const unit = v.kind === 'levels' ? ['level', 'levels'] : ['score', 'scores'];
    return (
      v.undo.said ||
      G.QuizCardGradeDraw.kit.plural(v.undo.set, unit[0], unit[1]) + ' ' + (v.undo.word || 'confirmed') + '.'
    );
  }

  return { keep: keep, of: of, text: text };
})();

window.QuizCardUndo = QuizCardUndo; // bridge until the classic files that read it import it
