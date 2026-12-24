// What each press and each box of a quiz being made does, by its name. What is typed or picked comes as text, and `at` is
// the choice, pair or place it is about.
import type { MadeQuestion, MadeSpelling, QuizQuestionKind } from '../../../data-api/quizMade.ts';
import { newChoice, newPair } from '../../../data-api/quizMade.ts';
import { madePoints } from '../../../data-api/quizMadeSave.ts';
import { readLevelWording } from '../../../data-api/quizWording.ts';
import { KINDS, MOST, withKind, withMultiple, withoutChoice, withRight, withSentence } from '../model/kinds.ts';
import type { MadeOn } from '../model/problems.ts';
import { answeredAs } from '../model/problems.ts';

const NAMES = [
  'prompt',
  'explanation',
  'points',
  'pointsStep',
  'competency',
  'kind',
  'byLevel',
  'multiple',
  'choiceText',
  'choiceAdd',
  'choiceRemove',
  'choiceMove',
  'choiceRight',
  'isTrue',
  'numberAnswer',
  'numberWithin',
  'numberUnit',
  'fractions',
  'needsUnit',
  'missingUnit',
  'answerText',
  'answerAdd',
  'answerRemove',
  'spelling',
  'others',
  'sentence',
  'also',
  'hasBank',
  'pairPrompt',
  'pairMatch',
  'pairAdd',
  'pairRemove',
  'extraText',
  'extraAdd',
  'extraRemove',
  'canRepeat',
  'isEach',
  'isPartial',
  'isLong',
  'descriptor',
  'pictureRemove',
  'pictureWords',
] as const;
export type QuestionDoes = (typeof NAMES)[number];

type Does = (question: MadeQuestion, text: string, at: string, on: MadeOn) => MadeQuestion;
type Part = Partial<Readonly<Record<QuestionDoes, Does>>>;

const isOn = (text: string): boolean => text === 'on';
const unsure = (text: string) => (text === 'wrong' ? 'wrong' : 'assess');
export const kindOf = (text: string): QuizQuestionKind => KINDS.find(({ kind }) => kind === text)?.kind ?? 'choice';

const reworded = <T extends { readonly id: string }>(list: readonly T[], id: string, to: Partial<T>): readonly T[] =>
  list.map(each => (each.id === id ? { ...each, ...to } : each));
const without = <T extends { readonly id: string }>(list: readonly T[], id: string): readonly T[] =>
  list.filter(each => each.id !== id);

/** An item one place up or down. */
function movedBy<T extends { readonly id: string }>(list: readonly T[], id: string, by: number): readonly T[] {
  const at = list.findIndex(each => each.id === id);
  const [item, other] = [list[at], list[at + by]];
  return item && other ? list.map(each => (each === item ? other : each === other ? item : each)) : list;
}

/** Points, or a level for the whole answer. */
function byLevel(question: MadeQuestion, isByLevel: boolean): MadeQuestion {
  const points = question.points === '0' && !isByLevel ? '1' : question.points; // a saved one had none
  return { ...question, points, text: { ...question.text, isByLevel } };
}

const ABOUT: Part = {
  prompt: (question, prompt) => ({ ...question, prompt }),
  explanation: (question, explanation) => ({ ...question, explanation }),
  points: (question, points) => ({ ...question, points }),
  pointsStep: (question, by) => {
    const points = (madePoints(question) ?? 0) + Number(by);
    return { ...question, points: String(Math.min(MOST.points, Math.max(0, points))) };
  },
  competency: (question, id, _, { competencyIds }) => ({
    ...question,
    competencyId: competencyIds.find(each => each === id) ?? null,
  }),
  kind: (question, kind, _, on) => (answeredAs(on, question.id) ? question : withKind(question, kindOf(kind))),
  byLevel: (question, text) => byLevel(question, isOn(text)),
  pictureRemove: question => ({ ...question, picture: null }),
  pictureWords: (question, description) => ({
    ...question,
    picture: question.picture && { ...question.picture, description },
  }),
};

const CHOICES: Part = {
  multiple: (question, text) => withMultiple(question, isOn(text)),
  choiceText: (question, text, id) => ({ ...question, choices: reworded(question.choices, id, { text }) }),
  choiceAdd: question => ({ ...question, choices: [...question.choices, newChoice()] }),
  choiceRemove: (question, _, id) => withoutChoice(question, id),
  choiceMove: (question, by, id) => ({ ...question, choices: movedBy(question.choices, id, Number(by)) }),
  choiceRight: (question, _, id) => withRight(question, id),
  isTrue: (question, text) => ({ ...question, isTrue: isOn(text) }),
  isPartial: (question, text) => ({ ...question, isPartial: isOn(text) }),
};

const NUMBER: Part = {
  numberAnswer: (question, answer) => ({ ...question, number: { ...question.number, answer } }),
  numberWithin: (question, within) => ({ ...question, number: { ...question.number, within } }),
  numberUnit: (question, unit) => ({ ...question, number: { ...question.number, unit } }),
  fractions: (question, text, _, on) => {
    // Saved on with answers, it stays on, so no answer turns wrong.
    const isHeld = answeredAs(on, question.id)?.number.takesFractions === true;
    return { ...question, number: { ...question.number, takesFractions: isHeld || isOn(text) } };
  },
  needsUnit: (question, text) => ({ ...question, number: { ...question.number, needsUnit: isOn(text) } }),
  missingUnit: (question, text) => ({ ...question, number: { ...question.number, missingUnit: unsure(text) } }),
};

/** `at`: capitals, spaces or accents. */
const spelled = (spelling: MadeSpelling, at: string, is: boolean): MadeSpelling => ({
  ignoresCapitals: at === 'capitals' ? is : spelling.ignoresCapitals,
  ignoresSpaces: at === 'spaces' ? is : spelling.ignoresSpaces,
  ignoresAccents: at === 'accents' ? is : spelling.ignoresAccents,
});

const WORDS: Part = {
  answerText: (question, text, at) => {
    const answers = question.short.answers.map((each, place) => (place === Number(at) ? text : each));
    return { ...question, short: { ...question.short, answers } };
  },
  answerAdd: question => ({ ...question, short: { ...question.short, answers: [...question.short.answers, ''] } }),
  answerRemove: (question, _, at) => {
    const answers = question.short.answers.filter((_each, place) => place !== Number(at));
    return { ...question, short: { ...question.short, answers } };
  },
  others: (question, text) => ({ ...question, short: { ...question.short, others: unsure(text) } }),
  spelling: (question, text, at) => {
    const { kind, short, blanks } = question;
    return kind === 'blanks'
      ? { ...question, blanks: { ...blanks, spelling: spelled(blanks.spelling, at, isOn(text)) } }
      : { ...question, short: { ...short, spelling: spelled(short.spelling, at, isOn(text)) } };
  },
  sentence: (question, sentence) => ({ ...question, blanks: withSentence(question.blanks, sentence) }),
  also: (question, also, id) => ({
    ...question,
    blanks: { ...question.blanks, blanks: reworded(question.blanks.blanks, id, { also }) },
  }),
  hasBank: (question, text) => ({ ...question, blanks: { ...question.blanks, hasBank: isOn(text) } }),
  isLong: (question, text) => ({ ...question, text: { ...question.text, isLong: isOn(text) } }),
  descriptor: (question, words, at, { classId }) => {
    const own = question.text.descriptors ?? readLevelWording(classId, question.competencyId).descriptors;
    const descriptors = own.map((each, place) => (place === Number(at) ? words : each));
    return { ...question, text: { ...question.text, descriptors } };
  },
};

const MATCHING: Part = {
  pairPrompt: (question, prompt, id) => ({
    ...question,
    matching: { ...question.matching, pairs: reworded(question.matching.pairs, id, { prompt }) },
  }),
  pairMatch: (question, match, id) => ({
    ...question,
    matching: { ...question.matching, pairs: reworded(question.matching.pairs, id, { match }) },
  }),
  pairAdd: question => ({
    ...question,
    matching: { ...question.matching, pairs: [...question.matching.pairs, newPair()] },
  }),
  pairRemove: (question, _, id) => ({
    ...question,
    matching: { ...question.matching, pairs: without(question.matching.pairs, id) },
  }),
  extraText: (question, text, id) => ({
    ...question,
    matching: { ...question.matching, extras: reworded(question.matching.extras, id, { text }) },
  }),
  extraAdd: question => ({
    ...question,
    matching: { ...question.matching, extras: [...question.matching.extras, newChoice()] },
  }),
  extraRemove: (question, _, id) => ({
    ...question,
    matching: { ...question.matching, extras: without(question.matching.extras, id) },
  }),
  canRepeat: (question, text) => ({ ...question, matching: { ...question.matching, canRepeat: isOn(text) } }),
  isEach: (question, text) => ({ ...question, matching: { ...question.matching, isEach: isOn(text) } }),
};

const DOES: Part = { ...ABOUT, ...CHOICES, ...NUMBER, ...WORDS, ...MATCHING };

export const questionAfter: (does: QuestionDoes, ...rest: Parameters<Does>) => MadeQuestion = (does, ...rest) =>
  DOES[does]?.(...rest) ?? rest[0];
