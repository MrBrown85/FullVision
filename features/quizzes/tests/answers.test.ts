import { expect, it } from 'vitest';
import { toAttemptId, toQuestionId } from '../../../data-api/ids.ts';
import type { QuizAnswer } from '../../../data-api/quizMarks.ts';
import { fixWords, overWords, saidWords, signOf } from '../model/answers.ts';

const answer: QuizAnswer = {
  id: toQuestionId('q1'),
  number: 1,
  prompt: 'Ask',
  said: '',
  mark: { result: 'wrong', points: '0 / 2', level: 0, levelName: '', rightAnswer: 'Roots', isFullPoints: false },
  fix: { said: 'Roots', why: 'Slip', result: 'right' },
  work: {
    attemptId: toAttemptId('t1'),
    worth: 2,
    takes: 'points',
    given: 5,
    isChanged: false,
    canChange: false,
    canLeaveOut: true,
    descriptors: [],
    note: { text: '', onlyMe: false },
    isBeforeChange: false,
  },
};

it('names a mark, and says how a fix went and when points were given for more (O2 V5 V11 X10)', () => {
  expect(signOf('level', 3)).toEqual({ sign: '', name: 'Proficient' });
  expect([saidWords(answer, true), saidWords(answer, false)]).toEqual(['No answer', 'Left Blank']);
  expect([fixWords(answer, 'half'), fixWords(answer, 'nothing')]).toEqual(['Half Back', 'Fixed']);
  expect(fixWords({ ...answer, fix: { said: '', why: '', result: 'ignored' } }, 'half')).toBe('');
  expect(overWords(answer)).toMatch(/^Assessed 5 .* It counts 2 /);
  expect(overWords({ ...answer, work: { ...answer.work, given: 2 } })).toBe('');
});
