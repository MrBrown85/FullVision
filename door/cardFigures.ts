// What a student's card on the Dashboard is made of, beside their competencies: which way their marks are going, what is
// Missing or not assessed, and what was last noticed about them.
import type { Grades } from '../layer/grades/grades.ts';
import { mean } from '../layer/grades/numbers.ts';
import { classWord } from '../layer/grades/words.ts';
import { kept, keptForStudent } from './changes.ts';
import { dayOfMoment } from './classClock.ts';
import { classGrades } from './classGrades.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import type { ObservationType } from './observations.ts';

export type Trend = 'rising' | 'falling' | 'steady';

export interface CardFigures {
  /** "Proficient", '' in a Letter class and with no grade. */
  readonly word: string;
  readonly trend: Trend;
  /** Work marked Missing, whatever its due day. */
  readonly missing: number;
  /** Competencies with no scored work. */
  readonly notAssessed: number;
}

/** What was last noticed about a student. */
export interface Noticed {
  /** The three newest, null for one with no type. */
  readonly types: readonly (ObservationType | null)[];
  /** Since the last. Null when there is none. */
  readonly days: number | null;
  readonly count: number;
}

/** Under this many marks there is no telling. */
const FEWEST = 4;

/** Of a level. */
const ENOUGH = 0.2;

/** The later half of what counts toward the student's grade against the earlier half. An assessment is in it once for each
 * competency it carries, and an odd one in the middle is in the later half. */
function trendOf({ of, countedEvidence }: Grades, student: StudentId): Trend {
  const marks = of.competencies
    .flatMap(({ id }) => countedEvidence(student, id))
    .sort((one, other) => one.day.localeCompare(other.day) || of.work.indexOf(one.piece) - of.work.indexOf(other.piece))
    .map(({ value }) => value);
  if (marks.length < FEWEST) return 'steady';
  const middle = Math.floor(marks.length / 2);
  const [before, after] = [mean(marks.slice(0, middle)) ?? 0, mean(marks.slice(middle)) ?? 0];
  if (after > before + ENOUGH) return 'rising';
  return after < before - ENOUGH ? 'falling' : 'steady';
}

const NOTHING: CardFigures = { word: '', trend: 'steady', missing: 0, notAssessed: 0 };

export const readCardFigures = keptForStudent((classId: ClassId, studentId: StudentId): CardFigures => {
  const grades = classGrades(classId);
  if (!grades) return NOTHING;
  const { of } = grades;
  return {
    word: classWord(of, grades.overall(studentId)),
    trend: trendOf(grades, studentId),
    missing: of.work.filter(piece => !piece.isDraft && grades.mark(studentId, piece).status === 'missing').length,
    notAssessed: of.competencies.filter(({ id }) => !grades.evidence(studentId, id).length).length,
  };
});

const DAY = 86_400_000;

/** `today`: the class's own day, as YYYY-MM-DD. */
export const readNoticed = kept((classId: ClassId, studentId: StudentId, today: string): Noticed => {
  const notes = layer()
    .observations.list(classId)
    .filter(({ student }) => student === studentId);
  const days = notes.map(({ day, written }) => day || (written ? dayOfMoment(classId, written) : today));
  const last = days.reduce((latest, day) => (day > latest ? day : latest), '');
  return {
    types: notes.slice(0, 3).map(({ type }) => type),
    days: last ? Math.max(0, Math.round((Date.parse(today) - Date.parse(last)) / DAY)) : null,
    count: notes.length,
  };
});
