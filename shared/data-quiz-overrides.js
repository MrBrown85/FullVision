// @ts-check
/* Quizzes: the teacher's overrides (migration 2026120501; G2 of
   docs/plans/quiz-board-build-plan.md; migrations/local-test/
   quizzes-contract.md, "G1, the overrides").

   On one answer, of any kind and blank or not: review_quiz_answer (Change
   Points, Points for This Answer, Count As Right, Doesn't Count, or Back to
   the Key) and note_quiz_answer (its note, For the Student or Only Me). On one
   question: set_quiz_question_for_everyone (Give Everyone Full Points, Drop
   This Question) and set_quiz_accepted (Count As Right, Stop Counting).

   Signed in, each changes the copy this page holds (shared/data-quizzes.js,
   shared/data-quiz-tries.js) and goes through the outbox with an idempotency
   key made here. In Demo Mode each changes the device's store
   (gb-quizzes-<cid>, gb-quiz-keys-<cid>, gb-quiz-tries-<cid>) and refuses
   what the server refuses. Nothing here works out a grade or writes a
   score: calc.js reads what these keep, and only Confirm writes a score. */

/* The reasons review_quiz_answer takes. */
import { QUIZ_SHORT_MAX } from './data-quiz-kinds.js';
import { _quizGradeWrite } from './data-quiz-copy.js';
import { quizAnswerText } from './quiz-try-rules.js';
import { quizBlanksForm } from './quiz-blanks.js';
import { quizMatchForm } from './quiz-match.js';
import { quizNumberRead } from './quiz-number.js';
import { quizOrderForm } from './quiz-order.js';

export const QUIZ_REVIEW_REASONS = ['changed', 'answer', 'right', 'out'];
export const QUIZ_NOTE_MAX = 1000;
export const QUIZ_ACCEPTED_MAX = 50;

/** @param {string} message */
export const _qoRefused = message => Promise.resolve({ ok: false, error: { code: '22023', message: message } });

/* One try's review of one question, changed as the server changes its quiz_review row: a row left with neither a
   reason nor a note goes. Reviews stay in question id order, as list_quiz_tries sends them. */
/** @param {any} attempt @param {string} questionId @param {(row: any) => void} change */
export function _qoReview(attempt, questionId, change) {
  const list = Array.isArray(attempt.reviews) ? attempt.reviews : (attempt.reviews = []);
  const at = list.findIndex((/** @type {any} */ v) => v.question_id === questionId);
  const row =
    at >= 0
      ? list[at]
      : { question_id: questionId, reason: null, points: null, note: null, note_only_me: false, updated_at: null };
  change(row);
  row.updated_at = new Date().toISOString();
  if (at >= 0) list.splice(at, 1);
  if (row.reason || row.note) list.push(row);
  list.sort((/** @type {any} */ a, /** @type {any} */ b) => (a.question_id < b.question_id ? -1 : 1));
}

/* A review written: in Demo Mode to the store (refused for an unknown try or question, or one not sent); signed in
   to the held copy, then the server. */
/** @param {string} cid @param {string} aid @param {string} attemptId @param {string} questionId
    @param {(row: any) => void} change @param {string} name @param {Record<string, any>} params */
export function _qoWriteReview(cid, aid, attemptId, questionId, change, name, params) {
  /** @param {any} reply */
  const apply = reply => {
    const hit = _qtFindTry(reply, attemptId);
    if (!hit || !hit.attempt.sent_at) return false;
    _qoReview(hit.attempt, questionId, change);
    return true;
  };
  if (!_qtOnDevice(cid)) {
    if (_qtHeld[aid]) apply(_qtHeld[aid]);
    return _qtWrite(name, Object.assign({ p_attempt_id: attemptId, p_question_id: questionId }, params), aid);
  }
  const quiz = getQuiz(cid, aid);
  const known = ((quiz && quiz.questions) || []).some((/** @type {any} */ q) => q.id === questionId);
  const ok =
    known &&
    _qtDemoChange(cid, aid, one =>
      apply({ students: Object.keys(one).map(sid => Object.assign({ enrollment_id: sid }, one[sid])) }),
    );
  return Promise.resolve({ ok: !!ok });
}

/**
 * The teacher's override on one answer (review_quiz_answer): reason changed (Change Points) or answer (Points for
 * This Answer), each with points; right (Count As Right) or out (Doesn't Count); null for Back to the Key. A
 * Promise of { ok }.
 * @param {string} cid @param {string} aid @param {string} attemptId @param {string} questionId
 * @param {string | null} reason @param {number | null} [points]
 */
export function reviewQuizAnswer(cid, aid, attemptId, questionId, reason, points) {
  const why = reason || null;
  const pts = why === 'changed' || why === 'answer' ? Number(points) : null;
  if (why && QUIZ_REVIEW_REASONS.indexOf(why) < 0) return _qoRefused('bad_reason');
  if (pts !== null && !(pts >= 0 && pts <= QUIZ_POINTS_MAX)) return _qoRefused('bad_points');
  /** @param {any} row */
  const change = row => {
    row.reason = why;
    row.points = pts;
  };
  return _qoWriteReview(cid, aid, attemptId, questionId, change, 'review_quiz_answer', {
    p_reason: why,
    p_points: pts,
  });
}

/**
 * The teacher's note on one answer and its switch (note_quiz_answer): For the Student (onlyMe false, the
 * default) shows under the answer once the quiz is returned; Only Me never reaches the student. An empty note
 * takes it away. Where grades wait for Return, each change waits for the next Return, as a score does. One note
 * for everyone with an answer is one call per student. A Promise of { ok }.
 * @param {string} cid @param {string} aid @param {string} attemptId @param {string} questionId
 * @param {string | null} note @param {boolean} [onlyMe]
 */
export function noteQuizAnswer(cid, aid, attemptId, questionId, note, onlyMe) {
  const text = quizTrim(note || '');
  if ([...text].length > QUIZ_NOTE_MAX) return _qoRefused('bad_note');
  const mine = onlyMe === true;
  /** @param {any} row */
  const change = row => {
    row.note = text || null;
    row.note_only_me = text ? mine : false;
  };
  // A For the Student note is in the grade's copy (data-quiz-copy.js): the Draft and Returned rule runs on it.
  return _quizGradeWrite(cid, aid, () =>
    _qoWriteReview(cid, aid, attemptId, questionId, change, 'note_quiz_answer', {
      p_note: text || null,
      p_only_me: mine,
    }),
  );
}

/* One accepted answer as set_quiz_accepted stores it: a choice question's ids sorted (one on a single-answer
   question), true or false, a number (or one typed as text), or a short, blanks, matching or ordering answer as the
   student gave it, kept as the server keeps it (fv_private.quiz_answer_of; shared/quiz-try-rules.js,
   shared/quiz-blanks.js, shared/quiz-match.js, shared/quiz-order.js, shared/quiz-number.js); null when it is not one
   for this question (a Text question has none). */
/** @param {any} q @param {any} answer */
export function _qoAcceptedForm(q, answer) {
  if (q.kind === 'true_false') return answer === true || answer === false ? answer : null;
  if (q.kind === 'blanks') return quizBlanksForm(q.body, answer);
  if (q.kind === 'match') return quizMatchForm(q, answer);
  if (q.kind === 'order') return quizOrderForm(q, answer);
  if (q.kind === 'short') {
    const said = quizAnswerText(answer);
    return said && [...said].length <= QUIZ_SHORT_MAX ? said : null;
  }
  // A number typed as text, on a question with a unit or Fractions (shared/quiz-number.js), is kept as typed.
  if (q.kind === 'number' && typeof answer === 'string')
    return q.body && quizNumberRead(answer, q.body) ? quizAnswerText(answer) : null;
  if (q.kind === 'number')
    return typeof answer === 'number' && isFinite(answer) && Math.abs(answer) <= QUIZ_NUMBER_MAX ? answer : null;
  if (q.kind !== 'choice' || !Array.isArray(answer) || !answer.length) return null;
  const ids = (q.choices || []).map((/** @type {any} */ c) => c.id);
  const sorted = _quizSorted(answer);
  const one = sorted.filter((/** @type {string} */ id, /** @type {number} */ i) => sorted.indexOf(id) === i);
  const fits = one.length === answer.length && one.every((/** @type {string} */ id) => ids.indexOf(id) >= 0);
  return fits && (q.multiple === true || one.length === 1) ? one : null;
}

/* A question changed: signed in, the held copy (the server decides when there is none); in Demo Mode the device's
   gb-quiz-extras-<cid> ({ question id: { for_everyone, accepted } }, read by shared/data-quizzes.js's Demo reply;
   kept apart from the questions so a save of the quiz keeps them, as save_quiz does). change gets the question and
   its key and returns false to refuse. */
/** @param {string} cid @param {string} aid @param {string} questionId @param {(q: any, key: any) => boolean} change */
export function _qoChangeQuestion(cid, aid, questionId, change) {
  const find = (/** @type {any} */ quiz) =>
    ((quiz && quiz.questions) || []).find((/** @type {any} */ x) => x.id === questionId) || null;
  if (!_quizOnDevice(cid)) {
    const q = find(_quizHeld[aid]);
    return q ? change(q, q.key || (q.key = {})) : true;
  }
  const q = find(getQuiz(cid, aid));
  if (!q || !change(q, q.key)) return false;
  const name = 'gb-quiz-extras-' + cid;
  const kept = _safeParseLS(name, null);
  const all = _plainObject(kept) ? kept : {};
  all[questionId] = { for_everyone: q.for_everyone || null, accepted: q.key.accepted || null };
  _safeLSSet(name, JSON.stringify(all));
  return true;
}

/* Demo Mode's questions as list_quiz sends them since 2026120501: each with its for_everyone, and its key's accepted
   answers when it has any, from gb-quiz-extras-<cid>. Called by shared/data-quizzes.js's Demo reply. */
/** @param {string} cid @param {any[]} questions */
export function _qoExtras(cid, questions) {
  const kept = _safeParseLS('gb-quiz-extras-' + cid, null);
  questions.forEach(q => {
    const x = (_plainObject(kept) && kept[q.id]) || {};
    q.for_everyone = x.for_everyone || null;
    if (Array.isArray(x.accepted) && x.accepted.length) q.key.accepted = x.accepted;
  });
  return questions;
}

/**
 * Give Everyone Full Points ('full_points'), Drop This Question ('dropped': out of everyone's total, not archived)
 * or null for Back to the Key (set_quiz_question_for_everyone). A Promise of { ok }.
 * @param {string} cid @param {string} aid @param {string} questionId @param {string | null} value
 */
export function setQuizForEveryone(cid, aid, questionId, value) {
  const v = value || null;
  if (v !== null && v !== 'full_points' && v !== 'dropped') return _qoRefused('bad_value');
  const ok = _qoChangeQuestion(cid, aid, questionId, q => {
    q.for_everyone = v;
    return true;
  });
  if (_quizOnDevice(cid)) return Promise.resolve({ ok: ok });
  return _qtWrite('set_quiz_question_for_everyone', { p_question_id: questionId, p_for_everyone: v }, aid);
}

/**
 * Count As Right (accept true) or Stop Counting (false) for one answer to a Choice, True or False, Number, Short
 * Answer, Fill in the Blanks, Matching or Ordering question (set_quiz_accepted): kept with the answer key, never sent to a
 * student before the return; at most 50 a question. A Promise of { ok }.
 * @param {string} cid @param {string} aid @param {string} questionId @param {any} answer @param {boolean} accept
 */
export function setQuizAccepted(cid, aid, questionId, answer, accept) {
  const ok = _qoChangeQuestion(cid, aid, questionId, (q, key) => {
    const form = _qoAcceptedForm(q, answer);
    if (form === null) return false;
    const same = (/** @type {any} */ x) => JSON.stringify(x) === JSON.stringify(form);
    const list = (Array.isArray(key.accepted) ? key.accepted : []).filter((/** @type {any} */ x) => !same(x));
    if (accept === true) list.push(form);
    if (list.length > QUIZ_ACCEPTED_MAX) return false;
    if (list.length) key.accepted = list;
    else delete key.accepted;
    return true;
  });
  if (_quizOnDevice(cid) || !ok) return Promise.resolve({ ok: ok });
  return _qtWrite('set_quiz_accepted', { p_question_id: questionId, p_answer: answer, p_accept: accept === true }, aid);
}

export const QuizOverrides = {
  review: reviewQuizAnswer,
  note: noteQuizAnswer,
  forEveryone: setQuizForEveryone,
  accept: setQuizAccepted,
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  QUIZ_REVIEW_REASONS,
  QUIZ_NOTE_MAX,
  QUIZ_ACCEPTED_MAX,
  _qoRefused,
  _qoReview,
  _qoWriteReview,
  reviewQuizAnswer,
  noteQuizAnswer,
  _qoAcceptedForm,
  _qoChangeQuestion,
  _qoExtras,
  setQuizForEveryone,
  setQuizAccepted,
  QuizOverrides,
});
