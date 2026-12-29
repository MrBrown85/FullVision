// How grades have moved: since the last report, over a month, over the year. And what a setting would change, before it is
// saved.
import type { AssessmentId, CompetencyId, StudentId } from '../ids.ts';
import type { GradedClass, Piece } from './graded-class.ts';
import type { Grades } from './grades.ts';
import { direction, mean, oneDecimal, wholeNumber } from './numbers.ts';
import { competencyLevel } from './piece.ts';
import { classWord, figure, levelText, wordLevel } from './words.ts';

type Term = GradedClass['terms'][number];

/** The report before this one, or with none in view the last whose term is over. Null: there is none. */
export const reportBefore = ({ terms, today }: GradedClass, viewed: number | null): Term | null =>
  [...terms].reverse().find(({ number, ends }) => (viewed === null ? ends !== '' && ends < today : number < viewed)) ??
  null;

/** Dated inside a term. For what is said of that term alone, never for a grade. */
export const isInTerm = ({ date }: Piece, { starts, ends }: Term): boolean =>
  date !== '' && date >= starts && date <= ends;

const DAY = 86_400_000;
/** 30 days before a day. */
export const monthBefore = (day: string): string => new Date(Date.parse(day) - 30 * DAY).toISOString().slice(0, 10);

/** A student's overall now and 30 days ago, from returned work alone: the level's word, or the letter where the class has
    one. Null: there was none then. */
export function monthChange(grades: Grades, student: StudentId) {
  const since = monthBefore(grades.of.today);
  const [now, then] = [null, since].map(until => grades.as({ which: 'returned', until }));
  if (!now || !then) return null;
  if (grades.of.style === 'proficiency') {
    const [to, from] = [now.overall(student), then.overall(student)];
    return from > 0
      ? { from: classWord(grades.of, from), dir: direction(wordLevel(to) - wordLevel(from)), since }
      : null;
  }
  const [to, from] = [now.course(student), then.course(student)];
  if (from.percent === null || from.letter === null) return null;
  const change = to.letter === from.letter ? 0 : (to.percent ?? 0) - from.percent;
  return { from: from.letter, dir: direction(change), since };
}

/** A student's grade as it stood on each of these days. `value`: the % where the class has one, else the level. */
export const gradeOn = (grades: Grades, student: StudentId, days: readonly string[]) =>
  days.map(day => {
    const then = grades.as({ until: day });
    const level = then.overall(student);
    if (grades.of.style === 'proficiency') {
      return { day, value: level || null, level, text: level > 0 ? levelText(grades.of, level) : '' };
    }
    const { percent, letter } = then.course(student);
    return { day, value: percent, level, text: percent === null ? '' : `${letter} ${percent}%` };
  });

interface Dated {
  /** A day, as a number of days. */
  readonly day: number;
  readonly value: number;
}

/** Where some scores began and where they are now: the mean of the first four weeks and of the last, or of each half when
    they span less than eight. Null: there are fewer than two, or they span less than two weeks. */
export function startAndNow(scores: readonly Dated[]): { readonly start: number; readonly now: number } | null {
  const days = scores.map(({ day }) => day);
  const [first, last] = [Math.min(...days), Math.max(...days)];
  if (scores.length < 2 || last - first < 14) return null;
  const span = last - first >= 56 ? 28 : (last - first) / 2;
  const within = (isIn: (day: number) => boolean) =>
    mean(scores.filter(({ day }) => isIn(day)).map(({ value }) => value)) ?? 0;
  return { start: within(day => day <= first + span), now: within(day => day >= last - span) };
}

/** The levels a competency's counted scores run from and to, by day, whole: 3 to 3+ has not moved. Null: fewer than two. */
export function levelRun(grades: Grades, student: StudentId, competency: CompetencyId) {
  const levels = grades.countedEvidence(student, competency).map(({ value }) => wordLevel(value));
  const [first, last] = [levels[0], levels.at(-1)];
  if (first === undefined || last === undefined || levels.length < 2) return null;
  return { first, last, isSame: levels.every(level => level === first), count: levels.length };
}

/** The one that moved most, as levels are printed; of two alike, the lower now. One with no level before comes last.
    `hasMoved` is false when none did, and then it is only the lowest. */
export function biggestChange<T extends { readonly before: number; readonly now: number }>(rows: readonly T[]) {
  const change = ({ before, now }: T): number =>
    before > 0 ? wholeNumber(Math.abs(oneDecimal(now) - oneDecimal(before)) * 10) : -1;
  const [row] = [...rows].sort((one, other) => change(other) - change(one) || one.now - other.now);
  return row ? { row, hasMoved: change(row) > 0 } : null;
}

/** A competency's one level on each piece of work it has evidence from. */
export function levelsByWork(
  grades: Grades,
  student: StudentId,
  competency: CompetencyId,
): readonly { readonly work: AssessmentId; readonly value: number; readonly isMixed: boolean }[] {
  const pieces = new Set(grades.evidence(student, competency).map(({ piece }) => piece));
  return [...pieces].flatMap(piece => {
    const points = grades.evidence(student, competency).find(each => each.piece === piece && each.row === null);
    const level = points ?? competencyLevel(piece, grades.mark(student, piece), competency, grades.of.scale);
    return level ? [{ work: piece.id, value: level.value, isMixed: 'isMixed' in level && level.isMixed }] : [];
  });
}

/** Whose overall level a change of settings would move, as it is printed. '' is none. */
export function whatMoves(before: Grades, after: Grades, students: readonly StudentId[]) {
  return students.flatMap(student => {
    const [from, to] = [before, after]
      .map(grades => grades.overall(student))
      .map(level => (level ? figure(level) : ''));
    return from === to ? [] : [{ student, from, to }];
  });
}
