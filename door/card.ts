// What the card on a student's name says: their grade and how it has moved, their categories, and their missing work.
import type { CategoryGrade, LinePoint, StudentCard } from '../data-api/card.ts';
import { cellOf } from '../layer/grades/cell.ts';
import { isCounted } from '../layer/grades/graded-class.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { gradeOn as gradeOnDays, monthBefore } from '../layer/grades/over-time.ts';
import { gradeOn, groupShown, overallParts, overallShown } from '../layer/grades/overall.ts';
import { classWord } from '../layer/grades/words.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { kept } from './changes.ts';
import { basisOf, classGrades } from './classGrades.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

export type { CategoryGrade, LinePoint, StudentCard } from '../data-api/card.ts';

/** A grade guessed from less of the work than this misleads. */
const THIN = 1 / 3;
/** Lines of missing work on the card. */
const MOST = 5;

/** What counts toward this student's grade, and what they have on it. */
function workOf(grades: Grades, student: StudentId) {
  const counted = grades.work.filter(piece => piece.scoring !== 'reading' && isCounted(piece, grades.of));
  const statusOf = (piece: Piece) => grades.mark(student, piece).status;
  const assigned = counted.filter(piece => statusOf(piece) !== 'excused');
  const missing = assigned.filter(piece => statusOf(piece) === 'missing');
  const marked = assigned.filter(piece => !['none', 'missing'].includes(cellOf(grades, student, piece).kind));
  return { assigned, missing, marked };
}
type Work = ReturnType<typeof workOf>;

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
    const isLevel = grades.of.style === 'proficiency' || grade.percent === null;
    const full = isLevel ? ((grade.level ?? 0) / 4) * 100 : (grade.percent ?? 0);
    return { name, share: weight, grade: groupShown(grades, grade), fill: Math.max(0, Math.min(100, full)) };
  });
}

/** What handing in each missing piece adds, in whole points of the course %, and the grades with them all in. Null where
    that can't be told: a Proficiency class, or too little work graded. */
function ifHandedIn(grades: Grades, student: StudentId, { assigned, missing, marked }: Work) {
  if (grades.of.style === 'proficiency' || !missing.length || marked.length / assigned.length < THIN) return null;
  const now = grades.course(student).percent;
  const all = grades.as({ leftOut: () => true });
  const withAll = all.course(student).percent;
  if (now === null || withAll === null || withAll <= now) return null;
  const gains = new Map(
    missing.map(({ id }) => {
      const one = grades.as({ leftOut: (_, work) => work === id }).course(student).percent;
      return [id, one === null ? 0 : Math.max(0, Math.round(one - now))];
    }),
  );
  return { all, gains };
}

/** The work that adds most first, then the oldest. Each has the date its column shows. */
function missingOf(grades: Grades, classId: ClassId, student: StudentId, work: Work) {
  const { missing } = work;
  const ifIn = ifHandedIn(grades, student, work);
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
  const work = workOf(grades, studentId);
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
