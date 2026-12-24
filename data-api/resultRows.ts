// A piece of work's results on each thing it is marked on: a row for each criterion of its rubric, or each competency.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, RowId } from './ids.ts';
import { toRowId } from './ids.ts';
import './layer.ts';
import {
  classCompetencyGrid,
  classRubricGrid,
  formatColumnAverageLevel,
  levelBands,
  roundLevel,
} from '../shared/calc.ts';
import { getTagById } from '../shared/data-learning-map.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { pieceOf } from './piece.ts';
import type { LevelCount } from './results.ts';
import { idsOf } from './results.ts';
import { everyone } from './students.ts';

export type ResultsBy = 'rubric' | 'competency';

export interface ResultRow {
  readonly id: RowId;
  /** "QAP1 Questioning", or the criterion's name. */
  readonly name: string;
  /** In the class's order. */
  readonly levels: readonly LevelCount[];
  /** '' when nobody has a level on it. */
  readonly average: Shown;
}

/** A competency's code, then its name. A long random id is never shown. */
function competencyName(classId: ClassId, id: string): string {
  const tag = fieldsOf(getTagById(classId, id));
  const own = textOf(tag['id']);
  const code = textOf(tag['code']) || (_isUuid(own) ? '' : own);
  const name = textOf(tag['shortName']) || textOf(tag['label']) || textOf(tag['text']);
  return (code !== name ? [code, name] : [code]).filter(Boolean).join(' ');
}

function averageOf(classId: ClassId, avg: number | null, percent: number): Shown {
  if (!avg) return { text: '', level: 0 };
  return {
    text: textOf(formatColumnAverageLevel(classId, avg, percent)),
    level: Math.min(4, Math.max(1, roundLevel(avg))),
  };
}

/** Empty when the work isn't marked that way. */
export const readResultRows = kept(
  (classId: ClassId, assessmentId: AssessmentId, by: ResultsBy): readonly ResultRow[] => {
    const [students, piece] = [everyone(classId), pieceOf(classId, assessmentId) ?? {}];
    const read = by === 'rubric' ? classRubricGrid : classCompetencyGrid;
    return listOf(read(classId, students, piece)?.rows).map(value => {
      const row = fieldsOf(value);
      const [id, ids] = [textOf(row['id']), fieldsOf(row['ids'])];
      const isCriterion = row['kind'] === 'criterion';
      return {
        id: toRowId(id),
        name: isCriterion ? textOf(row['name']) || 'Criterion' : competencyName(classId, id) || id,
        levels: levelBands(classId).map(({ level, label }) => ({ level, name: label, students: idsOf(ids[level]) })),
        average: averageOf(classId, numberOf(row['avg']), numberOf(row['percent']) ?? 0),
      };
    });
  },
);
