/**
 * By Question on the Class Results panel (Quiz Answers Board, slice G9): the per-question numbers.
 * Built over calc.js's quizSuggestions, as QuizResults.model does, so a counted try is the one the
 * results screen counts.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';

const Q = [
  {
    id: 'q1',
    kind: 'choice',
    prompt: 'Which is a producer?',
    points: 1,
    tag_id: 't1',
    choices: [
      { id: 'a', text: 'Fern' },
      { id: 'b', text: 'Fox' },
      { id: 'c', text: 'Worm' },
    ],
    key: { answer: ['a'] },
  },
  { id: 'q2', kind: 'true_false', prompt: 'Plants eat soil.', points: 1, tag_id: null, key: { answer: false } },
  { id: 'q3', kind: 'text', prompt: 'Explain it.', points: 2, tag_id: 't1', key: {} },
];
const tag = { id: 't1', code: 'PA1', name: 'Plants' };
const sent = '2026-10-10T10:00:00Z';
const tryOf = (id, n, answers) => ({ attempt_id: id, try: n, sent_at: sent, answers });
const ans = (q1, q2, q3) => [
  { question_id: 'q1', answer: [q1] },
  { question_id: 'q2', answer: q2 },
  { question_id: 'q3', answer: 'because', given_points: q3 },
];

function model(students, settings) {
  return {
    questions: Q,
    tags: [tag],
    students: students.map(tries => ({
      sug: quizSuggestions(Q, null, tries, Object.assign({ tries: 1, counts: 'best' }, settings)),
      row: { tries },
    })),
  };
}

describe('ClassResultsQuiz.stats', () => {
  const m = model([
    [tryOf('s1', 1, ans('a', false, 2))], // right, right, right
    [tryOf('s2', 1, ans('b', true, 1))], // wrong (Fox), wrong (True), partly
    [tryOf('s3', 1, ans('b', false, null))], // wrong (Fox), right, waiting
    [tryOf('s4', 1, ans('c', false, 0))], // wrong (Worm), right, wrong
    [], // sent nothing
  ]);
  const rows = ClassResultsQuiz.stats(m);

  it('counts Right, Partly Right and Not Right in quiz order, with the competency', () => {
    expect(rows.map(r => r.n)).toEqual([1, 2, 3]);
    expect(rows[0]).toMatchObject({ right: 1, partly: 0, wrong: 3, waiting: 0, pct: 25, tag: 'PA1' });
    expect(rows[1]).toMatchObject({ right: 3, wrong: 1, pct: 75, tag: 'No Competency' });
    expect(rows[2]).toMatchObject({ right: 1, partly: 1, wrong: 1, waiting: 1, pct: 33 });
  });
  it('names the most picked wrong answer, with its count', () => {
    expect(rows[0].top).toEqual({ text: 'Fox', count: 2 });
    expect(rows[1].top).toEqual({ text: 'True', count: 1 });
  });
  it('shows no wrong answer for a Text question, and the Text answer waiting', () => {
    expect(rows[2].top).toBe(null);
    expect(rows[2].waiting).toBe(1);
  });
  it('gives no share right when nothing is assessed yet', () => {
    const w = ClassResultsQuiz.stats(model([[tryOf('x', 1, ans('a', false, null))]]));
    expect(w[2]).toMatchObject({ waiting: 1, pct: null, right: 0 });
  });
});

describe('the counted try', () => {
  const twice = [tryOf('t1', 1, ans('a', false, 2)), tryOf('t2', 2, ans('b', true, 0))];
  it('is the higher total when the quiz counts the Best of two tries', () => {
    const r = ClassResultsQuiz.stats(model([twice], { tries: 2, counts: 'best' }));
    expect(r[0]).toMatchObject({ right: 1, wrong: 0 });
    expect(r[1]).toMatchObject({ right: 1, wrong: 0 });
  });
  it('is the last try sent when the quiz counts the Latest', () => {
    const r = ClassResultsQuiz.stats(model([twice], { tries: 2, counts: 'latest' }));
    expect(r[0]).toMatchObject({ right: 0, wrong: 1, top: { text: 'Fox', count: 1 } });
    expect(r[1]).toMatchObject({ right: 0, wrong: 1 });
  });
});
