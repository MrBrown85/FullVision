// @ts-check
/* Whether a quiz's confirmed marking still stands (Quiz Answers Board, slice G5). A student's confirmed try is the one
   try that carries a marking (confirm_quiz keeps one). It stands only while that try is the one that counts and calc.js
   marks it as it was confirmed. Under Latest tries a later try that marks the very same is not confirmed: Confirm
   marks only the try that counts, so that one is changed until it is. Used by QuizResults.model and the card
   (teacher/quiz-card-update.js); it reads, and writes nothing. */
export const QuizResultsSame = (function () {
  'use strict';

  /* The same marking two ways round: the stored one (jsonb, keys in its own order) and calc.js's. */
  function sameMarked(a: QzMarked | null | undefined, b: QzMarked | null | undefined) {
    if (!a || !b) return !a && !b;
    if (Number(a.earned) !== Number(b.earned) || Number(a.possible) !== Number(b.possible)) return false;
    const qa = a.questions || {};
    const qb = b.questions || {};
    return Object.keys(Object.assign({}, qa, qb)).every(
      id => !!qa[id] && !!qb[id] && Number(qa[id].earned) === Number(qb[id].earned) && qa[id].result === qb[id].result,
    );
  }

  /** True when the try that counts was not the one confirmed, or marks differently now.
   * @param confirmed the try that carries a marking @param sug calc.js's suggestion for the student */
  function changed(confirmed: QuizTryRow, sug: QzSug) {
    if (!sug.counted || confirmed.attempt_id !== sug.counted.attempt_id) return true;
    return !sameMarked(confirmed.marked, sug.marked);
  }

  return { changed: changed, sameMarked: sameMarked };
})();

window.QuizResultsSame = QuizResultsSame; // bridge until the classic files that read it import it
