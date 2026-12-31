// What the card on a student's name says: their grade and how it has moved, their categories, and their missing work.
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { gradeOn as gradeOnDays, monthBefore } from '../layer/grades/over-time.ts';
import { gradeOn, groupShown, overallParts, overallShown } from '../layer/grades/overall.ts';
import { fillOf } from '../layer/grades/scale.ts';
import { classWord } from '../layer/grades/words.ts';
import { formatShortDate } from '../shared/names-and-dates.ts';
import { kept } from './changes.ts';
import { basisOf, classGrades } from './classGrades.ts';
import type { ClassId, StudentId } from './ids.ts';
import { outlookOf } from './outlook.ts';
import { layer } from './parts.ts';
import type { Shown } from './grades.ts';

/** How the grade has moved in a month. */
interface CardMove {
  readonly isUp: boolean;
  /** "5% Since Oct 26", or "From Developing Since Oct 26". */
  readonly words: string;
}

/** A point on the line of the grade over the year: how far across, and how far up, from 0 to 1. */
export interface LinePoint {
  readonly across: number;
  readonly up: number;
}

export interface CategoryGrade {
  readonly name: string;
  /** Its share of the grade, in percent. */
  readonly share: number;
  /** '' when nothing in it is graded. */
  readonly grade: Shown;
  /** How full its bar is, in percent. */
  readonly fill: number;
}

interface MissingPiece {
  readonly title: string;
  /** "Oct 10", as its column shows it. */
  readonly day: string;
  /** The percent handing it in adds. Null when that can't be told: a Proficiency class, or too little work graded. */
  readonly gain: number | null;
}

/** The grade with all the missing work in. */
interface HandedIn {
  /** "With All 3 Handed In". */
  readonly words: string;
  readonly grade: Shown;
}

export interface StudentCard {
  /** '' when they have no grade yet. */
  readonly grade: Shown;
  /** "Proficient". '' in a class that doesn't use the words. */
  readonly word: string;
  readonly move: CardMove | null;
  /** None with fewer than three graded days. */
  readonly line: readonly LinePoint[];
  readonly categories: readonly CategoryGrade[];
  readonly missing: readonly MissingPiece[];
  /** How many more pieces are missing than those listed. */
  readonly more: number;
  readonly withAll: HandedIn | null;
}

/** Lines of missing work on the card. */
const MOST = 5;

type Work = ReturnType<typeof outlookOf>;

/** The grade on each day work counted, to the last day in view: today, or the end of the term in view when that has
    passed. `monthAgo` is the grade a month before it. */
function historyOf(grades: Grades, student: StudentId, { missing, marked }: Work) {
  const { until } = grades.view;
  const end = until !== null && until < grades.of.today ? until : grades.of.today;
  const since = monthBefore(end);
  const days = [...marked, ...missing].map(({ date }) => date).filter(day => day && day <= end);
  const points = gradeOnDays(grades, student, [...new Set([...days, since, end])].sort()).flatMap(point =>
    point.value === null ? [] : [{ ...point, value: point.value }],
  );
  return { points, since, monthAgo: points.find(({ day }) => day === since), last: points.at(-1) };
}

type History = ReturnType<typeof historyOf>;

/** "5% Since Oct 26", or the level's word when that has changed. Null when the grade shows the same as a month ago, or
    there was none then. */
function moveOf({ of }: Grades, { monthAgo, last, since }: History): StudentCard['move'] {
  if (!monthAgo || !last || monthAgo === last) return null;
  const words = (moved: string): string => `${moved} Since ${formatShortDate(since)}`;
  if (of.style === 'proficiency') {
    const [was, now] = [classWord(of, monthAgo.level), classWord(of, last.level)];
    return !was || was === now ? null : { isUp: last.level > monthAgo.level, words: words(`From ${was}`) };
  }
  const points = Math.round(Math.abs(last.value - monthAgo.value));
  return points ? { isUp: last.value > monthAgo.value, words: words(`${points}%`) } : null;
}

/** The grade since the first work. None with fewer than three points. The scale spans at least 20 percent, or one level,
    so a steady grade is flat. */
function lineOf({ of }: Grades, { points }: History): readonly LinePoint[] {
  if (points.length < 3) return [];
  const days = points.map(({ day }) => Date.parse(day));
  const values = points.map(({ value }) => value);
  const [first, last] = [Math.min(...days), Math.max(...days)];
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const least = of.style === 'proficiency' ? 1 : 20;
  const foot = high - low < least ? (high + low) / 2 - least / 2 : low;
  return points.map(({ day, value }) => ({
    across: (Date.parse(day) - first) / (last - first || 1),
    up: (value - foot) / Math.max(high - low, least),
  }));
}

function categoriesOf(grades: Grades, classId: ClassId, student: StudentId): readonly CategoryGrade[] {
  const weighed = layer()
    .things.list(classId, 'category')
    .filter(({ weight }) => weight > 0);
  return weighed.map(({ id, name, weight, counting }) => {
    const inIt = grades.work.filter(({ category }) => category === id);
    const grade = gradeOn(grades, student, inIt, counting);
    return { name, share: weight, grade: groupShown(grades, grade), fill: fillOf(grade.level, grade.percent) };
  });
}

/** The work that adds most first, then the oldest. Each has the date its column shows. */
function missingOf(grades: Grades, classId: ClassId, student: StudentId, work: Work) {
  const { missing, ifIn } = work;
  const gainOf = ({ id }: Piece): number => ifIn?.gains.get(id) ?? 0;
  const pieces = missing.map(piece => {
    const { title = '', assigned = '', due = null } = layer().work.read(classId, piece.id) ?? {};
    return { title: title || 'Assessment', due: due ?? assigned, date: assigned || due, gain: gainOf(piece) };
  });
  const inOrder = pieces.sort((one, other) => other.gain - one.gain || one.due.localeCompare(other.due));
  const shown = inOrder.slice(0, missing.length > MOST ? MOST - 1 : MOST);
  const grade = ifIn && overallParts(ifIn.all, student, basisOf(classId, student)).letter;
  return {
    missing: shown.map(({ title, date, gain }) => ({
      title,
      day: formatShortDate(date ?? ''),
      gain: ifIn ? gain : null,
    })),
    more: missing.length - shown.length,
    withAll: grade && {
      words: missing.length === 1 ? 'With It Handed In' : `With All ${missing.length} Handed In`,
      grade,
    },
  };
}

const NOTHING: StudentCard = {
  grade: { text: '', level: 0 },
  word: '',
  move: null,
  line: [],
  categories: [],
  missing: [],
  more: 0,
  withAll: null,
};

export const readStudentCard = kept((classId: ClassId, studentId: StudentId): StudentCard => {
  const grades = classGrades(classId);
  if (!grades) return NOTHING;
  const work = outlookOf(grades, studentId);
  const history = historyOf(grades, studentId, work);
  const grade = overallShown(grades, studentId, basisOf(classId, studentId));
  return {
    grade,
    word: grade.text ? classWord(grades.of, grades.overall(studentId)) : '',
    move: moveOf(grades, history),
    line: lineOf(grades, history),
    categories: categoriesOf(grades, classId, studentId),
    ...missingOf(grades, classId, studentId, work),
  };
});
