// What a student has been given of a grade, in a class that holds grades until they are returned. Undo asks (held.ts): a
// change made before a Return, here or on another device, is not taken back after it.
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import './layer.ts';
import { cellEntries } from '../shared/cell-copy.ts';
import { getGradeReturn } from '../shared/data-draft-returned.ts';
import { getRubricCheckIds } from '../shared/data-rubrics.ts';
import { _gradeOf } from '../shared/data-server-rows.ts';
import { GradeState } from '../shared/grade-state.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';
import { holdsGrades } from './waiting.ts';

/** Null for nothing given, or in a class where each save is given at once. */
export function givenNow({ classId, studentId, assessmentId }: Cell): unknown {
  if (!holdsGrades(classId)) return null;
  const row = fieldsOf(getGradeReturn(classId, studentId, assessmentId));
  const ticks = listOf(getRubricCheckIds(classId, studentId, assessmentId)).map(textOf);
  const entries = cellEntries(classId, studentId, assessmentId);
  const now = fieldsOf(_gradeOf(handBack(pieceOf(classId, assessmentId) ?? {}), handBack(entries), ticks));
  const copy = row['is_draft'] ? fieldsOf(row['returned_copy']) : now;
  return GradeState.copyOf({ ...copy, quiz: null }); // a quiz's answers are not undone here
}
