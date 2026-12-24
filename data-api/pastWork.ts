// The teacher's own work in every class, to start a new assessment from. Choosing one saves nothing.
import { storedPiece } from './assessmentFields.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { NewAssessment } from './assessmentFields.ts';
import { formScoring, readWork } from './assessmentFields.ts';
import type { NewScoring } from './assessmentFields.ts';
import { readChoosable } from './choosable.ts';
import type { AssessmentId, ClassId, CompetencyId } from './ids.ts';
import { toAssessmentId, toLinkedTagId } from './ids.ts';
import './layer.ts';
import { matchTags } from './matching.ts';
import { clonedTo } from './rubricElsewhere.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { freeName, readWholeRubric } from './wholeRubric.ts';
import { pieceTotal } from '../shared/calc.ts';
import { getAssessments } from '../shared/data-assessments.ts';

export interface PastWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** YYYY-MM-DD, or ''. */
  readonly assigned: string;
  readonly scoring: NewScoring;
  readonly outOf: number;
}

/** Newest first. A class that hasn't loaded has none yet. */
export const readPastWork = kept((classId: ClassId): readonly PastWork[] =>
  listOf(getAssessments(classId))
    .map(fieldsOf)
    .filter(piece => piece['title'])
    .map(piece => ({
      id: toAssessmentId(piece['id']),
      title: textOf(piece['title']),
      assigned: textOf(piece['dateAssigned']) || textOf(piece['date']),
      scoring: formScoring(classId, piece),
      outOf: numberOf(pieceTotal(piece)) || 100,
    }))
    .sort((a, b) => b.assigned.localeCompare(a.assigned)),
);

export interface PastStart {
  readonly work: NewAssessment;
  readonly competencyIds: readonly CompetencyId[];
  /** A copy of its rubric, from another class. */
  readonly rubric: WholeRubric | null;
}

/** What a piece brings to a new one in this class: from another class, its competencies by name and a copy of its rubric.
    Null when it is gone. */
export function readPastStart(classId: ClassId, from: ClassId, id: AssessmentId): PastStart | null {
  const work = readWork(from, id);
  if (!work) return null;
  if (from === classId) return { work, competencyIds: work.competencyIds, rubric: null };
  const tagIds = listOf(storedPiece(from, id)?.['tagIds']).map(toLinkedTagId);
  const { ids } = matchTags(from, classId, tagIds);
  const rubric = work.scoring === 'rubric' && work.rubricId ? readWholeRubric(from, work.rubricId) : null;
  return {
    work,
    competencyIds: readChoosable(classId).flatMap(one => (ids.includes(one.storedAs) ? one.id : [])),
    rubric: rubric && clonedTo(classId, from, rubric, freeName(classId, rubric.name)),
  };
}
