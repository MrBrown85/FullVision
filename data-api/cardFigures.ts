// What a student's card on the Dashboard is made of, beside their competencies: which way their marks are going, what is
// Missing or not assessed, and what was last noticed about them.
import { readAssessments } from './assessments.ts';
import { kept, keptForStudent } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { ClassId, RowId, StudentId } from './ids.ts';
import { toRowId } from './ids.ts';
import './layer.ts';
import {
  getCountedTagScores,
  getOverallProficiency,
  getTagScores,
  levelWord,
  samePieceDateOrder,
} from '../shared/calc.ts';
import { scoreModValue } from '../shared/constants.ts';
import { getAllTags } from '../shared/data-learning-map.ts';
import { getStudentQuickObs } from '../shared/data-observations.ts';
import { getAssignmentStatus } from '../shared/data-scoring.ts';
import { _dayNum } from '../shared/data-utilities.ts';
import type { ObservationType } from './observations.ts';
import { TYPES } from './observations.ts';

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

/** Under this many marks there is no telling. */
const FEWEST = 4;
/** Of a level. */
const ENOUGH = 0.2;

const meanOf = (marks: readonly number[]): number => marks.reduce((sum, mark) => sum + mark, 0) / marks.length;

/** The later half of what counts toward the student's grade against the earlier half. An assessment is in it once for each
 * competency it carries, and an odd one in the middle is in the later half. */
function trendOf(classId: ClassId, studentId: StudentId, tagIds: readonly RowId[]): Trend {
  const marks = tagIds
    .flatMap(tag => getCountedTagScores(classId, studentId, tag))
    .filter(({ score }) => Number(score) > 0)
    .sort(
      (a, b) =>
        textOf(a.date).localeCompare(textOf(b.date)) || samePieceDateOrder(classId, a.assessmentId, b.assessmentId),
    )
    .map(mark => scoreModValue(mark));
  if (marks.length < FEWEST) return 'steady';
  const middle = Math.floor(marks.length / 2);
  const change = [meanOf(marks.slice(0, middle)), meanOf(marks.slice(middle))] as const;
  if (change[1] > change[0] + ENOUGH) return 'rising';
  return change[1] < change[0] - ENOUGH ? 'falling' : 'steady';
}

export const readCardFigures = keptForStudent((classId: ClassId, studentId: StudentId): CardFigures => {
  const tagIds = listOf(getAllTags(classId)).map(tag => toRowId(fieldsOf(tag)['id']));
  const isScored = (tag: RowId) =>
    listOf(getTagScores(classId, studentId, tag)).some(mark => (numberOf(fieldsOf(mark)['score']) ?? 0) > 0);
  return {
    word: textOf(levelWord(classId, getOverallProficiency(classId, studentId))),
    trend: trendOf(classId, studentId, tagIds),
    missing: readAssessments(classId).filter(({ id }) => getAssignmentStatus(classId, studentId, id) === 'NS').length,
    notAssessed: tagIds.filter(tag => !isScored(tag)).length,
  };
});

/** What was last noticed about a student. */
export interface Noticed {
  /** The three newest, null for one with no type. */
  readonly types: readonly (ObservationType | null)[];
  /** Since the last. Null when there is none. */
  readonly days: number | null;
  readonly count: number;
}

const dayOf = (row: unknown): string => {
  const { date, created } = fieldsOf(row);
  const day = (textOf(date) || textOf(created)).slice(0, 10);
  return /^\d{4}-\d\d-\d\d$/.test(day) ? day : '';
};

/** `today`: the class's own day, as YYYY-MM-DD. */
export const readNoticed = kept((classId: ClassId, studentId: StudentId, today: string): Noticed => {
  const rows = listOf(getStudentQuickObs(classId, studentId));
  const last = rows.map(dayOf).reduce((latest, day) => (day > latest ? day : latest), '');
  return {
    types: rows.slice(0, 3).map(row => oneOf(fieldsOf(row)['sentiment'], TYPES)),
    days: last ? Math.max(0, _dayNum(today) - _dayNum(last)) : null,
    count: rows.length,
  };
});
