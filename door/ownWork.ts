// What one student has put on a piece by themselves, whoever they are graded with.
import type { OwnWork } from '../data-api/changeGroups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { partsIn } from './recorded.ts';
import { sentOf } from './sentWork.ts';
import { pagesIn } from './whatCame.ts';

export function ownWork(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): OwnWork {
  const own = sentOf({ classId, assessmentId, studentId, isOwn: true });
  // A group's recording is under whoever sent it, and each part names who recorded it.
  const all = layer().handins.of(classId, { student: studentId, work: assessmentId });
  const parts = new Set(all.flatMap(partsIn).flatMap(({ id, by }) => (by === studentId ? [id] : [])));
  return {
    isGraded: layer().teams.isBegun(classId, studentId, assessmentId),
    photos: own.reduce((sum, sent) => sum + pagesIn(sent).length, 0),
    hasWriting: own.some(({ writing }) => writing !== null),
    parts: parts.size,
  };
}
