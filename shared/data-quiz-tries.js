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

import { _quizGradeWrite } from './data-quiz-copy.js';
import { _quizOnDevice, quizTrim } from './data-quizzes.js';
import { _quizStoreRead } from './data-quiz-read.js';

export var _QT_QUIET = { suppressSessionExpiredModal: true };
/** @type {Record<string, any>} */
export var _qtHeld = {}; // aid → list_quiz_tries' answer as last read (signed in)

/** @param {string} cid */
export function _qtOnDevice(cid) {
  return typeof _quizOnDevice === 'function' && _quizOnDevice(cid);
}
/** @param {string} cid */
export function _qtKey(cid) {
  return 'gb-quiz-tries-' + cid;
}
/** @param {string} cid @returns {Record<string, Record<string, any>>} */
export function _qtLoad(cid) {
  var kept = _safeParseLS(_qtKey(cid), null);
  return _plainObject(kept) ? kept : {};
}
/** @param {string} cid @param {any} all */
export function _qtSave(cid, all) {
  _safeLSSet(_qtKey(cid), JSON.stringify(all));
}

/* Demo Mode's answer, as list_quiz_tries gives it: every active student in
   class-list order with their sent tries; an unsent try is only its two
   flags. */
/** @param {string} cid @param {string} aid */
export function _qtDemoReply(cid, aid) {
  var one = _quizStoreRead(_qtKey(cid), () => _qtLoad(cid))[aid] || {}; // read, never changed
  return {
    students: (getStudents(cid) || []).map(function (/** @type {any} */ st) {
      var mine = one[st.id] || { tries: [] };
      var sent = (mine.tries || []).filter(function (/** @type {any} */ t) {
        return !!t.sent_at;
      });
      var open = mine.open || null;
      return {
        enrollment_id: st.id,
        sent: sent.length,
        in_progress: !!open && open.started === true,
        reopened: !!open && open.reopened === true,
        tries: JSON.parse(JSON.stringify(sent)).map((/** @type {any} */ t) => Object.assign({ reviews: [] }, t)),
      };
    }),
  };
}

/* Demo Mode: whether a student's try (sent or not) holds an answer to a
   question, as list_quiz's answered says on the server. */
/** @param {string} cid @param {string} aid @param {string} qid */
export function quizDemoAnswered(cid, aid, qid) {
  const one = _quizStoreRead(_qtKey(cid), () => _qtLoad(cid))[aid] || {}; // read, never changed
  return Object.keys(one).some(function (sid) {
    const mine = one[sid] || {};
    return (mine.tries || []).concat(mine.open ? [mine.open] : []).some(function (/** @type {any} */ t) {
      return (t.answers || []).some((/** @type {any} */ a) => a && a.question_id === qid);
    });
  });
}

/**
 * The sent tries of one quiz as last read: { students: [...] }, or null when
 * not read on this page. Demo Mode answers from its store at once.
 * @param {string} cid @param {string} aid
 */
export function getQuizTries(cid, aid) {
  if (!cid || !aid) return null;
  if (_qtOnDevice(cid)) return _qtDemoReply(cid, aid);
  var held = _qtHeld[aid];
  return held ? JSON.parse(JSON.stringify(held)) : null;
}

/**
 * Read one quiz's sent tries (list_quiz_tries). A Promise of the answer, or
 * null when it could not be read.
 * @param {string} cid @param {string} aid @returns {Promise<any>}
 */
export function loadQuizTries(cid, aid) {
  if (!cid || !aid) return Promise.resolve(null);
  if (_qtOnDevice(cid)) return Promise.resolve(_qtDemoReply(cid, aid));
  if (typeof quizzesOffered !== 'function' || !quizzesOffered(cid)) return Promise.resolve(null);
  var id = _resolveKnownId('assessment', aid);
  if (!_isUuid(id)) return Promise.resolve({ students: [] });
  return Promise.resolve()
    .then(function () {
      return _callRpcWithAuthGuard('list_quiz_tries', { p_assessment_id: id }, _QT_QUIET);
    })
    .then(function (/** @type {any} */ res) {
      if (res && res.error) {
        if (!res.error.handledSessionExpired) console.warn('list_quiz_tries failed:', res.error);
        return null;
      }
      var data = _rpcObject(res && res.data);
      if (!data || !Array.isArray(data.students)) return null;
      _qtHeld[aid] = { students: data.students };
      return JSON.parse(JSON.stringify(_qtHeld[aid]));
    })
    .then(null, function (/** @type {any} */ e) {
      console.warn('list_quiz_tries failed:', e);
      return null;
    });
}

/* A signed-in write through the outbox, keyed to the piece so it goes after
   the piece's own saves. A Promise of { ok, data, error }. */
/** @param {string} name @param {Record<string, any>} params @param {string} aid */
export function _qtWrite(name, params, aid) {
  var key = _newEntryId();
  var done = Promise.resolve()
    .then(function () {
      return _writeRpc(name, Object.assign({}, params, { p_idempotency_key: key }), { entryId: key, key: 'id:' + aid });
    })
    .then(function (/** @type {any} */ res) {
      if (res && res.error) {
        if (!res.error.handledSessionExpired) console.warn(name + ' failed:', res.error);
        return { ok: false, error: res.error };
      }
      return { ok: true, data: _rpcObject(res && res.data) };
    })
    .then(null, function (/** @type {any} */ e) {
      console.warn(name + ' failed:', e);
      return { ok: false, error: e };
    });
  _trackPendingSync(done);
  return done;
}

/* The held copy's try, for a change made here before the server answers. */
/** @param {any} reply @param {string} attemptId */
export function _qtFindTry(reply, attemptId) {
  /** @type {any} */
  var hit = null;
  ((reply && reply.students) || []).forEach(function (/** @type {any} */ s) {
    (s.tries || []).forEach(function (/** @type {any} */ t) {
      if (t.attempt_id === attemptId) hit = { student: s, attempt: t };
    });
  });
  return /** @type {{ student: any, attempt: any } | null} */ (hit);
}

/* Demo Mode's store, changed as the server changes its rows. */
/** @param {string} cid @param {string} aid @param {(one: Record<string, any>) => any} change */
export function _qtDemoChange(cid, aid, change) {
  var all = _qtLoad(cid);
  var one = all[aid] || (all[aid] = {});
  var out = change(one);
  _qtSave(cid, all);
  return out;
}

/* One answer of a sent try changed by the teacher: in Demo Mode's store, or in the held copy at once and on the
   server through the outbox (rpc with params). A Promise of { ok }. */
/** @param {string} cid @param {string} aid @param {string} attemptId @param {string} questionId
   @param {(ans: any) => void} change @param {string} rpc @param {Record<string, any>} params */
export function _qtAnswerWrite(cid, aid, attemptId, questionId, change, rpc, params) {
  /** @param {any} reply */
  const apply = reply => {
    const hit = _qtFindTry(reply, attemptId);
    const ans = hit ? (hit.attempt.answers || []).find((/** @type {any} */ a) => a.question_id === questionId) : null;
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
 * @param {string} cid @param {string} aid @param {string} attemptId @param {string} questionId
 * @param {number | null} points @param {string | null} note
 */
export function markQuizAnswer(cid, aid, attemptId, questionId, points, note) {
  const text = typeof quizTrim === 'function' ? quizTrim(note || '') : String(note || '').trim();
  const given = points == null ? null : Number(points);
  const change = (/** @type {any} */ ans) => Object.assign(ans, { given_points: given, note: text || null });
  const params = { p_attempt_id: attemptId, p_question_id: questionId, p_points: given, p_note: text || null };
  return _qtAnswerWrite(cid, aid, attemptId, questionId, change, 'mark_quiz_answer', params);
}

/**
 * The teacher's level on one answer to a Text question assessed by level
 * (level_quiz_answer, 2026120506; slice T8): 1 Emerging to 4 Extending, or
 * null to take it away (the answer waits again). Changes no score. A
 * Promise of { ok }.
 * @param {string} cid @param {string} aid @param {string} attemptId @param {string} questionId
 * @param {number | null} level
 */
export function levelQuizAnswer(cid, aid, attemptId, questionId, level) {
  const given = level == null ? null : Number(level);
  const params = { p_attempt_id: attemptId, p_question_id: questionId, p_level: given };
  return _qtAnswerWrite(cid, aid, attemptId, questionId, ans => (ans.given_level = given), 'level_quiz_answer', params);
}

/**
 * Reopen for One Student (reopen_quiz): one more try, answerable even after
 * the quiz closes, open until the student sends it. A Promise of { ok }.
 * @param {string} cid @param {string} aid @param {string} sid
 */
export function reopenQuiz(cid, aid, sid) {
  if (_qtOnDevice(cid)) {
    _qtDemoChange(cid, aid, function (one) {
      var mine = one[sid] || (one[sid] = { tries: [] });
      if (mine.open) mine.open.reopened = true;
      else {
        var top = (mine.tries || []).reduce((n, /** @type {any} */ t) => Math.max(n, t.try), 0);
        mine.open = { try: top + 1, reopened: true, started: false };
      }
    });
    return Promise.resolve({ ok: true });
  }
  var held = _qtHeld[aid];
  ((held && held.students) || []).forEach(function (/** @type {any} */ s) {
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
 * @param {string} cid @param {string} aid @param {{ attempt_id: string, marked: any }[]} marks
 */
export function confirmQuizMarks(cid, aid, marks) {
  if (!marks || !marks.length) return Promise.resolve({ ok: true });
  var at = new Date().toISOString();
  /** @param {any[]} students */
  var apply = function (students) {
    marks.forEach(function (m) {
      students.forEach(function (/** @type {any} */ s) {
        var tries = s.tries || [];
        var mine = tries.some(function (/** @type {any} */ t) {
          return t.attempt_id === m.attempt_id;
        });
        if (!mine) return;
        tries.forEach(function (/** @type {any} */ t) {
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

/* What Confirm wrote, cell by cell, so a later Confirm of the same quiz can
   tell its own score (which it may replace) from one the teacher set or
   changed by hand (which it never does). Kept on this device in
   gb-quiz-written-<cid>: { aid: { "sid|competency id" or "sid|points":
   { score, mod } } }. A device without the record treats every score as the
   teacher's, so the worst it does is keep one. Signed in and in Demo Mode
   alike; it holds no answer and no key. */
/** @param {string} cid */
export function _qwKey(cid) {
  return 'gb-quiz-written-' + cid;
}
/** @param {string} cid @param {string} aid @returns {Record<string, { score: number, mod: number }>} */
export function quizWritten(cid, aid) {
  var all = _safeParseLS(_qwKey(cid), null);
  var one = _plainObject(all) ? all[aid] : null;
  return _plainObject(one) ? JSON.parse(JSON.stringify(one)) : {};
}
/** @param {string} cid @param {string} aid @param {Record<string, any>} cells */
export function setQuizWritten(cid, aid, cells) {
  var all = _safeParseLS(_qwKey(cid), null);
  var next = _plainObject(all) ? all : {};
  var some = !!cells && Object.keys(cells).length > 0;
  // Nothing kept and nothing to keep: nothing is written (a class with no quiz gets no key).
  if (!some && !(aid in next)) return;
  if (some) next[aid] = cells;
  else delete next[aid];
  _safeLSSet(_qwKey(cid), JSON.stringify(next));
}

/**
 * Demo Mode's sample tries (shared/seed-data.js): written once, never over
 * tries already kept. tries: { sid: { tries: [...], open } }.
 * @param {string} cid @param {string} aid @param {Record<string, any>} tries
 */
export function saveDemoQuizTriesSeed(cid, aid, tries) {
  if (!cid || !aid || !_isDemoSession()) return false;
  var all = _qtLoad(cid);
  if (all[aid]) return false;
  all[aid] = tries;
  _qtSave(cid, all);
  return true;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _QT_QUIET,
  _qtOnDevice,
  _qtKey,
  _qtLoad,
  _qtSave,
  _qtDemoReply,
  quizDemoAnswered,
  _qtWrite,
  _qtFindTry,
  _qtDemoChange,
  _qtAnswerWrite,
  markQuizAnswer,
  levelQuizAnswer,
  reopenQuiz,
  confirmQuizMarks,
  _qwKey,
  quizWritten,
  setQuizWritten,
  saveDemoQuizTriesSeed,
});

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
  /** @type {any} */ (window).QuizTries = {
    get: getQuizTries,
    load: loadQuizTries,
    mark: markQuizAnswer,
    level: levelQuizAnswer,
    reopen: reopenQuiz,
    confirm: confirmQuizMarks,
    written: quizWritten,
    setWritten: setQuizWritten,
  };
}
