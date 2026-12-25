import { expect, it } from 'vitest';
import { questionOf } from '../../../data-api/reflectQuestions.ts';
import { firstMissing, moved, pressed } from '../model/previewAnswers.ts';

it('holds back a reflection with a starred question left, as a student’s page does (M14)', () => {
  const required = true;
  const questions = [
    questionOf({ kind: 'section', prompt: 'Part 1' }),
    questionOf({ kind: 'text', prompt: 'Why?', options: { required } }),
    questionOf({ kind: 'likert', prompt: 'How?', options: { required, statements: ['a', 'b'], choices: ['x', 'y'] } }),
    questionOf({ kind: 'date', prompt: 'When?' }),
  ];
  expect(firstMissing(questions, new Map())).toBe(1);
  expect(firstMissing(questions, new Map([[1, [' ']]]))).toBe(1);
  // Every statement needs its answer.
  const half = new Map([
    [1, ['because']],
    [2, ['x']],
  ]);
  expect(firstMissing(questions, half)).toBe(2);
  expect(firstMissing(questions, half.set(2, ['x', 'y']))).toBe(-1);
  expect([pressed(['a'], 'b', false), pressed(['a'], 'b', true), moved(['a', 'b'], 1, -1)]).toEqual([
    ['b'],
    ['a', 'b'],
    ['b', 'a'],
  ]);
});
