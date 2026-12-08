/* A test of the phone's counts of sent work (photos, Add Work), whose subject is not the quizzes: GraderQuiz is left
   out while it runs, so the sample quizzes, which the phone counts in To Grade since G8 (teacher-mobile/grade-quiz.js),
   add nothing, and QuizPiece reads a quiz's students still to assess from the class bundle. The phone's quiz counts
   have their own test (tests/mobile-grade-quiz.test.js). */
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
