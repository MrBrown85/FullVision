// @ts-check
/* row-marks.ts: Mark Missing, Excuse and Clear on one student's row, and taking the last one back. The Gradebook's menu
   on a student's name uses it (teacher/gradebook-student-menu.ts), and so does the new FullVision's door
   (data-api/rowMarks.ts). What was changed is kept on this device, so Undo Last Marking still knows it after a reload. */
import { assessmentCellValue } from './calc.ts';
import { canFillBlank } from './data-quiz-later.ts';
import { Grader } from './grader.ts';

/** One cell's status before and after. Null is none. */
export interface RowChange {
  aid: string;
  was: string | null;
  now: string | null;
}

export type RowKind = 'blank' | 'missing' | 'excused' | 'late';

const KINDS: Readonly<Record<string, RowKind>> = { NS: 'missing', EXC: 'excused', LATE: 'late' };

/** What a fill or a clear could change in a cell; null for a cell with a grade, a mark or a comment on it.
    A cell is blank when it has no grade, whatever its date (Colin, Nov 25: "blank means no grade"): teachers leave the
    due date at the end of the term, so a rule of "due by today" passed over nearly every cell. A student writing a quiz
    on a later day is not blank either. */
function kindOf(cid: string, sid: string, piece: FvAssessment): RowKind | null {
  const kind = KINDS[getAssignmentStatus(cid, sid, piece.id) || ''];
  if (kind) return kind;
  const isBlank = assessmentCellValue(cid, sid, piece).kind === 'none' && canFillBlank(cid, sid, piece.id, 'NS');
  return isBlank ? 'blank' : null;
}

/** The student's cells on `aids` that hold one of `kinds`, in the class's order. */
export function rowCells(cid: string, sid: string, aids: readonly string[], kinds: readonly RowKind[]): FvAssessment[] {
  return getAssessments(cid).filter((piece: FvAssessment) => {
    const kind = aids.includes(piece.id) ? kindOf(cid, sid, piece) : null;
    return kind !== null && kinds.includes(kind);
  });
}

const keyOf = (cid: string, sid: string) => 'gb_rowStatus_' + cid + '_' + sid;

/** What the last use on this student's row changed, until it is taken back. */
export function rowMarked(cid: string, sid: string): RowChange[] {
  try {
    return (JSON.parse(localStorage.getItem(keyOf(cid, sid)) || 'null') || []) as RowChange[];
  } catch {
    return [];
  }
}

function keepMarked(cid: string, sid: string, changes: RowChange[]) {
  try {
    if (changes.length) localStorage.setItem(keyOf(cid, sid), JSON.stringify(changes));
    else localStorage.removeItem(keyOf(cid, sid));
  } catch {
    // The device is full: the marks are saved, and only the menu's undo after a reload is lost.
  }
}

/** Gives the student's cells on `aids` the status `to`, or none. Answers with what changed. */
export function markRow(cid: string, sid: string, aids: readonly string[], to: 'NS' | 'EXC' | null): RowChange[] {
  const statuses = getAssignmentStatuses(cid);
  const changes = aids
    .map(aid => ({ aid, was: statuses[sid + ':' + aid] || null, now: to }))
    .filter(({ was, now }) => was !== now);
  if (!changes.length) return [];
  changes.forEach(({ aid }) => {
    if (to) statuses[sid + ':' + aid] = to;
    else delete statuses[sid + ':' + aid];
  });
  Grader.markStudentCells(cid, sid, statuses);
  keepMarked(cid, sid, changes);
  return changes;
}

const isHeld = (statuses: Record<string, string>, sid: string, { aid, now }: RowChange) =>
  (statuses[sid + ':' + aid] || null) === now;

/** True while every cell still holds what it was given. */
export function rowStands(cid: string, sid: string, changes: readonly RowChange[]): boolean {
  const statuses = getAssignmentStatuses(cid);
  return changes.every(change => isHeld(statuses, sid, change));
}

/** Puts back what each cell held, where it still holds what it was given. */
export function unmarkRow(cid: string, sid: string, changes: readonly RowChange[]) {
  const statuses = getAssignmentStatuses(cid);
  changes.forEach(change => {
    if (!isHeld(statuses, sid, change)) return;
    if (change.was) statuses[sid + ':' + change.aid] = change.was;
    else delete statuses[sid + ':' + change.aid];
  });
  Grader.undoMarkStudentCells(cid, sid, statuses);
  keepMarked(cid, sid, []);
}
