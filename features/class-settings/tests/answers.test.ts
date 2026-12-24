import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Given, Sent } from '../../../data-api/reflectAnswers.ts';
import { questionOf } from '../../../data-api/reflectQuestions.ts';
import { asked, countAnswers } from '../model/answers.ts';

const given = (some: Partial<Given>): Given => ({
  words: '',
  number: null,
  picks: [],
  order: [],
  columns: {},
  steps: [],
  ...some,
});
const answer = (name: string, some: Partial<Given>, at = '2026-11-01') => ({
  studentId: toStudentId(name),
  at,
  given: given(some),
});
const same = (id: string) => id;

it('counts every option, most chosen first, with what was typed under Other last (N4, N16)', () => {
  const question = questionOf({ id: 'q', kind: 'choice', options: { choices: ['A', 'B', 'C'], other: true } });
  const answers = [answer('x', { picks: ['B', 'My own'] }), answer('y', { picks: ['B'] })];
  const counted = countAnswers(question, answers, same);
  expect(counted).toMatchObject({
    bars: [
      { name: 'B', students: ['x', 'y'] },
      { name: 'A', students: [] },
      { name: 'C', students: [] },
      { name: 'Other', students: ['x'] },
    ],
    more: [{ studentId: 'x', words: 'My own' }],
  });
});

it('counts a rating at each step, highest first, with no average (N5)', () => {
  const question = questionOf({ id: 'q', kind: 'rating', options: { levels: 3, low: 'Lost', high: 'Sure' } });
  const counted = countAnswers(question, [answer('x', { number: 1 }), answer('y', { number: 3 })], same);
  expect(counted).toMatchObject({
    bars: [{ name: '3 · Sure' }, { name: '2', students: [] }, { name: '1 · Lost', students: ['x'] }],
  });
});

it('lists answers to a question since taken out, last (N10)', () => {
  const sent: Sent[] = [
    { studentId: toStudentId('x'), at: '', answers: new Map([['gone', given({ words: 'Still here' })]]) },
  ];
  const { live, removed } = asked([questionOf({ id: 'q', kind: 'text', prompt: 'Now' })], sent);
  expect(live.map(({ number, answers }) => [number, answers.length])).toEqual([[1, 0]]);
  expect(removed[0]?.answers[0]?.given.words).toBe('Still here');
});
