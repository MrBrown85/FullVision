// @ts-check
/* grader-quiz.js — quizzes in To Grade (Quiz Answers Board, slice G6; call 2 of
   docs/decisions/2026-12-05-quiz-board-calls.md).

   A quiz counts in To Grade, the Inbox and the app icon while any answer waits: a sent try with a
   Text answer not assessed yet, or a sent try whose levels are not confirmed (or whose counted try
   moved since they were). Students marked Missing or Excused do not count. GraderWork.workStateOf
   (shared/grader.js) asks work() for each student, so every count (the dashboard, the gradebook, the
   Assignments page and the app icon) follows it.

   The marking is the results screen's own reading of the quiz (QuizResults.model, from calc.js's
   quizzes rules) over the quiz and tries this page has already loaded (QuizData.get,
   QuizTries.get). Nothing here is a rule of its own and nothing writes a score. Behind the quizCard
   build switch: with it off, work() answers null and every count is as it was. */
window.GraderQuiz = (function () {
  'use strict';

  /** Whether quizzes count in To Grade on this device. */
  function on() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('quizCard') && BuildFlags.on('quizzes');
  }

  /** @param {string} cid @param {string} aid @returns {any} */
  function _piece(cid, aid) {
    return (
      (getAssessments(cid) || []).find(function (/** @type {any} */ a) {
        return a && a.id === aid;
      }) || null
    );
  }

  // One pass (a draw, a count) reads each quiz once: the answers are kept until the page is next idle.
  /** @type {Record<string, any>} */
  var _seen = {};
  var _clear = false;

  /**
   * { waiting: { sid: true }, sids: [sid] (class-list order), sent, toAssess, at } for a quiz piece
   * whose quiz and tries are read, or null (not a quiz, not read yet, a Draft, or the switch off).
   * sent: students who sent a try (not Missing or Excused); toAssess: Text answers not assessed;
   * at: when the newest waiting try was sent.
   * @param {string} cid @param {string} aid
   * @returns {{ waiting: Record<string, boolean>, sids: string[], sent: number, toAssess: number, at: string } | null}
   */
  function quizWork(cid, aid) {
    if (!cid || !aid || !on() || typeof QuizData === 'undefined' || typeof QuizTries === 'undefined') return null;
    var key = cid + '|' + aid;
    if (key in _seen) return _seen[key];
    if (!_clear) {
      _clear = true;
      Promise.resolve().then(function () {
        _seen = {};
        _clear = false;
      });
    }
    return (_seen[key] = _readQuiz(cid, aid));
  }

  /** @param {string} cid @param {string} aid */
  function _readQuiz(cid, aid) {
    var a = _piece(cid, aid);
    var QR = /** @type {any} */ (window).QuizResults;
    if (!a || a.isDraft || isDibelsScored(a) || !QR) return null;
    // null until the quiz and its tries are read.
    var m = QR.model(cid, aid);
    if (!m) return null;
    /** @type {{ waiting: Record<string, boolean>, sids: string[], sent: number, toAssess: number, at: string }} */
    var out = { waiting: {}, sids: [], sent: 0, toAssess: 0, at: '' };
    m.students.forEach(function (/** @type {any} */ s) {
      if (!s.sug.tries.length || s.locked || s.status === 'NS' || s.status === 'EXC') return;
      out.sent++;
      var text = 0;
      s.sug.tries.forEach(function (/** @type {any} */ t) {
        text += t.waiting;
      });
      out.toAssess += text;
      // Waiting: a Text answer not assessed, levels never confirmed, or the counted try moved since.
      if (text > 0 || !s.confirmed || s.changedSince) {
        out.waiting[s.sid] = true;
        out.sids.push(s.sid);
        s.sug.tries.forEach(function (/** @type {any} */ t) {
          if (t.sent_at && String(t.sent_at) > out.at) out.at = String(t.sent_at);
        });
      }
    });
    return out;
  }

  /** Whether any quiz of the class has an answer waiting (the Inbox shows it where Send Work is off).
   * @param {string} cid */
  function waitingInClass(cid) {
    return (getAssessments(cid) || []).some(function (/** @type {any} */ a) {
      var w = a && a.id ? quizWork(cid, a.id) : null;
      return !!w && w.sids.length > 0;
    });
  }

  /* Read what a signed-in class's quizzes need to be counted: each piece that takes no Send Work
     asks list_quiz, and a piece with a quiz asks list_quiz_tries, a few at a time, once for each
     piece every two minutes on a page. `changed` is called after each quiz read. Demo Mode keeps
     both here and reads nothing. No server function beyond the two the Assignments card already
     uses. */
  /** @type {Record<string, number>} */
  var _loadedAt = {};
  /** @type {{ cid: string, aid: string, changed?: () => void }[]} */
  var _queue = [];
  var _loading = 0;
  var AT_ONCE = 3;
  var EVERY_MS = 120000;

  function _pump() {
    while (_loading < AT_ONCE && _queue.length) {
      var next = /** @type {{ cid: string, aid: string, changed?: () => void }} */ (_queue.shift());
      _loading++;
      Promise.resolve()
        .then(function () {
          return QuizData.load(next.cid, next.aid);
        })
        .then(function (/** @type {any} */ reply) {
          if (!reply || !reply.quiz) return false;
          return Promise.resolve(QuizTries.load(next.cid, next.aid)).then(function () {
            return true;
          });
        })
        .then(null, function () {
          return false;
        })
        .then(function (/** @type {boolean} */ had) {
          _loading--;
          if (had && next.changed) next.changed();
          _pump();
        });
    }
  }

  /** @param {string} cid @param {() => void} [changed] */
  function loadQuizzes(cid, changed) {
    if (!cid || !on() || typeof QuizData === 'undefined' || typeof QuizTries === 'undefined') return;
    if (!QuizData.onServer || !QuizData.onServer(cid)) return;
    var now = Date.now();
    var todo = (getAssessments(cid) || []).filter(function (/** @type {any} */ a) {
      if (!a || !a.id || a.isDraft || isDibelsScored(a)) return false;
      if (getAssessmentStudentWork(cid, a.id).students_send !== 'nothing') return false;
      var k = cid + '|' + a.id;
      if (_loadedAt[k] && now - _loadedAt[k] < EVERY_MS) return false;
      _loadedAt[k] = now;
      return true;
    });
    if (!todo.length) return;
    Promise.resolve(QuizData.probe(cid))
      .then(null, function () {
        return false;
      })
      .then(function (/** @type {boolean} */ ok) {
        if (!ok) return;
        todo.forEach(function (/** @type {any} */ a) {
          _queue.push({ cid: cid, aid: a.id, changed: changed });
        });
        _pump();
      });
  }

  return { on: on, work: quizWork, waitingInClass: waitingInClass, load: loadQuizzes };
})();
