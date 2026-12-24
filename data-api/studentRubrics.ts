// How one student did on each criterion of a rubric, over every assessment that used it, the oldest first.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { CompetencyLevel, CompetencyStanding } from './competencyLevels.ts';
import { levelOf, movedOver } from './competencyLevels.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import { nearestScoreLevel, rubricCriterionAverage, rubricCriterionLevel } from '../shared/calc.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { pieceOf } from './piece.ts';
import { readPieceGroups } from './pieceGroups.ts';

interface RubricCell extends Shown {
  /** The level as the class shows it: "3.3 · 82%". '' when it wasn't scored. */
  readonly full: string;
}

interface CriterionRow {
  readonly name: string;
  /** In the order of `pieces`. */
  readonly cells: readonly RubricCell[];
  readonly moved: CompetencyStanding['moved'];
  readonly average: CompetencyLevel;
}

export interface RubricLevels {
  readonly id: string;
  readonly name: string;
  readonly pieces: readonly { readonly id: AssessmentId; readonly title: string; readonly date: string }[];
  readonly criteria: readonly CriterionRow[];
}

export const readRubricLevels = kept((classId: ClassId, studentId: StudentId): readonly RubricLevels[] =>
  readPieceGroups(classId, studentId, 'rubric')
    .filter(({ id }) => id && fieldsOf(getRubricById(classId, id))['id'])
    .map(({ id, name, pieces }) => {
      const used = pieces
        .map(piece => pieceOf(classId, piece) ?? {})
        .sort((a, b) => textOf(a['date']).localeCompare(textOf(b['date'])));
      const criteria = listOf(fieldsOf(getRubricById(classId, id))['criteria'])
        .filter(Boolean)
        .map(fieldsOf);
      return {
        id,
        name,
        pieces: used.map(piece => ({
          id: toAssessmentId(piece['id']),
          title: textOf(piece['title']),
          date: textOf(piece['date']).slice(0, 10),
        })),
        criteria: criteria.map(criterion => {
          const values = used.map(piece => numberOf(rubricCriterionLevel(classId, studentId, piece, criterion)));
          return {
            name: textOf(criterion['name']) || 'Criterion',
            cells: values.map(value => ({
              ...nearestScoreLevel(value),
              full: value === null ? '' : levelOf(classId, value).text,
            })),
            moved: movedOver(
              classId,
              values.flatMap((value, at) =>
                value === null ? [] : [{ date: textOf(used[at]?.['date']), score: value }],
              ),
            ),
            average: levelOf(classId, rubricCriterionAverage(classId, studentId, used, criterion)),
          };
        }),
      };
    }),
);
