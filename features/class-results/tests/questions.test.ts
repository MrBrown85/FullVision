import { expect, it } from 'vitest';
import { toQuestionId } from '../../../data-api/ids.ts';
import type { QuestionResult } from '../../../data-api/quizResults.ts';
import { questionSpoken, shareWords } from '../model/questions.ts';

const result: QuestionResult = {
  id: toQuestionId('q1'),
  number: 2,
  prompt: 'What takes up water?',
  passage: '',
  picture: null,
  competency: '',
  isDropped: false,
  isFullPoints: false,
  right: 3,
  partly: 0,
  wrong: 1,
  waiting: 2,
  levels: [],
  percent: 75,
  mostWrong: { words: 'Stem', count: 1 },
};

it('says a question’s results in one sentence, and never a share right by level or on one dropped (Y2 Y4 Y5 Y8)', () => {
  expect(questionSpoken(result)).toBe(
    'Question 2, What takes up water?. 3 Right, 0 Partly Right, 1 Not Right, 2 to Assess, 75% right. ' +
      'Most Picked Wrong: “Stem” (1). Open this question',
  );
  expect(questionSpoken({ ...result, isDropped: true })).toBe(
    'Question 2, What takes up water?. Dropped. Open this question',
  );
  const levels = [{ level: 1, name: 'Emerging', count: 4 }];
  const byLevel = questionSpoken({ ...result, levels, percent: null, mostWrong: null, waiting: 0 });
  expect(byLevel).toBe('Question 2, What takes up water?. 4 Emerging, 1 No Answer. Open this question');
  expect(shareWords({ ...result, percent: null })).toBe('–');
});
