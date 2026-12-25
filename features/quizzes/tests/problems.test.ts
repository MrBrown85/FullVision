import { expect, it } from 'vitest';
import type { CompetencyId } from '../../../data-api/ids.ts';
import { toClassId, toCompetencyId, toPictureId, toQuestionId } from '../../../data-api/ids.ts';
import type { MadeQuestion } from '../../../data-api/quizMade.ts';
import { newChoice, newPair, newPassage, newQuestion, newQuiz } from '../../../data-api/quizMade.ts';
import type { MadeOn } from '../model/problems.ts';
import { withSentence } from '../model/kinds.ts';
import { passageProblems, problemsOf, quizProblem } from '../model/problems.ts';

const on: MadeOn = {
  classId: toClassId('c1'),
  scoring: 'points',
  competencyIds: [],
  isAlone: true,
  due: '',
  answered: [],
};
const fields = (question: MadeQuestion, where = on) => problemsOf(question, where).map(({ field }) => field);

it('stops a question with no words, no right answer or points that aren’t whole (B14 C7 D5 D8)', () => {
  expect(fields(newQuestion('choice', null))).toEqual(['prompt', 'choices', 'answer']);
  const number = { ...newQuestion('number', null), prompt: 'How many?', points: '1.5' };
  expect(fields({ ...number, number: { ...number.number, answer: '1,5' } })).toEqual(['answer', 'points']);
});

it('stops an answered question gaining or losing a choice to put in order (K2)', () => {
  const start = { ...newQuestion('order', null), id: toQuestionId('q1'), prompt: 'Order these' };
  const saved = { ...start, choices: [newChoice('One'), newChoice('Two')] };
  const answered = { ...on, answered: [saved] };
  expect(fields({ ...saved, choices: [...saved.choices].reverse() }, answered)).toEqual([]);
  expect(fields({ ...saved, choices: [...saved.choices, newChoice('Three')] }, answered)).toEqual(['items']);
});

it('stops a quiz for groups, on a rubric, or worth nothing on Points (A11 A12 B8 B9)', () => {
  const quiz = newQuiz(newQuestion('choice', null));
  expect(quizProblem(quiz, on)).toBe('');
  expect(quizProblem(quiz, { ...on, isAlone: false })).toMatch(/working on their own/);
  expect(quizProblem(quiz, { ...on, scoring: 'other' })).toMatch(/scored by Competencies/);
  expect(quizProblem({ ...quiz, questions: [] }, on)).toMatch(/^Add a question/);
  const free = { ...quiz, questions: quiz.questions.map(question => ({ ...question, points: '0' })) };
  expect(quizProblem(free, on)).toMatch(/some points/);
});

/** What stops a question that is finished but for this. */
const stops = (kind: MadeQuestion['kind'], more: (start: MadeQuestion) => Partial<MadeQuestion>, where = on) => {
  const start = { ...newQuestion(kind, null), prompt: 'Ask' };
  return fields({ ...start, ...more(start) }, where).join();
};

it('stops each kind that its key can’t mark (D6 E7 E12 F3 F5 F9 G6 G7 H12)', () => {
  expect(stops('true_false', () => ({}))).toBe('answer');
  expect(stops('true_false', () => ({ isTrue: false }))).toBe('');

  const sentence = (words: string, also = '') =>
    stops('blanks', ({ blanks }) => {
      const made = withSentence(blanks, words);
      return { blanks: { ...made, blanks: made.blanks.map(blank => ({ ...blank, also })) } };
    });
  expect(
    ['A [root].', 'A root.', 'A [].', 'A [root.', `[a]${'x'.repeat(1001)}[b]`].map(each => sentence(each)),
  ).toEqual(['', 'sentence', 'sentence', 'sentence', 'sentence']);
  expect(sentence('[a] '.repeat(21))).toBe('sentence');
  const others = (count: number) => Array.from({ length: count }, (_, at) => `word${at}`).join(', ');
  expect([sentence('A [root].', others(19)), sentence('A [root].', others(20))]).toEqual(['', 'also']);

  const matches = (all: readonly string[], extra: string | null = null, canRepeat = false) =>
    stops('match', ({ matching }) => ({
      matching: {
        ...matching,
        canRepeat,
        pairs: all.map((match, at) => ({ ...newPair(), prompt: `Prompt ${at}`, match })),
        extras: extra === null ? [] : [newChoice(extra)],
      },
    }));
  expect([matches(['a', 'b']), matches(['a', 'a']), matches(['a', 'a'], null, true)]).toEqual(['', 'pairs', '']);
  expect([matches(['a', 'b'], 'a'), matches(['a', 'b'], ' '), matches(['a', 'b'], 'c')]).toEqual([
    'extras',
    'extras',
    '',
  ]);

  const items = (...all: readonly string[]) => stops('order', () => ({ choices: all.map(newChoice) }));
  expect([items('One', 'Two'), items('One', 'One '), items('One', '')]).toEqual(['', 'items', 'items']);

  const skill = toCompetencyId('t1');
  const levels = { ...on, scoring: 'competencies', competencyIds: [skill] } as const;
  const byLevel = (descriptors: readonly string[], competencyId: CompetencyId | null = skill, where: MadeOn = levels) =>
    stops('text', ({ text }) => ({ competencyId, text: { ...text, isByLevel: true, descriptors } }), where);
  const full = ['a', 'b', 'c', 'd'];
  expect([byLevel(full), byLevel(['a', 'b', 'c', '']), byLevel(full, null)]).toEqual(['', 'levels', 'competency']);
  expect(byLevel(full, skill, { ...levels, scoring: 'points' })).toBe('assessedBy');

  const picture = (description: string) => stops('text', () => ({ picture: { id: toPictureId('p1'), description } }));
  expect([picture(' '), picture('A leaf')]).toEqual(['description', '']);
});

it('keeps an answered number’s unit, and two pairs that share a match the same (K3 K13)', () => {
  const number = { ...newQuestion('number', null), id: toQuestionId('q1'), prompt: 'How long?' };
  const saved = { ...number, number: { ...number.number, answer: '12', unit: 'cm' } };
  const answered = { ...on, answered: [saved] };
  const unit = (to: string) => fields({ ...saved, number: { ...saved.number, unit: to } }, answered).join();
  expect([unit('centimetres'), unit(' ')]).toEqual(['', 'unit']);

  const start = newQuestion('match', null);
  const pair = (prompt: string, match: string) => ({ ...newPair(), prompt, match, savedMatch: 'm1' });
  const pairs = [pair('Oak', 'Tree'), pair('Elm', 'Tree')];
  const match = {
    ...start,
    id: toQuestionId('q2'),
    prompt: 'Match',
    matching: { ...start.matching, canRepeat: true, pairs },
  };
  const reworded = (words: readonly string[]) => {
    const now = pairs.map((each, at) => ({ ...each, match: words[at] ?? '' }));
    const { matching } = match;
    return problemsOf({ ...match, matching: { ...matching, pairs: now } }, { ...on, answered: [match] });
  };
  expect(reworded(['Plant', 'Plant'])).toEqual([]);
  expect(reworded(['Plant', 'Tree'])[0]?.words).toMatch(/pairs 1 and 2 keep the match they share/);
});

it('says what a passage is missing (H4)', () => {
  const passage = newPassage();
  const quiz = (more: Partial<typeof passage>, passageId: string | null) => ({
    ...newQuiz({ ...newQuestion('choice', null), passageId }),
    passages: [{ ...passage, ...more }],
  });
  const missing = (made: ReturnType<typeof quiz>) =>
    Object.entries(passageProblems(made, passage.id)).flatMap(([field, words]) => (words ? field : []));
  expect(missing(quiz({}, null))).toEqual(['title', 'text', 'questions']);
  const whole = quiz({ title: 'Soil', text: 'Soil holds water.' }, passage.id);
  expect(missing(whole)).toEqual([]);
  expect([quizProblem(whole, on), quizProblem(quiz({ title: 'Soil' }, passage.id), on)]).toEqual([
    '',
    'Finish each passage: its title, the passage, and a question under it.',
  ]);
});
