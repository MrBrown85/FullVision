// @ts-check
/* cell-copy.ts — one student's score on one piece: copied before it is typed over or cleared, cleared, and put back by an
   undo. The new FullVision's door reads it (data-api/typed.ts); the Gradebook page keeps its own (_pushUndo,
   _restoreUndo, and Clear Score in showScoreContextMenu). */
import { isScoreEntered, scoreTagIds } from './constants.ts';
import { getRubricCheckIds } from './data-rubrics.ts';
import { isScoreLocked } from './data-scoring.ts';
import { getScores } from './data-shape-upgrades.ts';
import { Grader } from './grader.ts';

/** The entries as they are now, in copies of their own, to hand back to putCellBack. The rubric's ticks are
 * getRubricCheckIds. */
export function cellEntries(cid: string, sid: string, aid: string): unknown[] {
  const all = (getScores(cid) as Record<string, FvScoreEntry[]>)[sid] || [];
  return all.filter(entry => entry.assessmentId === aid).map(entry => ({ ...entry }));
}

/** Clears the score and a rubric's ticks, which would go on suggesting a level for work that has none. Comments stay. */
export function clearCell(cid: string, sid: string, aid: string) {
  const piece = getAssessments(cid).find((a: FvAssessment) => a.id === aid);
  if (!piece) return false;
  getRubricCheckIds(cid, sid, aid).forEach((id: string) => Grader.setTick(cid, sid, aid, id, false));
  const scores = getScores(cid) as Record<string, FvScoreEntry[]>;
  const saved = Grader.clearScore(cid, scores, sid, piece, scoreTagIds(piece, cid));
  Grader.clearScoreOnServer(cid, sid, aid);
  return saved;
}

/** Puts `entries` in place of what the cell holds, and `ticks` back on, and saves it. With a `rowId`, only that row's:
 * the other rows stay as they are. Missing or Excused work takes no score (isScoreLocked), so an undo puts none back
 * under the status. */
export function putCellBack(
  cid: string,
  sid: string,
  aid: string,
  rowId: string | null,
  entries: readonly unknown[],
  ticks: readonly string[],
) {
  const scores = getScores(cid) as Record<string, FvScoreEntry[]>;
  const was = { ...scores };
  const piece = getAssessments(cid).find((a: FvAssessment) => a.id === aid);
  const isShut = isScoreLocked(cid, sid, aid);
  const isPutBack = (entry: FvScoreEntry) => entry.assessmentId === aid && (rowId === null || entry.tagId === rowId);
  scores[sid] = (scores[sid] || [])
    .filter(entry => !isPutBack(entry))
    .concat((entries as FvScoreEntry[]).filter(entry => isPutBack(entry) && !(isShut && isScoreEntered(piece, entry))));
  Grader.undoCell(cid, sid, aid, was, scores);
  const on = getRubricCheckIds(cid, sid, aid);
  ticks.filter(id => !on.includes(id)).forEach(id => Grader.setTick(cid, sid, aid, id, true));
}
