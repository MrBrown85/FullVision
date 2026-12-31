// The teacher's own work in every class, to start a new assessment from. Choosing one saves nothing.
import type { NewAssessment, NewScoring } from './assessmentFields.ts';
import { formScoring, readWork } from './assessmentFields.ts';
import { kept } from './changes.ts';
import { readChoosable } from './choosable.ts';
import type { AssessmentId, ClassId, CompetencyId } from './ids.ts';
import { toLinkedTagId } from './ids.ts';
import { matchTags } from './matching.ts';
import { layer } from './parts.ts';
import { clonedTo } from './rubricElsewhere.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { freeName, readWholeRubric } from './wholeRubric.ts';

export interface PastWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** YYYY-MM-DD, or ''. */
  readonly assigned: string;
  readonly scoring: NewScoring;
  readonly outOf: number;
}

export interface PastStart {
  readonly work: NewAssessment;
  readonly competencyIds: readonly CompetencyId[];
  /** A copy of its rubric, from another class. */
  readonly rubric: WholeRubric | null;
}

const USUAL_TOTAL = 100;

/** Newest first. A class that hasn't loaded has none yet. */
export const readPastWork = kept((classId: ClassId): readonly PastWork[] =>
  layer()
    .work.list(classId)
    .map(piece => ({
      id: piece.id,
      title: piece.title,
      assigned: piece.assigned,
      scoring: formScoring(classId, { ...piece }),
      outOf: (piece.scoring === 'complete' ? 1 : piece.outOf) || USUAL_TOTAL,
    }))
    .sort((one, other) => other.assigned.localeCompare(one.assigned)),
);

/** What a piece brings to a new one in this class: from another class, its competencies by name and a copy of its rubric.
    Null when it is gone. */
export function readPastStart(classId: ClassId, from: ClassId, id: AssessmentId): PastStart | null {
  const work = readWork(from, id);
  if (!work) return null;
  if (from === classId) return { work, competencyIds: work.competencyIds, rubric: null };
  const { ids } = matchTags(from, classId, work.competencyIds.map(toLinkedTagId));
  const rubric = work.scoring === 'rubric' && work.rubricId ? readWholeRubric(from, work.rubricId) : null;
  return {
    work,
    competencyIds: readChoosable(classId).flatMap(one => (ids.includes(one.storedAs) ? one.id : [])),
    rubric: rubric && clonedTo(classId, from, rubric, freeName(classId, rubric.name)),
  };
}
