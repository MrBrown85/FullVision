// What the quiz's card on the form says over its questions, and what it asks.
import type { CompetencyId } from '../../../data-api/ids.ts';
import type { MadeQuiz } from '../../../data-api/quizMade.ts';
import type { QuizCompetency } from '../../../data-api/quizMaking.ts';
import { plural } from './card.ts';
import { totalPoints } from './problems.ts';

/** "3 Questions, 4 Points · 12 Answered". */
export const madeHead = (quiz: MadeQuiz, sent: number): string =>
  `${plural(quiz.questions.length, 'Question')}, ${plural(totalPoints(quiz), 'Point')}${sent ? ` · ${sent} Answered` : ''}`;

export const showingWords = (only: CompetencyId | 'none', competencies: readonly QuizCompetency[]): string =>
  `Showing ${only === 'none' ? 'Questions With No Competency' : (competencies.find(({ id }) => id === only)?.name ?? '')}`;

export const takeOffAsk = (quiz: MadeQuiz) => ({
  title: 'Take the Quiz Off?',
  message: `This assessment’s ${plural(quiz.questions.length, 'question')} and their right answers are removed when you save it.`,
  yes: 'Take It Off',
  isDanger: true,
});

export const keepMineAsk = {
  title: 'Keep Your Questions?',
  message: 'Your questions are saved over the ones saved somewhere else when you save this assessment.',
  yes: 'Keep Mine',
} as const;
