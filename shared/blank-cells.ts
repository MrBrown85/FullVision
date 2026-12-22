// @ts-check
/* blank-cells.ts: Mark Blank Cells Missing or Excused, on one piece of work, and taking it back. The Gradebook page
   uses it, for its column menu and for Class Results, and so does the new FullVision's door (data-api/blanks.ts). What was marked is kept on
   this device, so Undo Marking Blank Cells still knows it after a reload. */
import { assessmentCellValue } from './calc.ts';
import { canFillBlank } from './data-quiz-later.ts';
import { Grader } from './grader.ts';

/** A student marked, and the status they were given. */
export interface BlankMark {
  sid: string;
  status: string;
}

const keyOf = (cid: string, aid: string) => 'gb_bulkStatus_' + cid + '_' + aid;

/** Everyone marked on this piece that has not been taken back. */
export function blanksMarked(cid: string, aid: string): BlankMark[] {
  try {
    return (JSON.parse(localStorage.getItem(keyOf(cid, aid)) || 'null') || []) as BlankMark[];
  } catch {
    return [];
  }
}

function keepMarked(cid: string, aid: string, marks: BlankMark[]) {
  try {
    if (marks.length) localStorage.setItem(keyOf(cid, aid), JSON.stringify(marks));
    else localStorage.removeItem(keyOf(cid, aid));
  } catch {
    // The device is full: the marks are saved, and only the menu's undo after a reload is lost.
  }
}

/** Gives `status` to each of `sids` with nothing on the piece: no score, no mark, no status. Answers with who got it. */
export function markBlanks(cid: string, aid: string, sids: string[], status: 'NS' | 'EXC'): BlankMark[] {
  const piece = getAssessments(cid).find((a: FvAssessment) => a.id === aid);
  if (!piece) return [];
  const statuses = getAssignmentStatuses(cid);
  const marks = sids
    .filter(sid => {
      const cell = assessmentCellValue(cid, sid, piece);
      return cell.kind === 'none' && !cell.status && canFillBlank(cid, sid, aid, status);
    })
    .map(sid => ({ sid, status }));
  if (!marks.length) return [];
  marks.forEach(({ sid }) => (statuses[sid + ':' + aid] = status));
  Grader.markBlankCells(cid, aid, statuses);
  keepMarked(cid, aid, blanksMarked(cid, aid).concat(marks));
  return marks;
}

/** True while every one of them still has the status it was given. */
export function blanksStand(cid: string, aid: string, marks: readonly BlankMark[]): boolean {
  const statuses = getAssignmentStatuses(cid);
  return marks.every(({ sid, status }) => statuses[sid + ':' + aid] === status);
}

/** Takes the marks off, where a cell still holds the one it was given. */
export function unmarkBlanks(cid: string, aid: string, marks: readonly BlankMark[]) {
  const statuses = getAssignmentStatuses(cid);
  marks.forEach(({ sid, status }) => {
    if (statuses[sid + ':' + aid] === status) delete statuses[sid + ':' + aid];
  });
  Grader.undoMarkBlankCells(cid, aid, statuses);
  const isGone = (kept: BlankMark) => marks.some(({ sid, status }) => sid === kept.sid && status === kept.status);
  keepMarked(
    cid,
    aid,
    blanksMarked(cid, aid).filter(kept => !isGone(kept)),
  );
}
