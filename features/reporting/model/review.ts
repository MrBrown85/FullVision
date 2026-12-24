// Suggested for Your Bank: the sentences the teacher changed in a class's comments, offered once the last one is approved.
import { sentencesOf } from '../../../data-api/commentEngine.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { isNoted, isReviewDue, noteForReview, readReview } from '../../../data-api/ownSentences.ts';
import { readSavedComment } from '../../../data-api/commentSaved.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Desk } from './desk.ts';
import { readDesk } from './desk.ts';
import { aboutDesk, asOwnRow } from './own.ts';

/** How many are offered at a time. */
export const SHOWN = 3;

/** Notes an approved comment's sentences, as they were true when it was approved. */
export function noteApproved(desk: Desk, student: Student): void {
  const { classId, report } = desk.place;
  const rows = desk.rows.flatMap(row => sentencesOf(row.text).map(text => ({ ...asOwnRow(row), text })));
  noteForReview({ classId, report }, student.name, rows, aboutDesk(desk));
}

/** Whether there is anything to offer now: every comment is approved, and a sentence waits for an answer. */
export function isReviewReady(
  classId: ClassId,
  report: number,
  students: readonly Student[],
  isJustDone: boolean,
): boolean {
  const of = { classId, report };
  const placeOf = (studentId: StudentId) => ({ classId, studentId, report });
  const isDone = students.length > 0 && students.every(({ id }) => readSavedComment(placeOf(id)).approvedAt);
  if (!isDone || !isReviewDue(of, isJustDone)) return false;
  // One approved before this visit is read from what was saved.
  for (const student of students) {
    const desk = isNoted(of, student.id) ? null : readDesk(placeOf(student.id));
    if (desk) noteApproved(desk, student);
  }
  return (
    readReview(
      of,
      students.map(({ id }) => id),
    ).waiting.length > 0
  );
}

/** The next student not yet approved, after this one and round to the top. Null once they all are. */
export function nextToApprove(
  classId: ClassId,
  report: number,
  students: readonly Student[],
  from: StudentId,
): StudentId | null {
  const at = students.findIndex(({ id }) => id === from);
  const after = [...students.slice(at + 1), ...students.slice(0, at + 1)];
  return after.find(({ id }) => !readSavedComment({ classId, studentId: id, report }).approvedAt)?.id ?? null;
}
