// One assessment as the data layer keeps it, for the reads that hand it back to calc.ts. Not for a screen: screens read
// readAssessment (assessments.ts).
import { kept } from './changes.ts';
import { fieldsOf, listOf } from './check.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';

type Fields = Readonly<Record<string, unknown>>;

const piecesOf = kept(
  (classId: ClassId): ReadonlyMap<unknown, Fields> =>
    new Map(
      listOf(getAssignedAssessments(classId)).map(row => {
        const piece = fieldsOf(row);
        return [piece['id'], piece];
      }),
    ),
);

/** Null when it is not in the class, or is still a draft. */
export const pieceOf = (classId: ClassId, assessmentId: AssessmentId): Fields | null =>
  piecesOf(classId).get(assessmentId) ?? null;
