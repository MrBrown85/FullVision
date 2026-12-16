// @ts-check
/* Writes Later (Quiz Answers Board, slice H2; migrations/2026120801_quiz_writes_later.sql;
   docs/decisions/2026-12-08-quiz-writes-later.md). A teacher gives one student a later day to write a quiz.

   The day is kept on the piece as quizLater, { student id: 'YYYY-MM-DD' }: the class bundle's quiz_later
   (QuizPiece.fromBundle) signed in, the class's pieces on this device in Demo Mode. A day set or taken off here
   shows at once; signed in it goes through the outbox as set_quiz_write_later, idempotent, and until the server has
   answered it wins over a bundle read in between.

   The rules are the server's, read here so the card, the Gradebook and Demo Mode agree with what the student gets:
   - The quiz is closed to that student before the day, and from it reads the quiz's own After Due Date with the day
     as the due date (lateWorkWindow, shared/data-work-until.js); an Until day before it reads as Keep Accepting.
   - Missing or Excused on the piece wins over a day: a student so marked has none (quizLaterDays), as the server's
     window reads it. A day is today or later when it is set.
   - Until the day has passed the student is not Missing: Mark Missing on blank cells passes them by (canFillBlank).
   - While one with a day is still writing it (no confirmed try; a reopened try not sent, or their window open or to
     come with a try to use), the answers wait: students given the quiz back see the grade and their own answers, not
     which were right (quizLaterWaiting names who they wait for).
   Nothing here works out a grade. Dark until the quizCard and quizBlocks build switches are on. */

import { BuildFlags } from './build-flags.js';

/** @type {Record<string, string | null>} */
export const _qlPending = {}; // 'aid|sid' → the day sent and not yet answered (null: taken off)

/** Whether Writes Later shows on this device for a class: both build switches, and Demo Mode, or a signed-in class
 * whose server sends the days (the bundle carries quiz_later once 2026120801 is applied). @param {string} cid */
export function quizLaterOn(cid) {
  if (!BuildFlags.on('quizCard') || !BuildFlags.on('quizBlocks')) return false;
  if (_quizOnDevice(cid)) return true;
  return (getAssessments(cid) || []).some((/** @type {any} */ a) => a && a.quizLater !== undefined);
}

/** @param {string} cid @param {string} aid */
export function _qlPiece(cid, aid) {
  return (getAssessments(cid) || []).find((/** @type {any} */ a) => a && a.id === aid) || null;
}

/** Every student's day on a piece, { sid: 'YYYY-MM-DD' }, with what this page has sent and not yet heard back. A
 * student marked Missing or Excused on the piece has none: the status wins, as on the server.
 * @param {string} cid @param {string} aid @returns {Record<string, string>} */
export function quizLaterDays(cid, aid) {
  const a = _qlPiece(cid, aid);
  /** @type {Record<string, string>} */
  const out = Object.assign({}, (a && a.quizLater) || {});
  Object.keys(_qlPending).forEach(k => {
    const at = k.indexOf('|');
    if (k.slice(0, at) !== aid) return;
    const day = _qlPending[k];
    if (day) out[k.slice(at + 1)] = day;
    else delete out[k.slice(at + 1)];
  });
  Object.keys(out).forEach(sid => {
    const status = getAssignmentStatus(cid, sid, aid);
    if (status === 'NS' || status === 'EXC') delete out[sid];
  });
  return out;
}

/** One student's day, or ''. @param {string} cid @param {string} aid @param {string} sid */
export function quizLaterDay(cid, aid, sid) {
  return quizLaterDays(cid, aid)[sid] || '';
}

/** @type {Record<string, { cid: string, aid: string, sid: string, day: string | null, was: string | null }>} */
export const _qlUndo = {}; // a write's key → what it set and the day it replaced, until the server has taken it
export let _qlWatching = false;

/** The day on the piece as this device keeps it. @param {string} cid @param {string} aid @param {string} sid @param {string | null} day */
export function _qlPut(cid, aid, sid, day) {
  const list = getAssessments(cid) || [];
  const a = list.find((/** @type {any} */ x) => x && x.id === aid);
  if (!a) return;
  /** @type {Record<string, string>} */
  const days = Object.assign({}, a.quizLater || {});
  if (day) days[sid] = day;
  else delete days[sid];
  a.quizLater = days;
  _persistLoadedField(cid, 'assessments', list);
}

/** A refused write: its day comes off and the one it replaced goes back, unless a later write has changed it since; the
 * card draws it again where it is open. @param {string} key */
export function _qlPutBack(key) {
  const u = _qlUndo[key];
  delete _qlUndo[key];
  if (!u) return;
  const a = _qlPiece(u.cid, u.aid);
  if (!a || ((a.quizLater || {})[u.sid] || null) !== u.day) return;
  delete _qlPending[u.aid + '|' + u.sid];
  _qlPut(u.cid, u.aid, u.sid, u.was);
  const card = /** @type {any} */ (window).QuizCardGrade;
  if (card && card.redraw) card.redraw(u.aid);
}

/** The outbox's word on each write: one the server took is forgotten, one it refused is put back. */
export function _qlWatch() {
  const q = /** @type {any} */ (window).v2Queue;
  if (_qlWatching || !q || !q.subscribe) return;
  _qlWatching = true;
  q.subscribe((/** @type {any} */ evt) => {
    const id = evt && evt.meta && evt.meta.id;
    if (!id || !_qlUndo[id]) return;
    if (evt.kind === 'flush:dead-letter') _qlPutBack(id);
    else if (evt.kind === 'flush:success' || evt.kind === 'remove') delete _qlUndo[id];
  });
}

/**
 * Set a student's day, or take it off (day null). Shown at once; signed in, sent through the outbox. A Promise of
 * { ok }.
 * @param {string} cid @param {string} aid @param {string} sid @param {string | null} day 'YYYY-MM-DD'
 */
export function setQuizWriteLater(cid, aid, sid, day) {
  const list = getAssessments(cid) || [];
  const a = list.find((/** @type {any} */ x) => x && x.id === aid);
  // A day is a date, today or later in the class's time zone; null takes it off.
  if (!a || (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < courseToday(cid))))
    return Promise.resolve({ ok: false });
  const was = (a.quizLater || {})[sid] || null;
  _qlPut(cid, aid, sid, day || null);
  if (_quizOnDevice(cid)) return Promise.resolve({ ok: true });
  const k = aid + '|' + sid;
  _qlPending[k] = day || null;
  const key = _newEntryId();
  // Refused by the server (a day passed meanwhile, the student withdrawn): the day as it was comes back, and the sync
  // dot alone says a write failed (CLAUDE.md rule 5).
  _qlUndo[key] = { cid: cid, aid: aid, sid: sid, day: day || null, was: was };
  _qlWatch();
  const params = {
    p_assessment_id: _resolveKnownId('assessment', aid),
    p_enrollment_id: _resolveKnownId('student', sid),
    p_write_on: day || null,
    p_idempotency_key: key,
  };
  const done = Promise.resolve()
    .then(() => _writeRpc('set_quiz_write_later', params, { entryId: key, key: 'id:' + aid }))
    .then((/** @type {any} */ res) => ({ ok: !(res && res.error) }))
    .then(null, () => ({ ok: false }))
    .then((/** @type {{ ok: boolean }} */ r) => {
      if (_qlPending[k] === (day || null)) delete _qlPending[k];
      if (!r.ok) _qlPutBack(key);
      return r;
    });
  _trackPendingSync(done);
  return done;
}

/**
 * When a student with a day may write the quiz, as the server's window reads it for them: closed before the day
 * (opensOn), then the quiz's After Due Date with the day as the due date. null with no day or no quiz read.
 * @param {string} cid @param {string} aid @param {string} sid @param {string} [today] the class's day
 * @returns {{ open: boolean, opensOn: string, closesOn: string | null, day: string } | null}
 */
export function quizLaterWindow(cid, aid, sid, today) {
  const day = quizLaterDay(cid, aid, sid);
  const held = getQuiz(cid, aid);
  if (!day || !held || !held.quiz) return null;
  const now = today || courseToday(cid);
  const q = held.quiz;
  // An Until day before the student's day reads as Keep Accepting, as 2026120201 holds every due date.
  const s =
    q.after_due === 'until' && q.accept_until && String(q.accept_until).slice(0, 10) < day ? { after_due: 'keep' } : q;
  const w = lateWorkWindow(cid, day, s, now);
  return { open: now >= day && w.open, opensOn: now < day ? day : '', closesOn: w.closes_on, day: day };
}

/**
 * Who the answers wait for: students with a day (not Missing or Excused) still writing it, as quiz_result reads it: no
 * confirmed try, and a reopened try not sent, or their window open or still to come with a try to use (one open and
 * not sent, tries left, or unlimited tries). Sending a first try with one left is not done writing. [] on a quiz that
 * shows the grade only, or before its tries are read.
 * @param {string} cid @param {string} aid @returns {string[]} student ids, in class-list order
 */
export function quizLaterWaiting(cid, aid) {
  const held = getQuiz(cid, aid);
  const tries = getQuizTries(cid, aid);
  if (!held || !held.quiz || held.quiz.shows === 'grade' || !tries) return [];
  const allowed = held.quiz.tries;
  const days = quizLaterDays(cid, aid);
  /** @type {Record<string, any>} */
  const rows = {};
  (tries.students || []).forEach((/** @type {any} */ s) => (rows[s.enrollment_id] = s));
  return (getStudents(cid) || [])
    .map((/** @type {any} */ st) => st.id)
    .filter((/** @type {string} */ sid) => days[sid] && _qlStillWriting(cid, aid, sid, rows[sid], allowed));
}

/** A student with a day still writing it (quizLaterWaiting). @param {string} cid @param {string} aid @param {string} sid
 * @param {any} row their list_quiz_tries row @param {number} allowed the quiz's tries (0: unlimited) */
export function _qlStillWriting(cid, aid, sid, row, allowed) {
  const r = row || { tries: [] };
  // A reopened try not sent: they can still answer, confirmed before or not.
  if (r.reopened) return true;
  if ((r.tries || []).some((/** @type {any} */ t) => !!t.marked)) return false;
  const w = quizLaterWindow(cid, aid, sid);
  if (!w || (!w.open && !w.opensOn)) return false;
  // Tries used, as quiz counts them: every try not reopened, the one open and not sent among them.
  const used = (r.tries || []).filter((/** @type {any} */ t) => !t.reopened_at).length + (r.in_progress ? 1 : 0);
  return !allowed || !!r.in_progress || used < allowed;
}

/** Whether a student's day keeps them from being Missing: they have one and it has not passed. Never with the switches off.
 * @param {string} cid @param {string} aid @param {string} sid */
export function quizLaterHolds(cid, aid, sid) {
  if (!quizLaterOn(cid)) return false;
  const day = quizLaterDay(cid, aid, sid);
  return !!day && day >= courseToday(cid);
}

/* Whether a cell is blank for a fill (Mark Blank Cells, Set Unmarked To, a
   student's Mark Missing): no score and no feedback. A fill passes by a cell
   with either, so one click never marks scored or commented work; a single
   cell's buttons can (canSetAssignmentStatus). A linked group member holding
   only the group's copy counts as blank: Missing or Excused sets that copy
   aside (Group grading). */
/**
 * @param {string} cid
 * @param {string} sid
 * @param {string} aid
 */
function isBlankForStatus(cid, sid, aid) {
  if (isLinkedGroupMember(cid, aid, sid) && _holdsGroupCopy(cid, aid, sid) && !_ownGroupRowsHeld(cid, aid, sid))
    return true;
  return !hasScoreOrFeedback(cid, sid, aid);
}
/** Whether a blank cell may take a status in a fill (Mark Blank Cells, Set Unmarked to, a student's Mark Missing):
 * only a cell with no score or feedback (isBlankForStatus), and never Missing for a student who writes it later.
 * @param {string} cid @param {string} sid @param {string} aid @param {string} status */
export function canFillBlank(cid, sid, aid, status) {
  return (
    canSetAssignmentStatus(cid, sid, aid, status) &&
    isBlankForStatus(cid, sid, aid) &&
    !(status === 'NS' && quizLaterHolds(cid, aid, sid))
  );
}

/**
 * What quiz-list says of a student's day, for Preview as Student: { writes_on, opens_on }, as the server's window.
 * @param {string} cid @param {string} aid @param {string} sid
 */
export function quizLaterItem(cid, aid, sid) {
  const w = quizLaterOn(cid) ? quizLaterWindow(cid, aid, sid) : null;
  return { writes_on: w ? w.day : null, opens_on: w && w.opensOn ? w.opensOn : null };
}

/**
 * A returned view as quiz_result gives it while the answers wait for a classmate (Preview as Student): wait, and each
 * question with the student's own answer alone. The view as it was otherwise.
 * @param {string} cid @param {string} aid @param {string} sid @param {any} out
 */
export function quizLaterHold(cid, aid, sid, out) {
  if (!out || !out.questions || !quizLaterOn(cid) || !quizLaterWaiting(cid, aid).some(x => x !== sid)) return out;
  const keep = ['id', 'number', 'kind', 'prompt', 'points', 'multiple', 'choices', 'your_answer'];
  const questions = out.questions.map((/** @type {any} */ q) => {
    /** @type {Record<string, any>} */
    const one = {};
    keep.forEach(k => (one[k] = q[k]));
    return one;
  });
  return Object.assign({}, out, { wait: true, questions: questions });
}

/** "Writes Dec 9". @param {string} cid @param {string} day */
export function quizLaterWord(cid, day) {
  return 'Writes ' + formatShortDate(day, courseToday(cid));
}

export const QuizLater = {
  on: quizLaterOn,
  days: quizLaterDays,
  day: quizLaterDay,
  set: setQuizWriteLater,
  window: quizLaterWindow,
  waiting: quizLaterWaiting,
  holds: quizLaterHolds,
  word: quizLaterWord,
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _qlPending,
  quizLaterOn,
  _qlPiece,
  quizLaterDays,
  quizLaterDay,
  _qlUndo,
  _qlPut,
  _qlPutBack,
  _qlWatch,
  setQuizWriteLater,
  quizLaterWindow,
  quizLaterWaiting,
  _qlStillWriting,
  quizLaterHolds,
  canFillBlank,
  quizLaterItem,
  quizLaterHold,
  quizLaterWord,
  QuizLater,
});
