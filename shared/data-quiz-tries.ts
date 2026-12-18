// @ts-check
/* Quizzes: the students' sent tries, as the teacher reads and assesses them
   (docs/plans/quizzes-plan.md, slice Q4; migrations/local-test/
   quizzes-contract.md, "Teacher functions").

   Server: list_quiz_tries (sent tries only, every active student, each try
   with the teacher's reviews, shared/data-quiz-overrides.js),
   mark_quiz_answer (a Text answer's points and note), reopen_quiz (one more
   try for one student) and confirm_quiz (what the teacher confirmed for each
   try; it writes no score). In Demo Mode the tries are kept on this device in
   gb-quiz-tries-<cid>, in the shape list_quiz_tries answers, and the three
   writes change that copy as the server would.

   Nothing here works out a grade or writes a score: a try's marking is
   calc.js's, and scores are written by Grader.confirmQuiz
   only. Every write carries an idempotency key made on this device and goes
   through the outbox. */

import { _quizGradeWrite } from './data-quiz-copy.ts';
import { _quizOnDevice, quizTrim } from './data-quizzes.ts';
import { _quizStoreRead } from './data-quiz-read.ts';
import { QuizWritten } from './data-quiz-written.ts';

/** A student's kept tries in Demo Mode's store: their sent tries and the one open try. */
export interface QtKeptStudent {
  tries?: FvQuizTriesTry[];
  open?: { try: number; started?: boolean; reopened?: boolean; answers?: CalcQuizAnswer[] } | null;
}
/** Demo Mode's store of one quiz: student id → what they kept. */
export type QtKeptQuiz = Record<string, QtKeptStudent>;

export var _QT_QUIET = { suppressSessionExpiredModal: true };
export var _qtHeld: Record<string, QuizTriesReply> = {}; // aid → list_quiz_tries' answer as last read (signed in)

export function _qtOnDevice(cid: string) {
  return typeof _quizOnDevice === 'function' && _quizOnDevice(cid);
}
export function _qtKey(cid: string) {
  return 'gb-quiz-tries-' + cid;
}
export function _qtLoad(cid: string): Record<string, QtKeptQuiz> {
  var kept = _safeParseLS(_qtKey(cid), null);
  return _plainObject(kept) ? kept : {};
}
export function _qtSave(cid: string, all: Record<string, QtKeptQuiz>) {
  _safeLSSet(_qtKey(cid), JSON.stringify(all));
}

/* Demo Mode's answer, as list_quiz_tries gives it: every active student in
   class-list order with their sent tries; an unsent try is only its two
   flags. */
export function _qtDemoReply(cid: string, aid: string): QuizTriesReply {
  var one: QtKeptQuiz = _quizStoreRead(_qtKey(cid), () => _qtLoad(cid))[aid] || {}; // read, never changed
  return {
    students: (getStudents(cid) || []).map(function (st: FvStudent) {
      var mine = one[st.id] || { tries: [] };
      var sent = (mine.tries || []).filter(function (t: FvQuizTriesTry) {
        return !!t.sent_at;
      });
      var open = mine.open || null;
      return {
        enrollment_id: st.id,
        sent: sent.length,
        in_progress: !!open && open.started === true,
        reopened: !!open && open.reopened === true,
        tries: JSON.parse(JSON.stringify(sent)).map((t: FvQuizTriesTry) => Object.assign({ reviews: [] }, t)),
      };
    }),
  };
}

/* Demo Mode: whether a student's try (sent or not) holds an answer to a
   question, as list_quiz's answered says on the server. */
export function quizDemoAnswered(cid: string, aid: string, qid: string) {
  const one: QtKeptQuiz = _quizStoreRead(_qtKey(cid), () => _qtLoad(cid))[aid] || {}; // read, never changed
  return Object.keys(one).some(function (sid) {
    const mine = one[sid] || {};
    return (mine.tries || []).concat(mine.open ? [mine.open as FvQuizTriesTry] : []).some(function (t: FvQuizTriesTry) {
      return (t.answers || []).some((a: CalcQuizAnswer) => a && a.question_id === qid);
    });
  });
}

/**
 * The sent tries of one quiz as last read: { students: [...] }, or null when
 * not read on this page. Demo Mode answers from its store at once.
 **/
export function getQuizTries(cid: string, aid: string) {
  if (!cid || !aid) return null;
  if (_qtOnDevice(cid)) return _qtDemoReply(cid, aid);
  var held = _qtHeld[aid];
  return held ? JSON.parse(JSON.stringify(held)) : null;
}

/**
 * Read one quiz's sent tries (list_quiz_tries). A Promise of the answer, or
 * null when it could not be read.
 **/
export function loadQuizTries(cid: string, aid: string): Promise<QuizTriesReply | null> {
  if (!cid || !aid) return Promise.resolve(null);
  if (_qtOnDevice(cid)) return Promise.resolve(_qtDemoReply(cid, aid));
  if (typeof quizzesOffered !== 'function' || !quizzesOffered(cid)) return Promise.resolve(null);
  var id = _resolveKnownId('assessment', aid);
  if (!_isUuid(id)) return Promise.resolve({ students: [] });
  return Promise.resolve()
    .then(function () {
      return _callRpcWithAuthGuard('list_quiz_tries', { p_assessment_id: id }, _QT_QUIET);
    })
    .then(function (res: RpcResult<'list_quiz_tries'>) {
      if (res && res.error) {
        if (!res.error.handledSessionExpired) console.warn('list_quiz_tries failed:', res.error);
        return null;
      }
      var data = _rpcObject(res && res.data);
      if (!data || !Array.isArray(data.students)) return null;
      _qtHeld[aid] = { students: data.students };
      // What Confirm wrote comes with the tries, so a plan is made from the freshest record this device can get.
      return QuizWritten.readRecord(cid, aid, id).then(function () {
        return JSON.parse(JSON.stringify(_qtHeld[aid]));
      });
    })
    .then(null, function (e: unknown) {
      console.warn('list_quiz_tries failed:', e);
      return null;
    });
}

/* A signed-in write through the outbox, keyed to the piece so it goes after
   the piece's own saves. A Promise of { ok, data, error }. */
export function _qtWrite(name: string, params: Record<string, unknown>, aid: string) {
  var key = _newEntryId();
  var done = Promise.resolve()
    .then(function () {
      return _writeRpc(name, Object.assign({}, params, { p_idempotency_key: key }), { entryId: key, key: 'id:' + aid });
    })
    .then(function (res: RpcResult<RpcName>) {
      if (res && res.error) {
        if (!res.error.handledSessionExpired) console.warn(name + ' failed:', res.error);
        return { ok: false, error: res.error };
      }
      return { ok: true, data: _rpcObject(res && res.data) };
    })
    .then(null, function (e: unknown) {
      console.warn(name + ' failed:', e);
      return { ok: false, error: e };
    });
  _trackPendingSync(done);
  return done;
}

/* The held copy's try, for a change made here before the server answers. */
export function _qtFindTry(reply: { students?: FvQuizTriesStudent[] } | null, attemptId: string) {
  var hit: { student: FvQuizTriesStudent; attempt: FvQuizTriesTry } | null = null;
  ((reply && reply.students) || []).forEach(function (s: FvQuizTriesStudent) {
    (s.tries || []).forEach(function (t: FvQuizTriesTry) {
      if (t.attempt_id === attemptId) hit = { student: s, attempt: t };
    });
  });
  return hit as { student: FvQuizTriesStudent; attempt: FvQuizTriesTry } | null;
}

/* Demo Mode's store, changed as the server changes its rows. */
export function _qtDemoChange(cid: string, aid: string, change: (one: QtKeptQuiz) => unknown) {
  var all = _qtLoad(cid);
  var one = all[aid] || (all[aid] = {});
  var out = change(one);
  _qtSave(cid, all);
  return out;
}

/* One answer of a sent try changed by the teacher: in Demo Mode's store, or in the held copy at once and on the
   server through the outbox (rpc with params). A Promise of { ok }. */
export function _qtAnswerWrite(
  cid: string,
  aid: string,
  attemptId: string,
  questionId: string,
  change: (ans: CalcQuizAnswer) => void,
  rpc: string,
  params: Record<string, unknown>,
) {
  const apply = (reply: { students?: FvQuizTriesStudent[] }) => {
    const hit = _qtFindTry(reply, attemptId);
    const ans = hit ? (hit.attempt.answers || []).find((a: CalcQuizAnswer) => a.question_id === questionId) : null;
    if (ans) change(ans);
    return !!ans;
  };
  if (_qtOnDevice(cid)) {
    const ok = _qtDemoChange(cid, aid, one =>
      apply({ students: Object.keys(one).map(sid => Object.assign({ enrollment_id: sid }, one[sid])) }),
    );
    return Promise.resolve({ ok: ok });
  }
  if (_qtHeld[aid]) apply(_qtHeld[aid]);
  return _qtWrite(rpc, params, aid);
}

/**
 * The teacher's points for one Text answer, and a note (mark_quiz_answer).
 * points null takes them away (the answer waits again). Changes no score.
 * A Promise of { ok }.
 **/
export function markQuizAnswer(
  cid: string,
  aid: string,
  attemptId: string,
  questionId: string,
  points: number | null,
  note: string | null,
) {
  const text = typeof quizTrim === 'function' ? quizTrim(note || '') : String(note || '').trim();
  const given = points == null ? null : Number(points);
  const change = (ans: CalcQuizAnswer) => Object.assign(ans, { given_points: given, note: text || null });
  const params = { p_attempt_id: attemptId, p_question_id: questionId, p_points: given, p_note: text || null };
  return _qtAnswerWrite(cid, aid, attemptId, questionId, change, 'mark_quiz_answer', params);
}

/**
 * The teacher's level on one answer to a Text question assessed by level
 * (level_quiz_answer, 2026120506; slice T8): 1 Emerging to 4 Extending, or
 * null to take it away (the answer waits again). Changes no score. A
 * Promise of { ok }.
 **/
export function levelQuizAnswer(cid: string, aid: string, attemptId: string, questionId: string, level: number | null) {
  const given = level == null ? null : Number(level);
  const params = { p_attempt_id: attemptId, p_question_id: questionId, p_level: given };
  return _qtAnswerWrite(cid, aid, attemptId, questionId, ans => (ans.given_level = given), 'level_quiz_answer', params);
}

/**
 * Reopen for One Student (reopen_quiz): one more try, answerable even after
 * the quiz closes, open until the student sends it. A Promise of { ok }.
 **/
export function reopenQuiz(cid: string, aid: string, sid: string) {
  if (_qtOnDevice(cid)) {
    _qtDemoChange(cid, aid, function (one) {
      var mine = one[sid] || (one[sid] = { tries: [] });
      if (mine.open) mine.open.reopened = true;
      else {
        var top = (mine.tries || []).reduce((n: number, t: { try: number }) => Math.max(n, t.try), 0);
        mine.open = { try: top + 1, reopened: true, started: false };
      }
    });
    return Promise.resolve({ ok: true });
  }
  var held = _qtHeld[aid];
  ((held && held.students) || []).forEach(function (s: FvQuizTriesStudent) {
    if (s.enrollment_id === sid) s.reopened = true;
  });
  return _qtWrite('reopen_quiz', { p_assessment_id: aid, p_enrollment_id: _resolveKnownId('student', sid) }, aid);
}

/**
 * Store what the teacher confirmed (confirm_quiz): marks is
 * [{ attempt_id, marked }], marked null to take a try's away (an Undo).
 * With a marked, every other try of that student loses its own. Writes no
 * score: Grader.confirmQuiz writes those, and is the only caller. A Promise of
 * { ok }.
 **/
export function confirmQuizMarks(
  cid: string,
  aid: string,
  marks: { attempt_id: string; marked: FvQuizTriesTry['marked'] }[],
) {
  if (!marks || !marks.length) return Promise.resolve({ ok: true });
  var at = new Date().toISOString();
  var apply = function (students: { tries?: FvQuizTriesTry[] }[]) {
    marks.forEach(function (m) {
      students.forEach(function (s: { tries?: FvQuizTriesTry[] }) {
        var tries = s.tries || [];
        var mine = tries.some(function (t: FvQuizTriesTry) {
          return t.attempt_id === m.attempt_id;
        });
        if (!mine) return;
        tries.forEach(function (t: FvQuizTriesTry) {
          if (t.attempt_id === m.attempt_id) {
            t.marked = m.marked ? JSON.parse(JSON.stringify(m.marked)) : null;
            t.marked_at = m.marked ? at : null;
          } else if (m.marked) {
            t.marked = null;
            t.marked_at = null;
          }
        });
      });
    });
  };
  // A marking is in the grade's copy (data-quiz-copy.js): the Draft and Returned rule runs on it.
  return _quizGradeWrite(cid, aid, function () {
    if (_qtOnDevice(cid)) {
      _qtDemoChange(cid, aid, function (one) {
        apply(Object.keys(one).map(sid => one[sid]));
      });
      return Promise.resolve({ ok: true });
    }
    if (_qtHeld[aid]) apply(_qtHeld[aid].students || []);
    return _qtWrite('confirm_quiz', { p_assessment_id: aid, p_marks: marks }, aid);
  });
}

/**
 * Demo Mode's sample tries (shared/seed-data.js): written once, never over
 * tries already kept. tries: { sid: { tries: [...], open } }.
 **/
export function saveDemoQuizTriesSeed(cid: string, aid: string, tries: QtKeptQuiz) {
  if (!cid || !aid || !_isDemoSession()) return false;
  var all = _qtLoad(cid);
  if (all[aid]) return false;
  all[aid] = tries;
  _qtSave(cid, all);
  return true;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _qtOnDevice, quizDemoAnswered, _qtWrite, _qtFindTry, _qtDemoChange, saveDemoQuizTriesSeed });

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _qtHeld: { get: () => _qtHeld, set: value => (_qtHeld = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  getQuizTries: { get: () => getQuizTries, set: value => (getQuizTries = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  loadQuizTries: { get: () => loadQuizTries, set: value => (loadQuizTries = value), configurable: true },
});

if (typeof window !== 'undefined') {
  window.QuizTries = {
    get: getQuizTries,
    load: loadQuizTries,
    mark: markQuizAnswer,
    level: levelQuizAnswer,
    reopen: reopenQuiz,
    confirm: confirmQuizMarks,
    written: QuizWritten.record,
    setWritten: QuizWritten.setRecord,
  };
}
