// The kinds of question a quiz has, and how much each holds.
import type { CompetencyId } from '../../../data-api/ids.ts';
import type { MadeBlanks, MadeQuestion, QuizQuestionKind } from '../../../data-api/quizMade.ts';
import { newChoice, newQuestion } from '../../../data-api/quizMade.ts';
import { blankAnswers, blankWords, quizWords } from '../../../data-api/quizSentence.ts';
import { acceptedAnswers } from '../../../data-api/quizMadeSave.ts';

/** The most of each thing, as the server takes it. */
export const MOST = {
  questions: 100,
  passages: 50,
  prompt: 1000,
  explanation: 500,
  /** A choice, an item, a prompt or a match. */
  choice: 300,
  choices: 20,
  pairs: 20,
  answer: 200,
  answers: 20,
  also: 300,
  blanks: 20,
  between: 1000,
  sentence: 4000,
  unit: 20,
  number: 1e12,
  points: 100,
  total: 9999,
  passageTitle: 200,
  passageText: 10_000,
  description: 300,
} as const;

/** The fewest choices, items or pairs. */
export const FEWEST = 2;

interface KindName {
  readonly kind: QuizQuestionKind;
  readonly name: string;
}

/** The two teachers use most come first. */
export const KINDS: readonly KindName[] = [
  { kind: 'choice', name: 'Choice' },
  { kind: 'short', name: 'Short Answer' },
  { kind: 'true_false', name: 'True or False' },
  { kind: 'number', name: 'Number' },
  { kind: 'text', name: 'Text' },
  { kind: 'blanks', name: 'Fill in the Blanks' },
  { kind: 'match', name: 'Matching' },
  { kind: 'order', name: 'Ordering' },
];

export const kindName = (kind: QuizQuestionKind): string => KINDS.find(each => each.kind === kind)?.name ?? '';

/** Another kind, with what still fits: a Choice's choices are an Ordering's items. What was written in the last kind is
    there when the teacher goes back. */
export function withKind(question: MadeQuestion, kind: QuizQuestionKind): MadeQuestion {
  const isListed = kind === 'choice' || kind === 'order';
  const { choices } = question;
  const filled =
    isListed && choices.length < FEWEST ? [...choices, newChoice(), newChoice()].slice(0, FEWEST) : choices;
  return { ...question, kind, choices: filled, isMultiple: kind === 'choice' && question.isMultiple };
}

/** A copy: new choices, with the right one the same place. */
export function copyOf(question: MadeQuestion): MadeQuestion {
  const { key } = newQuestion(question.kind, null);
  const choices = question.choices.map(({ text }) => newChoice(text));
  const isRight = (at: number) => question.right.includes(question.choices[at]?.id ?? '');
  return { ...question, key, id: null, choices, right: choices.filter((_, at) => isRight(at)).map(({ id }) => id) };
}

/** Back to one right answer keeps the first marked. */
export const withMultiple = (question: MadeQuestion, isMultiple: boolean): MadeQuestion => ({
  ...question,
  isMultiple,
  right: isMultiple ? question.right : question.right.slice(0, 1),
});

export function withRight(question: MadeQuestion, id: string): MadeQuestion {
  const { right, isMultiple } = question;
  if (!isMultiple) return { ...question, right: [id] };
  return { ...question, right: right.includes(id) ? right.filter(each => each !== id) : [...right, id] };
}

export const withoutChoice = (question: MadeQuestion, id: string): MadeQuestion => ({
  ...question,
  choices: question.choices.filter(choice => choice.id !== id),
  right: question.right.filter(each => each !== id),
});

/** The sentence as typed. Each blank keeps its answers, found by its word, then by its place among those left. */
export function withSentence(blanks: MadeBlanks, sentence: string): MadeBlanks {
  const was = blankWords(blanks.sentence).map((word, at) => ({ word, blank: blanks.blanks[at] }));
  const left = [...was];
  const take = (at: number) => left.splice(at, 1)[0]?.blank;
  const found = blankWords(sentence).map(word => {
    const at = left.findIndex(each => each.word === word);
    return at < 0 ? undefined : take(at);
  });
  return { ...blanks, sentence, blanks: found.map(blank => blank ?? take(0) ?? { id: newChoice().id, also: '' }) };
}

/** Make a Blank: brackets round what is selected, or the word at the cursor. Null when that is nothing, or has one. */
export function withBlank(sentence: string, from: number, to: number): { sentence: string; cursor: number } | null {
  const isWord = (at: number) => /[\p{L}\p{N}'’-]/u.test(sentence[at] ?? '');
  const isSpace = (at: number) => /\s/.test(sentence[at] ?? '');
  let [start, end] = [from, to];
  if (start === end) {
    while (start > 0 && isWord(start - 1)) start -= 1;
    while (end < sentence.length && isWord(end)) end += 1;
  }
  while (start < end && isSpace(start)) start += 1;
  while (end > start && isSpace(end - 1)) end -= 1;
  const words = sentence.slice(start, end);
  if (!words || /[[\]]/.test(words)) return null;
  return { sentence: `${sentence.slice(0, start)}[${words}]${sentence.slice(end)}`, cursor: end + 2 };
}

/** The assessment's competency with the fewest questions. */
export function thinnest(questions: readonly MadeQuestion[], ids: readonly CompetencyId[]): CompetencyId | null {
  const count = (id: CompetencyId) => questions.filter(({ competencyId }) => competencyId === id).length;
  return ids.reduce<CompetencyId | null>((best, id) => (best === null || count(id) < count(best) ? id : best), null);
}

/** What a score is read from, to tell whether a new key moves any. */
export function keyOf(question: MadeQuestion): string {
  const { kind, right, isTrue, number, short, blanks, matching, choices, text, isPartial } = question;
  const items = choices.map(({ id, text: words }) => [id, quizWords(words)]);
  const answers = blankWords(blanks.sentence).map((word, at) => blankAnswers(word, blanks.blanks[at]?.also ?? ''));
  const parts: Readonly<Record<QuizQuestionKind, unknown>> = {
    choice: [...right].sort(),
    true_false: isTrue,
    number: { ...number, answer: number.answer.trim(), within: number.within.trim(), unit: quizWords(number.unit) },
    short: [[...acceptedAnswers(short.answers)].sort(), short.spelling, short.others],
    blanks: [answers, blanks.spelling, blanks.hasBank],
    match: matching,
    order: [items, isPartial],
    text: [text.isByLevel, text.descriptors],
  };
  return JSON.stringify([kind, parts[kind]]);
}
