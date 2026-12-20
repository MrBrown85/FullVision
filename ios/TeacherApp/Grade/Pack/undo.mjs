// Shake to Undo (ios/TeacherApp/Grade): a level, + or −, points or completion mark set on the card, put back with the
// web's own Grader.undo, which restores only the cells that still hold what was set. Ticks, comments and statuses are
// not covered; each has its own Undo where it is set.

const MOST = 30;
const done = [];

/** Runs one change and, when it was not refused, keeps the class's scores from before and after it for Undo. */
export function undoable(change) {
  return (cid, ...args) => {
    const was = structuredClone(getScores(cid));
    const answer = change(cid, ...args);
    if (answer === undefined || answer === '') {
      done.push({ cid, was, now: structuredClone(getScores(cid)) });
      if (done.length > MOST) done.shift();
    }
    return answer;
  };
}

/** Puts back the last change kept, in whichever class it was made. */
export function undoMark() {
  const step = done.pop();
  if (step) Grader.undo(step.cid, step.was, step.now);
  return '';
}
