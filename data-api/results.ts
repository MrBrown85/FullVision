// How the class did on one assessment: its average, how the scores spread over the levels, and who is where. Always the
// whole class, whatever the page shows. shared/calc.ts works out every figure and writes it in the class's grading style.
// No figure compares a group of students with the class (docs/DECISIONS.md, Class Results).
import { kept } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import {
  assessmentCellValue,
  assessmentCourseShare,
  classColumnAverage,
  classColumnAverageShortText,
  classColumnAverageText,
  classColumnLevelCounts,
  classColumnSpread,
  classColumnStatusCounts,
  classFeedbackCounts,
  classSpreadFigureText,
  classSpreadRangeText,
  completionCounts,
  courseGradeMode,
  earlierInCategory,
  levelBands,
  levelBarPercent,
  levelWord,
  studentPointsReading,
} from '../shared/calc.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { readClassAverage } from './overall.ts';
import { pieceOf } from './piece.ts';
import { everyone } from './students.ts';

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

export const idsOf = (list: unknown): readonly StudentId[] => listOf(list).map(toStudentId);
const scored = (classId: ClassId, assessmentId: AssessmentId) => ({
  students: everyone(classId),
  piece: pieceOf(classId, assessmentId) ?? {},
});

/** How full a bar of an average is, in percent. */
function fillOf(classId: ClassId, average: unknown): number {
  const { avg, pct, percent } = fieldsOf(average);
  const share = numberOf(pct) ?? (courseGradeMode(classId) === 'proficiency' ? null : numberOf(percent));
  return Math.min(100, Math.max(0, share ?? levelBarPercent(classId, numberOf(avg))));
}

export const readClassFigure = kept((classId: ClassId, assessmentId: AssessmentId): ClassFigure => {
  const { students, piece } = scored(classId, assessmentId);
  const average: unknown = classColumnAverage(classId, students, { assessment: handBack(piece) });
  if (!average) return { text: '', level: 0, word: '', fill: 0 };
  const { avg, pct } = fieldsOf(average);
  const isWorded = numberOf(pct) === null && courseGradeMode(classId) === 'proficiency';
  return {
    text: textOf(classColumnAverageText(classId, handBack(piece), handBack(average))),
    level: readClassAverage(classId, assessmentId).level,
    word: isWorded ? textOf(levelWord(classId, numberOf(avg))) : '',
    fill: fillOf(classId, average),
  };
});

/** The levels in the class's own order, each with its students. */
export const readLevelCounts = kept((classId: ClassId, assessmentId: AssessmentId): readonly LevelCount[] => {
  const { students, piece } = scored(classId, assessmentId);
  const ids = fieldsOf(classColumnLevelCounts(classId, students, { assessment: handBack(piece) }).ids);
  return levelBands(classId).map(({ level, label }) => ({ level, name: label, students: idsOf(ids[level]) }));
});

export const readStanding = kept((classId: ClassId, assessmentId: AssessmentId): Standing => {
  const { students, piece } = scored(classId, assessmentId);
  const counts = classColumnStatusCounts(classId, students, handBack(piece));
  return {
    scored: counts.scored,
    total: counts.total,
    missing: idsOf(counts.missing),
    excused: idsOf(counts.excused),
    late: idsOf(counts.late),
  };
});

/** Null when nobody counts. */
export const readSpan = kept((classId: ClassId, assessmentId: AssessmentId): Span | null => {
  const { students, piece } = scored(classId, assessmentId);
  const spread: unknown = classColumnSpread(classId, students, { assessment: handBack(piece) });
  if (!spread) return null;
  const figure = (which: 'median' | 'low' | 'high') =>
    textOf(classSpreadFigureText(classId, handBack(piece), handBack(spread), which));
  return {
    median: figure('median'),
    lowest: figure('low'),
    highest: figure('high'),
    range: textOf(classSpreadRangeText(classId, handBack(piece), handBack(spread))),
  };
});

/** The weakest first. */
export const readBelow = kept((classId: ClassId, assessmentId: AssessmentId): readonly Below[] => {
  const { students, piece } = scored(classId, assessmentId);
  const spread = fieldsOf(classColumnSpread(classId, students, { assessment: handBack(piece) }));
  const low = readLevelCounts(classId, assessmentId).filter(({ level }) => level < 3);
  return idsOf(listOf(spread['values']).map(value => fieldsOf(value)['sid'])).flatMap(studentId => {
    const at = low.find(({ students: ids }) => ids.includes(studentId));
    if (!at) return [];
    const { kind, text, value } = fieldsOf(assessmentCellValue(classId, studentId, handBack(piece)));
    const points =
      kind === 'points' ? studentPointsReading(classId, studentId, handBack(piece), numberOf(value) ?? 0) : null;
    const shown = textOf(points ? points.text : text);
    return [{ studentId, isMissing: kind === 'status', text: shown, level: at.level, name: at.name }];
  });
});

export const readCompletion = kept((classId: ClassId, assessmentId: AssessmentId): Completion => {
  const { students, piece } = scored(classId, assessmentId);
  const counts = completionCounts(classId, students, handBack(piece));
  return {
    complete: idsOf(counts.complete),
    incomplete: idsOf(counts.incomplete),
    unmarked: idsOf(counts.unmarked),
    missing: idsOf(counts.missing),
    excused: idsOf(counts.excused),
  };
});

export const readFeedback = kept((classId: ClassId, assessmentId: AssessmentId): Feedback => {
  const { students, piece } = scored(classId, assessmentId);
  const { withComment, without } = classFeedbackCounts(classId, students, handBack(piece));
  return { written: withComment.length, without: idsOf(without) };
});

/** Roughly how much of the course grade it is, in percent. Null in a Proficiency class, or when it counts nowhere. */
export const readCourseShare = kept((classId: ClassId, assessmentId: AssessmentId): number | null =>
  numberOf(assessmentCourseShare(classId, handBack(pieceOf(classId, assessmentId) ?? {}))),
);

/** The averages of up to three pieces before it in its category, then its own when it has one. Empty when it is the
    first. */
export const readTrend = kept((classId: ClassId, assessmentId: AssessmentId): readonly TrendPoint[] => {
  const { students, piece } = scored(classId, assessmentId);
  const pointOf = (work: Readonly<Record<string, unknown>>, average: unknown, isThis: boolean): TrendPoint => {
    const title = textOf(work['title']);
    const day = textOf(formatShortDate(textOf(work['date'] || work['dateAssigned']))).replace(/, \d{4}$/, '');
    const text = textOf(classColumnAverageShortText(classId, handBack(work), handBack(average)));
    return { title, day: day || title, text, fill: fillOf(classId, average), isThis };
  };
  const earlier = listOf(earlierInCategory(classId, handBack(piece))).map(row => {
    const { assessment, average } = fieldsOf(row);
    return pointOf(fieldsOf(assessment), average, false);
  });
  const own: unknown = classColumnAverage(classId, students, { assessment: handBack(piece) });
  if (!earlier.length) return [];
  return [...earlier.reverse(), ...(own ? [pointOf(piece, own, true)] : [])];
});
