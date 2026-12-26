// @ts-check
/* Writes Later on the student's page (Quiz Answers Board, slice H2; migrations/2026120801_quiz_writes_later.sql).

   - A student the teacher gave a later day: `quiz-list` says writes_on (the day) and, while it is still to come,
     opens_on. The card is dated by that day, so it sits in Coming Up until then, and in place of a quiz button it
     says "Opens Dec 9" (mark, called by s/quiz.js's quizMarks; s/page-view.js draws the line).
   - A quiz given back while a classmate still has to write it: `quiz-result` says wait, with the student's own answers
     and nothing of right or wrong (the board's PhoneHeld). The returned view says so above them (held, called by
     s/quiz-view.js). Nothing here knows a right answer or works out a grade. Text reaches the HTML only through esc. */
import { esc } from '../shared/html.ts';
import type { QzBack } from './quiz-model.ts';

export const StudentQuizLater = (function () {
  'use strict';

  const DAY = /^\d{4}-\d{2}-\d{2}$/;

  /** Demo Mode's sample with a later day (a test or a tour calls demoLater; nothing else sets it): quiz-list's two days
   * for one piece.*/
  let demoDays: { aid: string; writes_on: string; opens_on: string | null } | null = null;
  function demoLater(aid: string, writes: string, opens: string | null) {
    demoDays = aid ? { aid: aid, writes_on: writes, opens_on: opens } : null;
  }

  /** A day as a date ("YYYY-MM-DD"), or ''.*/
  function day(v: unknown) {
    return typeof v === 'string' && DAY.test(v) ? v : '';
  }

  /**
   * A quiz-list entry's day put on its card: the card is dated by the student's own day, and while that day is still to
   * come it gets "Opens <day>" (quizOpensOn) in place of a button. True when it is not open yet.
   * @param p a card of the view @param it its quiz-list entry
   */
  function mark(p: SvPiece, it: StudentQuizListRow | null | undefined) {
    if (!it) return false;
    if (demoDays && demoDays.aid === p.id) it = Object.assign({}, it, demoDays);
    const writes = day(it.writes_on);
    const opens = day(it.opens_on);
    if (writes) p.dueDate = writes;
    p.quizOpensOn = opens;
    return !!opens;
  }

  /** "Dec 9", as the card writes a day.*/
  function shortDay(d: string) {
    const at = new Date(d + 'T12:00:00');
    return isNaN(at.getTime()) ? d : at.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  }

  /** The words on a card whose quiz opens later: "Opens Dec 9".*/
  function opensWords(p: SvPiece) {
    return p && p.quizOpensOn ? 'Opens ' + shortDay(p.quizOpensOn) : '';
  }

  const CLOCK =
    '<svg class="sp-quiz-held-ic" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="6.25"></circle><path d="M8 4.75V8l2.25 1.5"></path></svg>';

  /** Above the student's own answers while the answers wait: when they will see which were right. '' otherwise.
   * @param b the returned view (StudentQuizModel.resultFrom) */
  function held(b: QzBack | null | undefined) {
    if (!b || !b.wait) return '';
    const what = b.shows === 'answers' ? 'which were right, and the right answers,' : 'which were right';
    return (
      '<p class="sp-quiz-held">' +
      CLOCK +
      '<span>' +
      esc('You will see ' + what + ' after everyone has written the quiz.') +
      '</span></p>'
    );
  }

  /** Demo Mode's sample given back while a classmate still writes it: as quiz_result answers then, wait and each question
   * with the student's own answer alone. @param out the returned view*/
  function demo(out: StudentRouteReply, wait: boolean): StudentRouteReply {
    if (!wait || !out.questions) return out;
    const keep = ['id', 'number', 'kind', 'prompt', 'points', 'multiple', 'choices', 'your_answer'];
    return Object.assign({}, out, {
      wait: true,
      questions: out.questions.map(function (q) {
        const one: Record<string, unknown> = {};
        keep.forEach(function (k) {
          one[k] = (q as Record<string, unknown>)[k];
        });
        return one as StudentQuizRawQuestion;
      }),
    });
  }

  /** A returned quiz the student can still answer: reopened after its return, or returned with a try left. The try comes
   * first, in place of View Quiz, and its results wait for it. True when there is one. */
  function again(p: SvPiece, mayAnswer?: boolean, hasOpenTry?: boolean): boolean {
    if (!mayAnswer) return false;
    p.quiz = p.quizReturned = true;
    p.quizWord = hasOpenTry ? 'Continue Quiz' : 'Retake Quiz';
    return true;
  }

  return { again: again, mark: mark, opensWords: opensWords, held: held, demo: demo, demoLater: demoLater };
})();

window.StudentQuizLater = StudentQuizLater; // bridge until the classic files that read it import it
