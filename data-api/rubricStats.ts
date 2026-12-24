// How a class has scored on a rubric so far, for the teacher alone. One level a student for each assessment, read as the
// printed sheet reads it. A + or − doesn't move the level, and Drafts and Excused students are left out.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId, RubricId } from './ids.ts';
import { toRowId, toStudentId } from './ids.ts';
import './layer.ts';
import { getAssessmentOverallScore, roundLevel } from '../shared/calc.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { getAssignmentStatus } from '../shared/data-scoring.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { readAssignments } from './classAssignments.ts';
import { entriesOf, givenOn, roster } from './rubricSheets.ts';
import { readRubricUses } from './wholeRubric.ts';

/** How many at each level, 1 to 4. */
export type LevelTally = Readonly<Record<string, number>>;

export interface RubricStats {
  readonly scores: number;
  readonly assessments: number;
  readonly byRow: Readonly<Record<RowId, LevelTally>>;
  /** Each student's own level on the whole rubric, for one linked to no competency. Null for the rest. */
  readonly overall: LevelTally | null;
}

const NONE: LevelTally = { 1: 0, 2: 0, 3: 0, 4: 0 };

function tallied(levels: readonly number[]): LevelTally {
  const tally: Record<string, number> = { ...NONE };
  for (const level of levels) if (level >= 1 && level <= 4) tally[level] = (tally[level] ?? 0) + 1;
  return tally;
}

/** On the assessments given, of those that use the rubric. */
export const readRubricStats = kept(
  (classId: ClassId, rubricId: RubricId, only: readonly AssessmentId[]): RubricStats => {
    const drafts = readAssignments(classId).flatMap(({ id, isDraft }) => (isDraft ? id : []));
    const uses = readRubricUses(classId, rubricId)
      .map(({ id }) => id)
      .filter(id => !drafts.includes(id) && (!only.length || only.includes(id)));
    const students = roster(classId).map(({ id }) => toStudentId(id));
    const marked = uses.flatMap(assessmentId =>
      students
        .filter(studentId => getAssignmentStatus(classId, studentId, assessmentId) !== 'EXC')
        .map(studentId => ({ studentId, assessmentId, entries: entriesOf(classId, studentId, assessmentId) })),
    );
    const rows = listOf(fieldsOf(getRubricById(classId, rubricId))['criteria']).map(fieldsOf);
    const byRow = rows.map(row => {
      const levels = marked.map(({ entries }) => givenOn(row, entries).level);
      return [toRowId(row['id']), tallied(levels)] as const;
    });
    const isCustom = rows.length > 0 && rows.every(row => !listOf(row['tagIds']).length);
    const overall = marked.flatMap(({ studentId, assessmentId }) => {
      const value = isCustom ? getAssessmentOverallScore(classId, studentId, assessmentId) : null;
      return value ? Math.min(4, Math.max(1, roundLevel(value))) : [];
    });
    return {
      scores: byRow.flatMap(([, tally]) => Object.values(tally)).reduce((sum, count) => sum + count, 0),
      assessments: uses.length,
      byRow: Object.fromEntries(byRow),
      overall: isCustom ? tallied(overall) : null,
    };
  },
);

const SHOWN = 'gb-rubric-bank-stats';

/** Whether the teacher sees them, for every rubric, on this device. */
export const readShowsStats = kept((): boolean => _safeParseLS(SHOWN, true) !== false);

export function setShowsStats(isOn: boolean): void {
  _safeLSSet(SHOWN, JSON.stringify(isOn));
  noteChoice();
}

const CHOSEN = 'gb-rubric-bank-chosen';

/** The rubric last looked at in the class, on this device. '' for none. */
export const readLastRubric = (classId: ClassId): string => textOf(fieldsOf(_safeParseLS(CHOSEN, {}))[classId]);

export function keepLastRubric(classId: ClassId, id: RubricId): void {
  _safeLSSet(CHOSEN, JSON.stringify({ ...fieldsOf(_safeParseLS(CHOSEN, {})), [classId]: id }));
}
