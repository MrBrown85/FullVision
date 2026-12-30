// A quiz being made: which question is open, and what each press does to it, with what Undo puts back.
import type { AssessmentId, CompetencyId } from '../../../data-api/ids.ts';
import type { MadeQuestion, MadeQuiz, QuizQuestionKind } from '../../../data-api/quizMade.ts';
import { newPassage, newQuestion } from '../../../data-api/quizMade.ts';
import { isMadeByLevel, madePoints } from '../../../data-api/quizMadeSave.ts';
import { scoresMoved, studentsWhoAnswered } from '../../../data-api/quizMaking.ts';
import { quizWords } from '../../../data-api/quizSentence.ts';
import { plural } from './card.ts';
import { copyOf, keyOf, kindName, MOST, thinnest } from './kinds.ts';
import type { MadeOn } from './problems.ts';
import { answeredAs, firstProblem, needsLastDay, passageProblems, problemsOf, quizProblem } from './problems.ts';

interface MadeUndo {
  readonly words: string;
  /** The question or passage it was done to. */
  readonly key: string;
  readonly before: MadeQuiz;
  readonly changed: Making['changed'];
}

export interface Making {
  readonly quiz: MadeQuiz;
  /** The key of the question open, or the id of the passage. */
  readonly open: string | null;
  /** The open question as it was when it opened. */
  readonly was: MadeQuestion | null;
  /** Those left once, whose problems show. */
  readonly left: readonly string[];
  /** Save was tried, so every problem shows. */
  readonly isTried: boolean;
  /** "Key Changed" on a row, until it is saved or undone. */
  readonly changed: Readonly<Record<string, string>>;
  readonly undo: MadeUndo | null;
  /** Shows only this competency's questions, or those with none. */
  readonly only: CompetencyId | 'none' | null;
  /** Those started while the assessment had no competency, until the teacher chooses for one. */
  readonly unplaced: readonly string[];
}

export const makingOf = (quiz: MadeQuiz, open: string | null = null): Making => ({
  quiz,
  open,
  was: null,
  left: [],
  isTried: false,
  changed: {},
  undo: null,
  only: null,
  unplaced: [],
});

const placeOf = ({ quiz }: Making, key: string): number => quiz.questions.findIndex(each => each.key === key);
const withQuestions = (making: Making, questions: readonly MadeQuestion[]): Making => ({
  ...making,
  quiz: { ...making.quiz, questions },
});

export function changeQuestion(making: Making, question: MadeQuestion): Making {
  const was = making.quiz.questions[placeOf(making, question.key)];
  const isChosen = was?.competencyId !== question.competencyId;
  return {
    ...withQuestions(
      making,
      making.quiz.questions.map(each => (each === was ? question : each)),
    ),
    unplaced: isChosen ? making.unplaced.filter(key => key !== question.key) : making.unplaced,
  };
}

/** Each question started before the assessment had a competency takes one now, as a new question does. */
export function placed(making: Making, { competencyIds }: Pick<MadeOn, 'competencyIds'>): Making {
  const isWaiting = ({ key, competencyId: id }: MadeQuestion) =>
    making.unplaced.includes(key) && !(id && competencyIds.includes(id));
  return making.quiz.questions.filter(isWaiting).reduce((now, question) => {
    const competencyId = thinnest(now.quiz.questions, competencyIds);
    if (competencyId === question.competencyId) return now;
    const questions = now.quiz.questions.map(each => (each.key === question.key ? { ...each, competencyId } : each));
    return withQuestions(now, questions);
  }, making);
}

/** Done: the open one closes. A new key or new points on an answered question say how many scores they move. */
export function closed(making: Making, on: MadeOn, assessmentId: AssessmentId | null): Making {
  const { open, was, quiz, left, changed } = making;
  if (open === null) return making;
  const shut = { ...making, open: null, was: null, left: [...new Set([...left, open])] };
  const at = placeOf(making, open);
  const now = quiz.questions[at];
  if (!now || !was || !assessmentId || !answeredAs(on, now.id)) return shut;
  const isKey = keyOf(was) !== keyOf(now);
  if (!isKey && madePoints(was) === madePoints(now)) return shut;
  const questions = quiz.questions.map(each => (each === now ? was : each));
  const moved = scoresMoved(on.classId, assessmentId, questions, quiz.questions);
  const says =
    moved === null ? '' : moved ? ` ${plural(moved, 'score changes', 'scores change')}.` : ' No scores change.';
  return {
    ...shut,
    changed: { ...changed, [open]: isKey ? 'Key Changed' : 'Points Changed' },
    undo: {
      key: open,
      words: `Question ${at + 1} ${isKey ? 'key' : 'points'} changed.${says}`,
      before: { ...quiz, questions },
      changed,
    },
  };
}

/** The list with some of it taken out at a place, and others put there. */
const replacedAt = <T>(list: readonly T[], at: number, count: number, ...items: readonly T[]): readonly T[] => [
  ...list.slice(0, at),
  ...items,
  ...list.slice(at + count),
];

/** Opens a question or a passage. The Undo goes. */
export const opened = (making: Making, key: string): Making => ({
  ...making,
  open: key,
  was: making.quiz.questions.find(each => each.key === key) ?? null,
  undo: null,
});

export const isFull = ({ questions }: MadeQuiz): boolean => questions.length >= MOST.questions;

/** A new question, open: at the end, or after the last under a passage. */
export function added(making: Making, kind: QuizQuestionKind, on: MadeOn, passageId: string | null = null): Making {
  const { questions } = making.quiz;
  if (isFull(making.quiz)) return making;
  const question = { ...newQuestion(kind, thinnest(questions, on.competencyIds)), passageId };
  const last = passageId ? questions.map(each => each.passageId).lastIndexOf(passageId) : -1;
  const at = last < 0 ? questions.length : last + 1;
  return {
    ...opened(withQuestions(making, replacedAt(questions, at, 0, question)), question.key),
    only: null,
    unplaced: on.competencyIds.length ? making.unplaced : [...making.unplaced, question.key],
  };
}

const undoing = (making: Making, key: string, words: string): MadeUndo => ({
  key,
  words,
  before: making.quiz,
  changed: making.changed,
});

export function copied(making: Making, key: string): Making {
  const at = placeOf(making, key);
  const question = making.quiz.questions[at];
  if (!question || isFull(making.quiz)) return making;
  const copy = copyOf(question);
  return {
    ...withQuestions(making, replacedAt(making.quiz.questions, at + 1, 0, copy)),
    undo: undoing(making, key, `Question ${at + 1} copied.`),
    unplaced: making.unplaced.includes(key) ? [...making.unplaced, copy.key] : making.unplaced,
  };
}

export function removed(making: Making, key: string): Making {
  const at = placeOf(making, key);
  if (at < 0) return making;
  const open = making.open === key ? null : making.open;
  const questions = replacedAt(making.quiz.questions, at, 1);
  return { ...withQuestions(making, questions), open, undo: undoing(making, key, `Question ${at + 1} removed.`) };
}

/** The list as it reads: a question under no passage by itself, a passage's together. */
function unitsOf(questions: readonly MadeQuestion[]): readonly (readonly MadeQuestion[])[] {
  const units: MadeQuestion[][] = [];
  for (const question of questions) {
    const last = units.at(-1);
    if (last && question.passageId && last[0]?.passageId === question.passageId) last.push(question);
    else units.push([question]);
  }
  return units;
}

function swapped<T>(list: readonly T[], at: number, by: 1 | -1): readonly T[] | null {
  const [item, other] = [list[at], list[at + by]];
  if (item === undefined || other === undefined || at + by < 0) return null;
  return list.map((each, place) => (place === at ? other : place === at + by ? item : each));
}

/** Under a passage, among its questions. Under none, past the next question or the whole of the next passage. Null when it
    can't go that way. */
function orderAfter(questions: readonly MadeQuestion[], key: string, by: 1 | -1): readonly MadeQuestion[] | null {
  const at = questions.findIndex(each => each.key === key);
  const question = questions[at];
  if (question?.passageId) {
    return questions[at + by]?.passageId === question.passageId ? swapped(questions, at, by) : null;
  }
  const units = unitsOf(questions);
  const order = swapped(
    units,
    units.findIndex(([first]) => first?.key === key),
    by,
  );
  return order && order.flat();
}

export const canMove = ({ quiz }: Making, key: string, by: 1 | -1): boolean =>
  orderAfter(quiz.questions, key, by) !== null;

const WAYS = { [-1]: 'up', 1: 'down' } as const;

export function moved(making: Making, key: string, by: 1 | -1): Making {
  const order = orderAfter(making.quiz.questions, key, by);
  if (!order) return making;
  const next = withQuestions(making, order);
  const words = `Question ${placeOf(making, key) + 1} moved ${WAYS[by]} to ${placeOf(next, key) + 1}.`;
  return { ...next, undo: undoing(making, key, words) };
}

export const undone = (making: Making): Making =>
  making.undo
    ? { ...making, quiz: making.undo.before, changed: making.undo.changed, open: null, was: null, undo: null }
    : making;

/* ── Passages ─────────────────────────────────────────────────── */

export function passageAdded(making: Making): Making {
  if (making.quiz.passages.length >= MOST.passages) return making;
  const passage = newPassage();
  const quiz = { ...making.quiz, passages: [...making.quiz.passages, passage] };
  return { ...opened({ ...making, quiz }, passage.id), only: null };
}

export const changePassage = (making: Making, id: string, change: { title?: string; text?: string }): Making => ({
  ...making,
  quiz: {
    ...making.quiz,
    passages: making.quiz.passages.map(each => (each.id === id ? { ...each, ...change } : each)),
  },
});

/** Its questions stay, under no passage. */
export function passageRemoved(making: Making, id: string): Making {
  const { questions, passages } = making.quiz;
  return {
    ...making,
    open: making.open === id ? null : making.open,
    quiz: {
      ...making.quiz,
      passages: passages.filter(each => each.id !== id),
      questions: questions.map(each => (each.passageId === id ? { ...each, passageId: null } : each)),
    },
    undo: undoing(making, id, 'Passage removed. Its questions stay.'),
  };
}

function passageOrder({ questions }: MadeQuiz, id: string, by: 1 | -1): readonly MadeQuestion[] | null {
  const units = unitsOf(questions);
  const order = swapped(
    units,
    units.findIndex(([first]) => first?.passageId === id),
    by,
  );
  return order && order.flat();
}

export const canMovePassage = ({ quiz }: Making, id: string, by: 1 | -1): boolean =>
  passageOrder(quiz, id, by) !== null;

export function passageMoved(making: Making, id: string, by: 1 | -1): Making {
  const order = passageOrder(making.quiz, id, by);
  if (!order) return making;
  return { ...withQuestions(making, order), undo: undoing(making, id, `Passage moved ${WAYS[by]}.`) };
}

/* ── Saving ───────────────────────────────────────────────────── */

const firstWrong = ({ quiz }: Making, on: MadeOn) =>
  quiz.questions.find(question => problemsOf(question, on).length > 0);

export const isFinished = (making: Making, on: MadeOn): boolean =>
  !firstWrong(making, on) && !quizProblem(making.quiz, on) && !needsLastDay(making.quiz, on);

/** Save was stopped: every problem shows, and the first question with one is open. */
export function tried(making: Making, on: MadeOn, assessmentId: AssessmentId | null): Making {
  const wrong = firstWrong(making, on);
  if (!wrong || making.open === wrong.key) return { ...making, isTried: true };
  return { ...closed(making, on, assessmentId), open: wrong.key, was: wrong, isTried: true };
}

/* ── What the list says ───────────────────────────────────────── */

export interface MadeRow {
  readonly key: string;
  readonly number: number;
  readonly words: string;
  readonly kind: string;
  /** Its competency, or "No Competency". */
  readonly competency: string;
  /** "2 Points", "By Level". */
  readonly worth: string;
  readonly changed: string;
  /** What is wrong with it, once it was left or Save was tried. */
  readonly problem: string;
}

export function rowOf(making: Making, question: MadeQuestion, on: MadeOn, competency: string): MadeRow {
  const shows = making.isTried || making.left.includes(question.key);
  return {
    key: question.key,
    number: placeOf(making, question.key) + 1,
    words: quizWords(question.prompt) || 'New Question',
    kind: kindName(question.kind),
    competency: competency || 'No Competency',
    worth: isMadeByLevel(question) ? 'By Level' : plural(madePoints(question) ?? 0, 'Point'),
    changed: making.changed[question.key] ?? '',
    problem: shows ? (problemsOf(question, on)[0]?.words ?? '') : '',
  };
}

export const passageName = (title: string): string => quizWords(title) || 'New Passage';

/** "Questions 1 to 3", or what is wrong with it. */
export function passageWords(making: Making, id: string): { readonly words: string; readonly isProblem: boolean } {
  const { questions } = making.quiz;
  const shows = making.isTried || making.left.includes(id);
  const problem = shows ? firstProblem(passageProblems(making.quiz, id)) : '';
  if (problem) return { words: problem, isProblem: true };
  const under = questions.map(each => each.passageId);
  const [first, last] = [under.indexOf(id) + 1, under.lastIndexOf(id) + 1];
  const words = !first ? 'No Questions' : first === last ? `Question ${first}` : `Questions ${first} to ${last}`;
  return { words, isProblem: false };
}

/** Asked before an answered question is removed. Null for one nobody has answered. */
export function removeAsk({ quiz }: Making, key: string, on: MadeOn, assessmentId: AssessmentId | null) {
  const at = quiz.questions.findIndex(each => each.key === key);
  const id = quiz.questions[at]?.id;
  if (!id || !assessmentId || !answeredAs(on, id)) return null;
  const count = studentsWhoAnswered(on.classId, assessmentId, id);
  const whose = count === null ? 'Students’' : count === 1 ? '1 student’s' : `${count} students’`;
  return {
    title: `Remove Question ${at + 1}?`,
    message: `${whose} answers to it stop counting, and their scores change.`,
    yes: 'Remove Question',
    isDanger: true,
  };
}
