import { lateWorkWindow } from '../shared/data-work-until.ts';

/* Whether the student may still answer a quiz they have sent a try of: rule 2 of quiz_result
   (migrations/2026112407_quiz_returned.sql), one for one. Null until its tries are here. */
export function quizTurn(cid: string, sid: string, aid: string, view: SvView) {
  if (typeof getQuiz !== 'function' || typeof getQuizTries !== 'function') return null;
  var q = getQuiz(cid, aid)?.quiz;
  var mine = (getQuizTries(cid, aid)?.students || []).filter(function (s: { enrollment_id: string }) {
    return s.enrollment_id === sid;
  })[0];
  if (!q || !mine) return null;
  var piece = ((view && view.work) || []).filter(function (p) {
    return p.id === aid;
  })[0];
  var today = (view && view.today) || '';
  var closes = lateWorkWindow(cid, piece ? piece.dueDate : null, q, today).closes_on; // keep, until, stop, term
  var closed = !!closes && !!today && String(closes) < today;
  // A reopened try, or an ordinary one while the quiz is open. Tries are counted as quiz counts them: reopened_at null only.
  var unsentOpen = mine.reopened === true || (mine.in_progress === true && !closed);
  var ordinary = (mine.tries || []).filter(function (t: { reopened_at?: string | null }) {
    return !t.reopened_at;
  }).length;
  // An unsent ordinary try (started, not reopened) is a try used.
  if (mine.in_progress === true && mine.reopened !== true) ordinary += 1;
  var left = q.tries === 0 ? null : Math.max((q.tries === 2 ? 2 : 1) - ordinary, 0);
  return { hasOpenTry: unsentOpen, mayAnswer: unsentOpen || !(closed || left === 0) };
}
