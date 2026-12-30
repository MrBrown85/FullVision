// What a quiz's answers come to: each answer's mark, each try's, the try that counts, and the scores it suggests. A
// suggestion is never a grade until the teacher confirms it (tries.ts).
import type { MarkState } from '../change.ts';
import type { Fields } from '../fields.ts';
import type { CompetencyId, QuestionId, TryId } from '../ids.ts';
import { amount } from '../reads.ts';
import type { Put } from '../reads.ts';
import { fieldIn } from '../view.ts';
import type { Piece, Style } from './graded-class.ts';
import { clamp, onPaper } from './numbers.ts';
import { isBlank, shareRight } from './quiz-key.ts';
import type { Asked } from './quiz-key.ts';
import type { Level, Scale } from './scale.ts';

interface QuizQuestion extends Asked {
  readonly id: QuestionId;
  readonly competency: CompetencyId | null;
}

export type Result = 'right' | 'partly' | 'wrong' | 'waiting' | 'level' | 'out';
interface AnswerMark {
  readonly earned: number;
  /** waiting: only the teacher can mark it. out: it doesn't count for this student. */
  readonly result: Result;
  /** Of an answer the teacher gives a level, in place of points. */
  readonly level?: Level;
}

const BACK = { nothing: 0, half: 0.5, all: 1 } as const;

/** Text the teacher gives one of four levels it describes. It is worth no points. */
export const isByLevel = ({ kind, body }: Asked): boolean => {
  const levels = body?.['levels'];
  return kind === 'text' && Array.isArray(levels) && levels.length === 4;
};
/** Whether a question can be asked that way. */
export const canAskByLevel = (scoring: Piece['scoring'], style: Style): boolean =>
  scoring === 'levels' && style !== 'letter';

/** Rounded at each step, as every score already confirmed was: a last digit out would offer the teacher an update to it. */
export const total = (values: readonly number[]): number => values.reduce((all, value) => onPaper(all + value), 0);
export const worthOf = (question: Asked): number => (isByLevel(question) ? 0 : question.points);

/** What the questions dropped for everyone are worth, which the quiz's total goes without. */
export const droppedPoints = (questions: readonly Asked[]): number =>
  total(questions.filter(({ forEveryone }) => forEveryone === 'dropped').map(worthOf));

/** A quiz's total, less what is dropped, unless that is all of it. */
export const totalLess = (all: number, dropped: number): number =>
  dropped > 0 && dropped < all ? onPaper(all - dropped) : all;

/** Points a teacher gives an answer: the nearest half, and no more than the question is worth. */
export const pointsToGive = (points: number, worth: number): number => clamp(Math.round(points * 2) / 2, 0, worth);

export function resultOf(earned: number, worth: number): Result {
  if (earned >= worth) return 'right';
  return earned > 0 ? 'partly' : 'wrong';
}
/** How the key marks an answer, whatever the teacher does to it. */
export function keyResult(question: Asked, said: Put): Result {
  const share = shareRight(question, said);
  return share === null ? 'waiting' : resultOf(share, 1);
}
/** What answers shown as one read as. `points`: what they all have, null when they differ or one waits. Points say nothing
    of a question worth 0: one answered in parts reads as its answers do where they all read alike, and all else reads Right. */
export function resultTogether(question: Asked, points: number | null, results: readonly Result[]): Result {
  if (points === null) return 'waiting';
  const worth = worthOf(question);
  const [first, ...rest] = results;
  if (worth > 0 || !first || !['blanks', 'match', 'order'].includes(question.kind)) return resultOf(points, worth);
  return rest.every(each => each === first) ? first : resultOf(points, worth);
}
function pointsMark(points: number, worth: number): AnswerMark {
  const earned = Math.min(points, worth);
  return { earned, result: resultOf(earned, worth) };
}

/** One answer, and what the teacher did to it: the points or level only they can give, and their review of it. */
interface Answered {
  readonly said: Put;
  readonly assessed: Put;
  readonly review: Put;
}

const WAITING: AnswerMark = { earned: 0, result: 'waiting' };
const WRONG: AnswerMark = { earned: 0, result: 'wrong' };

function levelMark({ said, assessed }: Answered): AnswerMark {
  if (isBlank(said)) return WRONG;
  const given = amount(fieldIn(assessed, 'level'));
  const level = ([1, 2, 3, 4] as const).find(each => each === given);
  return level ? { earned: 0, result: 'level', level } : WAITING;
}

/** The first of these that applies: it doesn't count; the teacher's points for this student, or Right; right for
    everyone; points given by hand; points for this answer, whoever gave it; the key. Never more than it is worth now. */
function markAnswer(question: Asked, answered: Answered): AnswerMark {
  const { said, assessed, review } = answered;
  const worth = worthOf(question);
  const reason = fieldIn(review, 'reason');
  const reviewed = amount(fieldIn(review, 'points'));
  if (question.forEveryone === 'dropped' || reason === 'out') return { earned: 0, result: 'out' };
  if (isByLevel(question)) return levelMark(answered);
  if (reason === 'changed' && reviewed !== null) return pointsMark(reviewed, worth);
  if (reason === 'right' || question.forEveryone === 'full_points') return { earned: worth, result: 'right' };
  const byHand = ['text', 'short', 'number'].includes(question.kind) ? amount(fieldIn(assessed, 'points')) : null;
  const points = byHand ?? (reason === 'answer' ? reviewed : null);
  if (points !== null) return pointsMark(points, worth);
  if (said === undefined || said === null) return WRONG;
  const share = shareRight(question, said);
  if (share === null) return WAITING;
  return { earned: onPaper(worth * share), result: resultOf(share, 1) };
}

/* ── One try ── */

export interface Quiz {
  readonly settings: Pick<NonNullable<Fields<'assessment'>['quiz']>, 'tries' | 'counts' | 'corrections'>;
  /** In the quiz's order. */
  readonly questions: readonly QuizQuestion[];
  readonly piece: Pick<Piece, 'scoring' | 'outOf' | 'competencies'>;
  readonly scale: Scale;
}
export type Try = Pick<Fields<'try'>, 'place' | 'answers' | 'fixes' | 'sentAt'> & { readonly id: TryId };

export interface TryMark {
  readonly try: TryId;
  readonly earned: number;
  /** Of the questions that count for this student. */
  readonly possible: number;
  readonly questions: Readonly<Record<string, AnswerMark>>;
  /** What the student put right after it came back, by question, and whether they did. */
  readonly fixed: Readonly<Record<string, boolean>>;
  /** Answers only the teacher can mark, and haven't yet. */
  readonly waiting: number;
  readonly blank: number;
}

/** An answer the key marked down, which the student had another go at: it earns back its share of what it missed. Null: what
    the teacher gave stands, and so does an answer already full. */
function corrected(question: Asked, answered: Answered, mark: AnswerMark, fix: Put, back: number): AnswerMark | null {
  const worth = worthOf(question);
  const isTheirs = ['changed', 'right'].some(reason => reason === fieldIn(answered.review, 'reason'));
  const isGiven =
    isTheirs || question.forEveryone === 'full_points' || amount(fieldIn(answered.assessed, 'points')) !== null;
  if (fix === undefined || question.kind === 'text' || isGiven) return null;
  if (mark.result === 'waiting' || mark.result === 'out' || mark.earned >= worth) return null;
  if (shareRight(question, fieldIn(fix, 'answer')) !== 1) return mark;
  return pointsMark(onPaper(mark.earned + (worth - mark.earned) * back), worth);
}

export function markTry({ settings, questions, piece }: Quiz, sent: Try, { parts }: Pick<MarkState, 'parts'>): TryMark {
  const did = (part: 'assessed' | 'review', id: string): Put =>
    Object.values(parts).find(held => held.part === part && held.try === sent.id && held.question === id)?.put;
  const { corrections } = settings;
  const all = questions.map(question => {
    const { id } = question;
    const answered = { said: sent.answers?.[id], assessed: did('assessed', id), review: did('review', id) };
    const mark = markAnswer(question, answered);
    const fixed = corrections && corrected(question, answered, mark, sent.fixes?.[id], BACK[corrections]);
    return { question, isBlank: isBlank(answered.said), mark: fixed ?? mark, isFixed: fixed && fixed !== mark };
  });
  const counted = all.filter(({ mark }) => mark.result !== 'out');
  // A level says nothing where the quiz is scored in points, so none is waited for; Complete/Incomplete waits for nothing.
  const waits = ({ question, mark }: (typeof all)[number]): boolean =>
    mark.result === 'waiting' && piece.scoring !== 'complete' && (piece.scoring === 'levels' || !isByLevel(question));
  return {
    try: sent.id,
    earned: total(counted.map(({ mark }) => mark.earned)),
    possible: total(counted.map(({ question }) => worthOf(question))),
    questions: Object.fromEntries(all.map(({ question, mark }) => [question.id, mark])),
    fixed: Object.fromEntries(
      all.flatMap(({ question, isFixed }) => (isFixed === null ? [] : [[question.id, isFixed]])),
    ),
    waiting: counted.filter(waits).length,
    blank: counted.filter(each => each.isBlank).length,
  };
}
