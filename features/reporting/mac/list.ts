// The student list beside Write Comments, for the Mac (app/useCommentRoster.ts), and what the page loads as it opens.
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { loadAttendance } from '../../../data-api/commentSaved.ts';
import { loadAnswers } from '../../../data-api/commentVoice.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { loadOwn } from '../../../data-api/ownSentences.ts';
import { readComments, readHasCourses, readReportShown } from '../../../data-api/reportComments.ts';
import { readReportRoster } from '../../../data-api/reportRoster.ts';
import { noteOf } from '../model/comments.ts';
import { isLookDue, lookOf, workOutLook } from '../model/look.ts';
import { besideOf } from '../model/page.ts';

interface CommentNote {
  readonly studentId: StudentId;
  /** The reason to look, else where the comment stands. */
  readonly words: string;
  readonly isReady: boolean;
  /** Approved, and a sentence no longer holds. */
  readonly hasChanged: boolean;
  /** There is a reason to look at it. */
  readonly needsLook: boolean;
}

/** Null for a class with two or more courses, which this page doesn't show. */
export function readCommentNotes(classId: ClassId): readonly CommentNote[] | null {
  if (readHasCourses(classId)) return null;
  const report = readReportShown(classId);
  return readComments(classId, report).map(comment => {
    const { studentId } = comment;
    const look = lookOf({ classId, studentId, report });
    return { studentId, ...noteOf(comment, look), needsLook: look !== '' };
  });
}

/** Works out one more student's reason, so the page can answer a press in between. False when all are known. */
export function nextLookWorkedOut(classId: ClassId): boolean {
  if (readHasCourses(classId)) return false;
  const report = readReportShown(classId);
  const due = readReportRoster(classId, report).find(({ id }) => isLookDue({ classId, studentId: id, report }));
  if (due) workOutLook({ classId, studentId: due.id, report });
  return due !== undefined;
}

/** Whose comment an arrow opens. `isNarrowed`: the list hides the ones with no reason to look. */
export function studentBeside(
  classId: ClassId,
  studentId: StudentId,
  isDown: boolean,
  isNarrowed: boolean,
): StudentId | null {
  const report = readReportShown(classId);
  const students = readReportRoster(classId, report);
  const at = students.findIndex(({ id }) => id === studentId);
  const isIn = (id: StudentId) => !isNarrowed || lookOf({ classId, studentId: id, report }) !== '';
  return besideOf(students, at, isIn)[isDown ? 'below' : 'above'];
}

/** What only this page needs. It is drawn again as each comes in. */
export async function loadWriting(classId: ClassId): Promise<void> {
  await Promise.all([loadCommentEngine(), loadOwn(), loadAnswers(classId), loadAttendance(classId)]);
}
