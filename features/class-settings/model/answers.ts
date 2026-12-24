// See Answers: each question counted for the class. A rating is counted, never averaged.
import type { StudentId } from '../../../data-api/ids.ts';
import type { Given, Sent } from '../../../data-api/reflectAnswers.ts';
import { answerSaid } from '../../../data-api/reflectAnswers.ts';
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { REFLECT_LABELS } from './reflectLabels.ts';

export interface Bar {
  readonly name: string;
  readonly students: readonly StudentId[];
}
export interface Said {
  readonly studentId: StudentId;
  readonly words: string;
}
export type Counted =
  | { readonly kind: 'heading' }
  /** Newest first. */
  | { readonly kind: 'words'; readonly said: readonly Said[] }
  /** `more`: what students typed under Other, or why they chose. */
  | { readonly kind: 'bars'; readonly bars: readonly Bar[]; readonly more: readonly Said[] }
  /** The class's own order, and who put each first. */
  | { readonly kind: 'order'; readonly items: readonly Bar[] }
  | {
      readonly kind: 'grid';
      readonly columns: readonly string[];
      readonly rows: readonly GridRow[];
      readonly most: number;
    }
  | { readonly kind: 'cores'; readonly cores: readonly CoreCount[] };
interface GridRow {
  readonly statement: string;
  readonly cells: readonly Bar[];
}
interface CoreCount {
  readonly name: string;
  readonly bars: readonly Bar[];
  readonly why: readonly Said[];
}

interface Answer {
  readonly studentId: StudentId;
  readonly at: string;
  readonly given: Given;
}

const STEPS = ['Beginning', 'Growing', 'Confident', 'Leading'] as const;

/** Each name with those whose answer has it. None is left out. */
const barsOf = (names: readonly string[], answers: readonly Answer[], has: (given: Given, at: number) => boolean) =>
  names.map((name, at) => ({
    name,
    students: answers.filter(({ given }) => has(given, at)).map(({ studentId }) => studentId),
  }));
const mostFirst = (bars: readonly Bar[]) => [...bars].sort((a, b) => b.students.length - a.students.length);
const saidOf = (answers: readonly Answer[], wordsOf: (given: Given) => string): readonly Said[] =>
  [...answers]
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(({ studentId, given }) => ({ studentId, words: wordsOf(given) }))
    .filter(({ words }) => words);

function countChoice({ choices }: ReflectQuestion, answers: readonly Answer[]): Counted {
  const own = (given: Given) => given.picks.filter(pick => pick && !choices.includes(pick));
  const typed = answers.filter(({ given }) => own(given).length);
  const other = typed.length ? [{ name: REFLECT_LABELS.other, students: typed.map(each => each.studentId) }] : [];
  const bars = mostFirst(barsOf(choices, answers, (given, at) => given.picks.includes(choices[at] ?? '')));
  return { kind: 'bars', bars: [...bars, ...other], more: saidOf(typed, given => own(given).join(', ')) };
}

function countRating({ levels, low, high }: ReflectQuestion, answers: readonly Answer[]): Counted {
  const steps = Array.from({ length: levels }, (_, at) => levels - at);
  const names = steps.map(step => [step, step === levels ? high : step === 1 ? low : ''].filter(Boolean).join(' · '));
  return { kind: 'bars', bars: barsOf(names, answers, (given, at) => given.number === steps[at]), more: [] };
}

function countDates(question: ReflectQuestion, answers: readonly Answer[]): Counted {
  const days = [...new Set(answers.map(({ given }) => given.words))].sort();
  const bars = days.map(day => {
    const those = answers.filter(({ given }) => given.words === day);
    const [first] = those;
    return { name: first ? answerSaid(question, first.given) : day, students: those.map(each => each.studentId) };
  });
  return { kind: 'bars', bars, more: [] };
}

function countOrder({ choices }: ReflectQuestion, answers: readonly Answer[]): Counted {
  const items = barsOf(choices, answers, (given, at) => given.order[0] === choices[at]).map(item => {
    const places = answers.map(({ given }) => given.order.indexOf(item.name)).filter(place => place >= 0);
    const place = places.length ? places.reduce((sum, each) => sum + each, 0) / places.length : Infinity;
    return { ...item, place };
  });
  return {
    kind: 'order',
    items: items.sort((a, b) => a.place - b.place || b.students.length - a.students.length || 0),
  };
}

function countGrid({ statements, columns }: ReflectQuestion, answers: readonly Answer[]): Counted {
  const rows = statements.map(statement => ({
    statement,
    cells: barsOf(columns, answers, (given, at) => given.columns[statement] === columns[at]),
  }));
  const most = Math.max(0, ...rows.flatMap(({ cells }) => cells.map(({ students }) => students.length)));
  return { kind: 'grid', columns, rows, most };
}

function countSteps({ cores }: ReflectQuestion, answers: readonly Answer[], coreName: (id: string) => string): Counted {
  const of = (core: string) => {
    const mine = (given: Given) => given.steps.find(each => each.core === core);
    return {
      name: core && coreName(core),
      bars: barsOf(STEPS, answers, (given, at) => mine(given)?.step === at + 1),
      why: saidOf(answers, given => mine(given)?.why ?? ''),
    };
  };
  return { kind: 'cores', cores: (cores.length ? cores : ['']).map(of) };
}

const setSaid = ({ labels }: ReflectQuestion, { picks, words }: Given): string =>
  picks.length
    ? picks
        .map((pick, at) => pick && [labels[at], pick].filter(Boolean).join(': '))
        .filter(Boolean)
        .join(' · ')
    : words;

export function countAnswers(
  question: ReflectQuestion,
  answers: readonly Answer[],
  coreName: (id: string) => string,
): Counted {
  const { kind, choices, cores } = question;
  if (kind === 'section') return { kind: 'heading' };
  if (kind === 'choice') return countChoice(question, answers);
  if (kind === 'rating') return countRating(question, answers);
  if (kind === 'date') return countDates(question, answers);
  if (kind === 'ranking') return countOrder(question, answers);
  if (kind === 'likert') return countGrid(question, answers);
  if (kind === 'scale4') return countSteps(question, answers, coreName);
  if (kind === 'goal_status') {
    const bars = barsOf(choices, answers, (given, at) =>
      choices.includes(given.words) ? given.words === choices[at] : given.number === at + 1,
    );
    return { kind: 'bars', bars, more: [] };
  }
  if (kind === 'core_pick') {
    const ids = [...new Set([...cores, ...answers.map(({ given }) => given.words)])];
    const bars = barsOf(ids, answers, (given, at) => given.words === ids[at]);
    return { kind: 'bars', bars: mostFirst(bars.map(bar => ({ ...bar, name: coreName(bar.name) }))), more: [] };
  }
  return {
    kind: 'words',
    said: saidOf(answers, given => (kind === 'short_set' ? setSaid(question, given) : given.words)),
  };
}

/** A question with its number, and every answer to it. A heading has no number. */
export interface Asked {
  readonly question: ReflectQuestion;
  readonly number: number | null;
  readonly answers: readonly Answer[];
}

const answersTo = (id: string, sent: readonly Sent[]): readonly Answer[] =>
  sent.flatMap(({ studentId, at, answers }) => {
    const given = answers.get(id);
    return given ? [{ studentId, at, given }] : [];
  });

/** The reflection's questions, numbered on from `after`, then the answers to any since taken out. */
export function asked(questions: readonly ReflectQuestion[], sent: readonly Sent[], after = 0) {
  let number = after;
  const live = questions.map((question): Asked => {
    const isHeading = question.kind === 'section';
    if (!isHeading) number += 1;
    return { question, number: isHeading ? null : number, answers: answersTo(question.id, sent) };
  });
  const gone = [...new Set(sent.flatMap(({ answers }) => [...answers.keys()]))].filter(
    id => !questions.some(question => question.id === id),
  );
  const removed = gone.map((id): Asked => ({
    question: removedQuestion(id),
    number: null,
    answers: answersTo(id, sent),
  }));
  return { live, removed, last: number };
}

const removedQuestion = (id: string): ReflectQuestion => ({
  id,
  kind: 'text',
  words: REFLECT_LABELS.removedQuestion,
  subtitle: '',
  isRequired: false,
  isPrivate: false,
  choices: [],
  isMultiple: false,
  hasOther: false,
  isDropDown: false,
  isShuffled: false,
  isLong: true,
  levels: 5,
  low: '',
  high: '',
  statements: [],
  columns: [],
  labels: [],
  cores: [],
});

/** One student's answer, a line for each part of it. */
export function answerLines(
  question: ReflectQuestion,
  given: Given,
  coreName: (id: string) => string,
): readonly string[] {
  const { kind, labels, statements } = question;
  const none = REFLECT_LABELS.noAnswer;
  if (kind === 'scale4')
    return given.steps.flatMap(({ core, step, why }) => {
      const chosen = STEPS[step - 1] ?? REFLECT_LABELS.noStep;
      return [core ? `${coreName(core)}: ${chosen}` : chosen, ...(why ? [why] : [])];
    });
  if (kind === 'short_set')
    return given.picks.map((pick, at) => `${labels[at] || `Answer ${at + 1}`}: ${pick || none}`);
  if (kind === 'ranking') return given.order.map((item, at) => `${at + 1}. ${item}`);
  if (kind === 'likert') return statements.map(statement => `${statement}: ${given.columns[statement] || none}`);
  if (kind === 'core_pick') return [coreName(given.words)];
  if (kind === 'goal_status') return [given.words || question.choices[(given.number ?? 0) - 1] || none];
  return [answerSaid(question, given) || none];
}

/** How dark a number is, 0 to 6: darker means more. */
export function shade(count: number, most: number): number {
  if (!count || !most) return 0;
  return 1 + [0.15, 0.4, 0.5, 0.75, 0.9].filter(share => count / most > share).length;
}

export const answersSaid = (count: number): string => `${count} ${count === 1 ? 'answer' : 'answers'}`;
