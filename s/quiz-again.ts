/* A returned quiz the student can still answer: reopened after its return, or returned with a try left. The try comes
   first, in place of View Quiz, and its results wait for it; View Quiz comes only once `quiz-result` has said it is back (s/quiz.ts; teacher/preview-student.ts). */
export function quizAgain(p: SvPiece, mayAnswer?: boolean, hasOpenTry?: boolean): boolean {
  if (!mayAnswer) return false;
  p.quiz = p.quizReturned = true;
  p.quizWord = hasOpenTry ? 'Continue Quiz' : 'Retake Quiz';
  return true;
}
