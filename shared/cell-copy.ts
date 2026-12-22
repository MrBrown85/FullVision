// @ts-check
/* cell-copy.ts — one student's entries on one piece, copied before a score is typed over them, and put back by an undo.
   The new FullVision's door reads it (data-api/typed.ts); the Gradebook page keeps its own (_pushUndo, _restoreUndo). */
import { isScoreEntered } from './constants.ts';
import { isScoreLocked } from './data-scoring.ts';
import { getScores } from './data-shape-upgrades.ts';
import { Grader } from './grader.ts';

/** The entries as they are now, in copies of their own, to hand back to putCellBack. */
export function cellEntries(cid: string, sid: string, aid: string): unknown[] {
  const all = (getScores(cid) as Record<string, FvScoreEntry[]>)[sid] || [];
  return all.filter(entry => entry.assessmentId === aid).map(entry => ({ ...entry }));
}

/** Puts `entries` in place of what the cell holds, and saves it. Missing or Excused work takes no score
 * (isScoreLocked), so an undo puts none back under the status. */
export function putCellBack(cid: string, sid: string, aid: string, entries: readonly unknown[]) {
  const scores = getScores(cid) as Record<string, FvScoreEntry[]>;
  const was = { ...scores };
  const piece = getAssessments(cid).find((a: FvAssessment) => a.id === aid);
  const isShut = isScoreLocked(cid, sid, aid);
  scores[sid] = (scores[sid] || [])
    .filter(entry => entry.assessmentId !== aid)
    .concat((entries as FvScoreEntry[]).filter(entry => !(isShut && isScoreEntered(piece, entry))));
  return Grader.undoCell(cid, sid, aid, was, scores);
}
