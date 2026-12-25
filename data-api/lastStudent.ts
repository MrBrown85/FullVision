// The student whose comment was last open in a class, for the Mac app. It has no address to keep them in, so they are kept on
// this Mac where today's page keeps them, and `readLastStudent` finds them after a quit.
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import { keepLastStudent } from './reportComments.ts';

export function keepLastOpened(classId: ClassId, studentId: StudentId): void {
  keepLastStudent(classId, studentId);
  const key = `gb-tq-student-${classId}`;
  if (getViewPref(key) !== studentId) _safeLSSet(key, studentId);
}
