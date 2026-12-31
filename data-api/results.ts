// How the class did on one assessment: its average, how the scores spread over the levels, and who is where. Always the
// whole class, whatever the page shows. No figure compares a group of students with the class (docs/DECISIONS.md, Class
// Results).
import { cellOf } from '../layer/grades/cell.ts';
import type { ColumnAverage } from '../layer/grades/column.ts';
import {
  averageText,
  columnAverage,
  columnSpread,
  earlierLikeIt,
  rangeText,
  spreadText,
} from '../layer/grades/column.ts';
import { outOfFor } from '../layer/grades/piece.ts';
import { whoHasWhat } from '../layer/grades/results.ts';
import type { Level } from '../layer/grades/scale.ts';
import type { GradedClass } from '../layer/grades/graded-class.ts';
import { barOf, classWord, nameOf, pointsRead } from '../layer/grades/words.ts';
import { shareOfCourse } from '../layer/grades/worth.ts';
import type { Held } from '../layer/change.ts';
import { text } from '../layer/reads.ts';
import { formatShortDate } from '../shared/names-and-dates.ts';
import { kept } from './changes.ts';
import { onPiece } from './classGrades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { idsIn, levelOf } from './overall.ts';
import { layer } from './parts.ts';
import { markOn } from './separate.ts';
import type { Shown } from './grades.ts';

/** The Class Average, in full: "3.0", "7.3/10 · 73%", or "92%". Its text is '' when nobody counts. */
export interface ClassFigure extends Shown {
  /** "Proficient", for levels in a class that uses the words. */
  readonly word: string;
  /** How full a bar of it is, in percent. */
  readonly fill: number;
}

/** The students at one level. */
export interface LevelCount {
  readonly level: number;
  readonly name: string;
  readonly students: readonly StudentId[];
}

/** Who has a score, and who has none and why. Late work keeps its score. */
export interface Standing {
  readonly scored: number;
  readonly total: number;
  readonly missing: readonly StudentId[];
  readonly excused: readonly StudentId[];
  readonly late: readonly StudentId[];
}

/** The scores' middle and ends, as the class reads them. */
export interface Span {
  readonly median: string;
  readonly lowest: string;
  readonly highest: string;
  /** "2.0–4.0". */
  readonly range: string;
}

/** A student below Proficient, and what they have. */
export interface Below {
  readonly studentId: StudentId;
  /** Missing, which counts as 0 in a class that grades in percent. */
  readonly isMissing: boolean;
  readonly text: string;
  readonly level: number;
  /** "Developing". */
  readonly name: string;
}

/** Complete/Incomplete work: who has which. */
export interface Completion {
  readonly complete: readonly StudentId[];
  readonly incomplete: readonly StudentId[];
  readonly unmarked: readonly StudentId[];
  readonly missing: readonly StudentId[];
  readonly excused: readonly StudentId[];
}

export interface Feedback {
  readonly written: number;
  /** Scored, with no comment. */
  readonly without: readonly StudentId[];
}

/** One average on the line of a category's work. */
export interface TrendPoint {
  readonly title: string;
  /** "Jul 12", or its title when it has no day. */
  readonly day: string;
  readonly text: string;
  readonly fill: number;
  /** The one the results are for. */
  readonly isThis: boolean;
}

/** How full a bar of an average is, in percent. */
function fillOf(of: GradedClass, { isPoints, value, percent }: ColumnAverage): number {
  const full = isPoints || of.style !== 'proficiency' ? percent : barOf(of, value);
  return Math.min(100, Math.max(0, full));
}

const NOBODY: ClassFigure = { text: '', level: 0, word: '', fill: 0 };

export const readClassFigure = kept((classId: ClassId, assessmentId: AssessmentId): ClassFigure =>
  onPiece(classId, assessmentId, NOBODY, (grades, piece) => {
    const { of } = grades;
    const average = columnAverage(grades, idsIn(classId), { piece });
    if (!average) return NOBODY;
    return {
      text: averageText(of, average),
      level: levelOf(average, of.scale),
      word: !average.isPoints && of.style === 'proficiency' ? classWord(of, average.value) : '',
      fill: fillOf(of, average),
    };
  }),
);

const LEVELS: readonly Level[] = [1, 2, 3, 4];

/** The levels as the class orders them: the highest first, unless the teacher turned them round. */
export const levelsInOrder = (classId: ClassId): readonly { readonly level: Level; readonly name: string }[] => {
  const isLowFirst = layer().things.read(classId, 'class', classId)?.levelOrder === 'asc';
  return (isLowFirst ? LEVELS : [...LEVELS].reverse()).map(level => ({ level, name: nameOf(level) }));
};

/** The levels in the class's own order, each with its students. */
export const readLevelCounts = kept((classId: ClassId, assessmentId: AssessmentId): readonly LevelCount[] => {
  const each = onPiece(classId, assessmentId, [], (grades, piece) => {
    return columnSpread(grades, idsIn(classId), { piece })?.each ?? [];
  });
  const at = new Map(each.map(({ student, level }) => [student, level]));
  return levelsInOrder(classId).map(({ level, name }) => ({
    level,
    name,
    students: idsIn(classId).filter(id => at.get(id) === level),
  }));
});

const UNKNOWN = { scored: [], missing: [], excused: [], unmarked: [], late: [] };

const whoHas = (classId: ClassId, assessmentId: AssessmentId): ReturnType<typeof whoHasWhat> =>
  onPiece(classId, assessmentId, UNKNOWN, (grades, piece) => whoHasWhat(grades, idsIn(classId), piece));

export const readStanding = kept((classId: ClassId, assessmentId: AssessmentId): Standing => {
  const { scored, missing, excused, late } = whoHas(classId, assessmentId);
  return { scored: scored.length, total: idsIn(classId).length, missing, excused, late };
});

/** Null when nobody counts. */
export const readSpan = kept((classId: ClassId, assessmentId: AssessmentId): Span | null =>
  onPiece(classId, assessmentId, null, (grades, piece) => {
    const spread = columnSpread(grades, idsIn(classId), { piece });
    return (
      spread && {
        median: spreadText(grades.of, spread, 'median'),
        lowest: spreadText(grades.of, spread, 'low'),
        highest: spreadText(grades.of, spread, 'high'),
        range: rangeText(grades.of, spread),
      }
    );
  }),
);

/** The weakest first. */
export const readBelow = kept((classId: ClassId, assessmentId: AssessmentId): readonly Below[] =>
  onPiece(classId, assessmentId, [], (grades, piece) => {
    const each = columnSpread(grades, idsIn(classId), { piece })?.each ?? [];
    return each
      .filter(({ level }) => level < 3)
      .map(({ student, level }) => {
        const cell = cellOf(grades, student, piece);
        const isMissing = cell.kind === 'missing';
        const total = outOfFor(piece, grades.mark(student, piece));
        const shown =
          cell.kind === 'points'
            ? pointsRead(cell.points, total)
            : cell.kind === 'incomplete'
              ? '✗'
              : 'text' in cell && cell.text;
        return { studentId: student, isMissing, text: isMissing ? 'M' : shown || '', level, name: nameOf(level) };
      });
  }),
);

export const readCompletion = kept((classId: ClassId, assessmentId: AssessmentId): Completion => {
  const { missing, excused, unmarked, scored } = whoHas(classId, assessmentId);
  const those = (kind: 'complete' | 'incomplete'): readonly StudentId[] =>
    onPiece(classId, assessmentId, [], (grades, piece) => scored.filter(id => cellOf(grades, id, piece).kind === kind));
  return { complete: those('complete'), incomplete: those('incomplete'), unmarked, missing, excused };
});

/** An Overall Comment, or one on a row. */
const isComment = ({ part, put }: Held): boolean => (part === 'comment' || part === 'line') && text(put).trim() !== '';

export const readFeedback = kept((classId: ClassId, assessmentId: AssessmentId): Feedback => {
  const { scored } = whoHas(classId, assessmentId);
  const without = scored.filter(studentId => {
    return !Object.values(markOn({ classId, studentId, assessmentId }).parts).some(isComment);
  });
  return { written: scored.length - without.length, without };
});

/** Roughly how much of the course grade it is, in percent. Null in a Proficiency class, or when it counts nowhere. */
export const readCourseShare = kept((classId: ClassId, assessmentId: AssessmentId): number | null =>
  onPiece(classId, assessmentId, null, (grades, piece) => shareOfCourse(grades.of, grades.work, piece)),
);

/** The averages of up to three pieces before it in its category, then its own when it has one. Empty when it is the
    first. */
export const readTrend = kept((classId: ClassId, assessmentId: AssessmentId): readonly TrendPoint[] =>
  onPiece(classId, assessmentId, [], (grades, piece) => {
    const students = idsIn(classId);
    const pointOf = (work: AssessmentId, average: ColumnAverage): TrendPoint => {
      const { title = '', assigned = '' } = layer().work.read(classId, work) ?? {};
      const day = formatShortDate(assigned).replace(/, \d{4}$/, '');
      const words = averageText(grades.of, average, 'short');
      return { title, day: day || title, text: words, fill: fillOf(grades.of, average), isThis: work === assessmentId };
    };
    const earlier = earlierLikeIt(grades, students, piece).map(({ work, average }) => pointOf(work, average));
    const own = columnAverage(grades, students, { piece });
    if (!earlier.length) return [];
    return [...earlier.reverse(), ...(own ? [pointOf(assessmentId, own)] : [])];
  }),
);
