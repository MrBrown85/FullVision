// Changing an assessment: what the form opens with, and saving only what the teacher changed.
import type { Fields as Opaque } from '../data-api/check.ts';
import { may } from './access.ts';
import type { NewAssessment } from './assessmentFields.ts';
import { changedIn, pieceFrom, readWork, storedFrom, storedPiece, writePiece } from './assessmentFields.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { hasAll } from './newAssessment.ts';
import { layer } from './parts.ts';
import { isShownOn, markOn } from './separate.ts';
import { everyone } from './students.ts';

export interface OpenedWork {
  readonly work: NewAssessment;
  readonly isDraft: boolean;
  /** How many students have a score or feedback on it. */
  readonly scored: number;
}

export interface Edit {
  readonly id: AssessmentId;
  /** As the form opened. */
  readonly was: NewAssessment;
  readonly now: NewAssessment;
  /** A Draft, given out with this save. */
  readonly assigns?: boolean;
}

export type Edited = 'saved' | 'not allowed' | 'not found';

const GIVEN = new Set(['score', 'level', 'line', 'beyond', 'own', 'comment', 'reading']);

/** How many students have a score or feedback on it. `isShown`: which parts of a mark count, those on it now if none is
    given. */
export const scoredOn = (
  classId: ClassId,
  assessmentId: AssessmentId,
  isShown: ReturnType<typeof isShownOn> = isShownOn({ classId, assessmentId }),
): number =>
  everyone(classId).filter(({ id: studentId }) =>
    Object.values(markOn({ classId, studentId, assessmentId }).parts)
      .filter(isShown)
      .some(({ part, put }) => GIVEN.has(part) && put !== null),
  ).length;

/** Null when it is not in the class. */
export const readOpened = kept((classId: ClassId, id: AssessmentId): OpenedWork | null => {
  const work = readWork(classId, id);
  if (!work) return null;
  return { work, isDraft: Boolean(layer().work.read(classId, id)?.isDraft), scored: scoredOn(classId, id) };
});

/** The piece as the save would leave it: only what the form changed is changed. Null when it is gone. A Draft given out
    whose Date Assigned is already past moves to today. */
export function editedPiece(classId: ClassId, { id, was, now, assigns }: Edit): Opaque | null {
  const before = storedPiece(classId, id);
  if (!before) return null;
  const changed = { ...before, ...changedIn(storedFrom(classId, was), storedFrom(classId, now)) };
  // Individual work has no rows graded for each student: made pair or group work again, it starts as its rubric does.
  const isAlone = [before, changed].some(piece => pieceFrom(piece).way === 'alone');
  const after = isAlone ? { ...changed, eachStudent: [] } : changed;
  const { isDraft, assigned } = pieceFrom(after);
  if (!assigns || !isDraft) return after;
  const today = layer().today(classId);
  return { ...after, isDraft: false, assigned: assigned < today ? today : assigned };
}

/** Writes a piece in place of what it was. The levels that go with it are the layer's to carry. */
export const writeEdited = (classId: ClassId, id: AssessmentId, _before: Opaque, after: Opaque): void =>
  writePiece(classId, id, after);

/** Saves it. The teacher has already been asked about any grade it moves (gradeMoves.ts). */
export function saveEdit(classId: ClassId, edit: Edit): Edited {
  if (!may(classId, 'edit')) return 'not allowed';
  const after = editedPiece(classId, edit);
  if (!after || !hasAll(classId, edit.now)) return 'not found';
  writePiece(classId, edit.id, after);
  return 'saved';
}
