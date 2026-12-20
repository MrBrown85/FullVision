// Shake to Undo (ios/TeacherApp/Grade): a level, + or −, points or completion mark set on the card, put back with the
// web's own Grader.undo, which restores only the cells that still hold what was set. Ticks, comments and statuses are
// not covered; each has its own Undo where it is set. Steps are of one class; the app clears them when the grader
// closes or the class changes (undoClear), as it clears the iPhone's own undo list.

const MOST = 30;
const done = [];
let kept = false;

/** Runs one change and, when it changed a score and was not refused, keeps the scores from before and after it. */
export function undoable(change) {
  return (cid, ...args) => {
    const was = structuredClone(getScores(cid));
    const answer = change(cid, ...args);
    const now = structuredClone(getScores(cid));
    kept = (answer === undefined || answer === '') && JSON.stringify(was) !== JSON.stringify(now);
    if (kept) {
      if (done.length && done[0].cid !== cid) done.length = 0;
      done.push({ cid, was, now });
      if (done.length > MOST) done.shift();
    }
    return answer;
  };
}

/** Whether the change just made was kept for Undo: the app offers Undo only then. */
export const undoKept = () => kept;

/** Puts back the last change kept on this class; nothing when there is none. */
export function undoMark(cid) {
  const step = done.at(-1);
  if (!step || step.cid !== cid) return '';
  done.pop();
  Grader.undo(step.cid, step.was, step.now);
  return '';
}

export function undoClear() {
  done.length = 0;
  return '';
}
