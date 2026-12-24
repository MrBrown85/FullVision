// What a student's answer says on the card, and what can be done to it.
import type { AnswerNote, AnswerResult, QuizAnswer } from '../../../data-api/quizMarks.ts';
import type { PointsBack } from '../../../data-api/quizzes.ts';
import { LABELS } from './labels.ts';

const RESULTS = {
  right: { sign: '✓', name: 'Right' },
  partly: { sign: '½', name: 'Partly Right' },
  wrong: { sign: '✗', name: 'Not Right' },
  waiting: { sign: '?', name: 'Not Assessed Yet' },
  out: { sign: '–', name: 'Doesn’t Count' },
} as const;

/** The four levels, Emerging first. */
export const LEVELS = [
  { level: 1, name: 'Emerging' },
  { level: 2, name: 'Developing' },
  { level: 3, name: 'Proficient' },
  { level: 4, name: 'Extending' },
] as const;

interface AnswerSign {
  readonly sign: string;
  readonly name: string;
}

/** A mark by its sign and its name. A level's sign is its colour alone, so its name is said too. */
export const signOf = (result: AnswerResult, level: number): AnswerSign =>
  result === 'level' ? { sign: '', name: LEVELS.find(each => each.level === level)?.name ?? '' } : RESULTS[result];

const BACK = { nothing: 'Fixed', half: 'Half Back', all: 'All Back' } as const;

/** How a fix went. '' where it counts for nothing. */
export function fixWords(answer: QuizAnswer, pointsBack: PointsBack | null): string {
  const { fix } = answer;
  if (!fix || fix.result === 'ignored') return '';
  return fix.result === 'wrong' ? 'Fix Not Right' : BACK[pointsBack ?? 'nothing'];
}

/** What a person reads as the answer. */
export const saidWords = (answer: QuizAnswer, isMarked: boolean): string =>
  answer.said || (isMarked ? LABELS.noAnswer : LABELS.leftBlank);

/** Points given when the question was worth more. '' when they are not. */
export function overWords(answer: QuizAnswer): string {
  const { given, worth, takes } = answer.work;
  if (takes !== 'points' || given === null || given <= worth) return '';
  return `Assessed ${given} when this question was worth more. It counts ${worth} until you assess it again.`;
}

/** The names of what an answer has. Each has the same ones, so each is said with its question. */
export function namesOn(number: number, name: string, first: string) {
  const on = `Question ${number}`;
  return {
    changePoints: (isOpen: boolean) => `${isOpen ? LABELS.done : LABELS.changePoints} for ${on}`,
    backToKey: `${LABELS.backToKey} for ${on}`,
    comment: (isOpen: boolean) => `${isOpen ? LABELS.removeComment : LABELS.addComment} for ${on}`,
    commentBox: `Comment for ${first} on ${on}`,
    points: `Points for ${on}, ${name}`,
    level: `Level for ${on}, ${name}`,
    count: (isOut: boolean) => (isOut ? `Count It for ${first}` : `Doesn’t Count for ${first}`),
  };
}

export const NO_NOTE: AnswerNote = { text: '', onlyMe: false };
