/* The phone loads no shared/grader-quiz.js (teacher-mobile/index.html): it counts no quiz in To Grade, whatever the
   quizCard switch says, and reads a quiz's students still to assess from the class bundle (QuizPiece). tests/setup.js
   loads the desktop's, so a test of the phone's own counts leaves it out while it runs, as the phone does. */
import { afterAll, beforeAll } from 'vitest';

export function phoneReadsNoQuiz() {
  let kept;
  beforeAll(() => {
    kept = globalThis.GraderQuiz;
    delete globalThis.GraderQuiz;
  });
  afterAll(() => {
    globalThis.GraderQuiz = kept;
  });
}
