// Changing an assessment: what the form opens with, and saving only what the teacher changed.
import { may } from './access.ts';
import type { NewAssessment } from './assessmentFields.ts';
import { readWork, storedFrom, storedPiece, writePiece } from './assessmentFields.ts';
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { undoGrading } from './gradeMoves.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import './layer.ts';
import { isDibelsScored, isPointsScored, isUnlinkedTag, scoreTagIds } from '../shared/constants.ts';
import { hasScoreOrFeedback } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { courseToday } from '../shared/data.ts';
import { Grader } from '../shared/grader.ts';
import { hasAll } from './newAssessment.ts';
import { isSame } from './same.ts';
import { everyone } from './students.ts';

export interface OpenedWork {
  readonly work: NewAssessment;
  readonly isDraft: boolean;
  /** How many students have a score or feedback on it. */
  readonly scored: number;
}

/** Null when it is not in the class. */
export const readOpened = kept((classId: ClassId, id: AssessmentId): OpenedWork | null => {
  const work = readWork(classId, id);
  if (!work) return null;
  return {
    work,
    isDraft: Boolean(storedPiece(classId, id)?.['isDraft']),
    scored: everyone(classId).filter(student => hasScoreOrFeedback(classId, student.id, id)).length,
  };
});

export interface Edit {
  readonly id: AssessmentId;
  /** As the form opened. */
  readonly was: NewAssessment;
  readonly now: NewAssessment;
  /** A Draft, given out with this save. */
  readonly assigns?: boolean;
}

/** The piece as the save would leave it: only what the form changed is changed. Null when it is gone. */
export function editedPiece(classId: ClassId, { id, was, now, assigns }: Edit): Fields | null {
  const before = storedPiece(classId, id);
  if (!before) return null;
  const [old, next] = [storedFrom(classId, was), storedFrom(classId, now)];
  const names = [...new Set([...Object.keys(old), ...Object.keys(next)])];
  const changed = names.filter(name => !isSame(old[name], next[name]));
  const kept = Object.entries(before).filter(([name]) => !changed.includes(name));
  const written = changed.flatMap(name => (name in next ? [[name, next[name]] as const] : []));
  const after: Fields = Object.fromEntries([...kept, ...written]);
  return assigns && after['isDraft'] ? assignedToday(classId, after) : after;
}

/** A Draft given out: a Date Assigned already past moves to today, and one ahead is kept. */
function assignedToday(classId: ClassId, draft: Fields): Fields {
  const { isDraft: _isDraft, ...piece } = draft;
  const today = courseToday(classId);
  const assigned = textOf(piece['dateAssigned']) || textOf(piece['date']);
  return assigned.slice(0, 10) < today ? { ...piece, date: today, dateAssigned: today } : piece;
}

export type Edited =
  | { readonly result: 'not allowed' | 'not found' }
  /** `undo` takes back what moved grades. Null when nothing did. */
  | { readonly result: 'saved'; readonly undo: ChangeId | null };

/** Saves it. The teacher has already been asked about any grade it moves (gradeMoves.ts). */
export function saveEdit(classId: ClassId, edit: Edit): Edited {
  if (!may(classId, 'edit')) return { result: 'not allowed' };
  const before = storedPiece(classId, edit.id);
  const after = editedPiece(classId, edit);
  if (!before || !after || !hasAll(classId, edit.now)) return { result: 'not found' };
  const held = structuredClone(before);
  if (!isSame(held, after)) {
    const { successCriteria: _old, ...written } = after;
    writePiece(classId, edit.id, written);
    carryOverall(classId, held, after);
  }
  return { result: 'saved', undo: undoGrading(classId, held, after) };
}

/** Work graded with one Overall level, then given competencies: a leftover Overall counts for nothing (calc.ts), so each
    student's goes on every one of them not yet scored. The Overall stays, for if they are taken off again. */
function carryOverall(classId: ClassId, before: Fields, after: Fields): void {
  if (after['rubricId'] || isPointsScored(after) || isDibelsScored(after)) return;
  const rowsOf = (piece: Fields) => listOf(scoreTagIds(piece, classId)).map(textOf);
  const [wasOn, rows] = [rowsOf(before)[0], rowsOf(after)];
  if (!wasOn || !isUnlinkedTag(wasOn) || !rows[0] || isUnlinkedTag(rows[0])) return;
  const id = textOf(after['id']);
  for (const [studentId, entries] of Object.entries(fieldsOf(getScores(classId)))) {
    const own = listOf(entries)
      .map(fieldsOf)
      .filter(entry => entry['assessmentId'] === id);
    const overall = own.find(entry => isUnlinkedTag(textOf(entry['tagId'])) && Number(entry['score']) > 0);
    if (!overall) continue;
    for (const row of rows.filter(tag => !own.some(entry => entry['tagId'] === tag)))
      Grader.carryOverall(classId, studentId, id, row, overall);
  }
}
