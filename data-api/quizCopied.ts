// What a teacher is told once work with a quiz was copied to another class.
import type { QuizCopied } from './classCopies.ts';

/** What did not come across with the quiz. '' for nothing. */
export const quizCopiedWords = (quizzes: readonly QuizCopied[]): string =>
  quizzes
    .flatMap(quiz => {
      if (!quiz) return [];
      const { className, unmatched, isRefused } = quiz;
      if (isRefused) return `The quiz did not come along because ${className} can’t take quizzes right now.`;
      if (unmatched === 1)
        return `1 quiz question is set to Counts Toward No Competency in ${className}, because its competency isn’t there.`;
      return unmatched
        ? `${unmatched} quiz questions are set to Counts Toward No Competency in ${className}, because their competencies aren’t there.`
        : [];
    })
    .join(' ');
