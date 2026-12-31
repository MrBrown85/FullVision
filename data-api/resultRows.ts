// A piece of work's results on each thing it is marked on: a row for each criterion of its rubric, or each competency.
import { averageLevelText } from '../layer/grades/column.ts';
import type { RowResult } from '../layer/grades/results.ts';
import { byCompetency, byRow } from '../layer/grades/results.ts';
import { levelRead } from '../layer/grades/scale.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { onPiece, WHOLE } from './classGrades.ts';
import { shortHeadingOf } from './competencyNames.ts';
import type { AssessmentId, ClassId, RowId } from './ids.ts';
import { toRowId } from './ids.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';
import type { LevelCount } from './results.ts';
import { levelsInOrder } from './results.ts';
import type { Shown } from './grades.ts';

export type ResultsBy = 'rubric' | 'competency';

export interface ResultRow {
  readonly id: RowId;
  /** "QAP1 Questioning", or the criterion's name. */
  readonly name: string;
  /** In the class's order. */
  readonly levels: readonly LevelCount[];
  /** '' when nobody counts. */
  readonly average: Shown;
}

type Result = RowResult & ReturnType<typeof byRow>[number];

type OnCompetency = ReturnType<typeof byCompetency>[number];

/** A competency's code, then its name; or the criterion's name. */
function nameOf(classId: ClassId, assessmentId: AssessmentId, row: Result | OnCompetency): string {
  if ('row' in row) {
    const { rows = [] } = readAssessment(classId, assessmentId) ?? {};
    return rows.find(({ id }) => id === (row.row || WHOLE))?.name ?? 'Criterion';
  }
  const competency = layer().things.read(classId, 'competency', row.competency);
  return [...new Set(competency ? [competency.code, shortHeadingOf(competency)] : [])].filter(Boolean).join(' ');
}

/** Empty when the work isn't marked that way. */
export const readResultRows = kept(
  (classId: ClassId, assessmentId: AssessmentId, by: ResultsBy): readonly ResultRow[] =>
    onPiece(classId, assessmentId, [], (grades, piece) => {
      const read = by === 'rubric' ? byRow : byCompetency;
      return read(grades, idsIn(classId), piece).map(row => ({
        id: toRowId('row' in row ? row.row : row.competency),
        name: nameOf(classId, assessmentId, row),
        levels: levelsInOrder(classId).map(({ level, name }) => ({
          level,
          name,
          students: row.each.flatMap(each => (each.level === level ? [each.student] : [])),
        })),
        average:
          row.average !== null
            ? { text: averageLevelText(grades.of, row.average, row.percent), level: levelRead(row.average) }
            : { text: '', level: 0 },
      }));
    }),
);
