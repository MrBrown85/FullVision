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
/** One quiz piece's answers waiting to be graded (quizWork's answer). */
interface QuizWorkRead {
  waiting: Record<string, boolean>;
  assessing: Record<string, boolean>;
  sids: string[];
  sent: number;
  toAssess: number;
  at: string;
  from: string;
}

export const GraderQuiz = (function () {
  'use strict';

  /** Whether quizzes count in To Grade on this device (QuizPiece.on: the quizCard and quizzes switches). */
  function on() {
    return QuizPiece.on();
  }

  // One pass (a draw, a count) reads each quiz once: the answers are kept until the page is next idle.
  let _seen: Record<string, QuizWorkRead | null> = {};
  let _clear = false;

  /**
   * { waiting: { sid: true }, assessing: { sid: true }, sids: [sid] (class-list order), sent, toAssess, at, from }
   * for a quiz piece whose quiz and tries are read, or null (not a quiz, not read yet, a Draft, or the switch off).
   * Counted students only (the ones To Grade counts): sent: how many; assessing: who has a Text answer not
   * assessed, so no Return gives their grade; toAssess: those answers; at: when the newest waiting try was sent;
   * from: the oldest of the waiting students' last tries, as the Inbox places a stack by its oldest waiting work.
   **/
  function quizWork(
    cid: string,
    aid: string,
  ): {
    waiting: Record<string, boolean>;
    assessing: Record<string, boolean>;
    sids: string[];
    sent: number;
    toAssess: number;
    at: string;
    from: string;
  } | null {
    if (!cid || !aid || !on() || !window.QuizData || !window.QuizTries) return null;
    let key = cid + '|' + aid;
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

  function _readQuiz(cid: string, aid: string) {
    const QR = (window as any).QuizResults; // any: model() asks for a third argument its callers here leave out
    // null until the quiz and its tries are read.
    const m: ReturnType<typeof QuizResults.model> = QR ? QR.model(cid, aid) : null;
    if (!m || m.a.isDraft || isDibelsScored(m.a)) return null;
    const out: {
      waiting: Record<string, boolean>;
      assessing: Record<string, boolean>;
      sids: string[];
      sent: number;
      toAssess: number;
      at: string;
      from: string;
    } = { waiting: {}, assessing: {}, sids: [], sent: 0, toAssess: 0, at: '', from: '' };
    m.students.forEach(function (s) {
      if (!s.sug.tries.length || s.locked || s.status === 'NS' || s.status === 'EXC') return;
      // Text answers not assessed, on any sent try: the results screen's own toAssess (call 2: every sent answer).
      let text = 0;
      s.sug.tries.forEach(function (t) {
        text += t.waiting;
      });
      // A try nobody confirmed: none confirmed yet, or the one that counts is not the one confirmed. Same
      // marking on a newer try does not hide it (the stored marking would compare equal).
      const counted = s.sug.counted;
      const fresh = !s.confirmed || !counted || counted.attempt_id !== s.confirmed.attempt_id;
      // The same try marked differently since Confirm: the teacher's Changed Since, a returned grade too, until the
      // card's Update writes it (a draft, then, in a class that holds grades).
      const moved = !fresh && s.changedSince;
      if (!(text > 0 || fresh || moved)) return;
      out.sent++;
      out.toAssess += text;
      if (text > 0) out.assessing[s.sid] = true;
      out.waiting[s.sid] = true;
      out.sids.push(s.sid);
      let last = '';
      s.sug.tries.forEach(function (t) {
        if (t.sent_at && String(t.sent_at) > last) last = String(t.sent_at);
      });
      if (last > out.at) out.at = last;
      if (last && (!out.from || last < out.from)) out.from = last;
    });
    // Kept on the piece for a page that reads no quiz (QuizPiece.keepAssessing).
    if (window.QuizPiece) QuizPiece.keepAssessing(cid, aid, out.assessing);
    return out;
  }

  /** Whether any quiz of the class has an answer waiting (the Inbox shows it where Send Work is off).
   **/
  function waitingInClass(cid: string) {
    return (getAssessments(cid) || []).some(function (a: FvAssessment) {
      let w = a && a.id ? quizWork(cid, a.id) : null;
      return !!w && w.sids.length > 0;
    });
  }

  /* Read what a signed-in class's quizzes need to be counted, in proportion to the quizzes, not the
     pieces. Nothing in the class's data says which piece is a quiz, so each piece that takes no Send Work
     is asked once (list_quiz) and the answer is kept on this device, quiz or no quiz
     (fv-quiz-seen-<cid>: { aid: [1 or 0, when] }, wiped at sign-out with the other fv- keys). After that:
     - a piece known to be a quiz reads its quiz and tries again every 2 minutes;
     - a piece known not to be one is asked again only in a slow round, 5 pieces every 3 minutes, newest
       piece first, so a quiz added on another device shows within minutes for the pieces a teacher is
       working on;
     - a piece never asked is asked at once, newest first, at most 20 a class a minute.
     A failed or offline read keeps nothing, and a class whose server does not keep quizzes (the probe) is
     never asked. Only the Inbox starts a read; the app icon reads what is loaded (AppBadgeTeacher.soon is
     called as each read lands). Demo Mode keeps both here and reads nothing. No server function beyond the
     two the Assignments card already uses. */
  const QUIZ_EVERY_MS = 120000;
  const ROUND_EVERY_MS = 180000;
  const ROUND_PIECES = 5;
  const NEW_PER_CLASS = 20;
  const NEW_EVERY_MS = 60000;
  let _readAt: Record<string, number> = {}; // cid|aid → when this page last read a quiz piece
  let _roundAt: Record<string, number> = {}; // cid → the slow round
  let _newAt: Record<string, number> = {}; // cid → the last time unasked pieces were started
  let _queue: { cid: string; aid: string; changed?: () => void }[] = [];
  let _loading = 0;
  const AT_ONCE = 3;

  function _seenLoad(cid: string): Record<string, [number, number]> {
    try {
      const v = JSON.parse(localStorage.getItem('fv-quiz-seen-' + cid) || 'null');
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) {
      return {};
    }
  }
  function _seenSet(cid: string, aid: string, isQuiz: number) {
    const all = _seenLoad(cid);
    all[aid] = [isQuiz, Date.now()];
    try {
      localStorage.setItem('fv-quiz-seen-' + cid, JSON.stringify(all));
    } catch (e) {
      /* this page only */
    }
  }

  function _pump() {
    while (_loading < AT_ONCE && _queue.length) {
      const next = _queue.shift() as { cid: string; aid: string; changed?: () => void };
      _loading++;
      Promise.resolve()
        .then(function () {
          return QuizData.load(next.cid, next.aid);
        })
        .then(function (reply) {
          // null: offline or refused, so nothing is learned.
          if (!reply) return false;
          _seenSet(next.cid, next.aid, reply.quiz ? 1 : 0);
          if (!reply.quiz) return false;
          return Promise.resolve(QuizTries.load(next.cid, next.aid)).then(function () {
            return true;
          });
        })
        .then(null, function () {
          return false;
        })
        .then(function (had: boolean) {
          _loading--;
          if (had) {
            if (next.changed) next.changed();
            const badge = window.AppBadgeTeacher;
            if (badge && badge.soon) badge.soon();
          }
          _pump();
        });
    }
  }

  /** The pieces to ask now, newest first.*/
  function _due(cid: string) {
    const now = Date.now();
    const seen = _seenLoad(cid);
    const pieces = (getAssessments(cid) || [])
      .filter(function (a: FvAssessment) {
        if (!a || !a.id || a.isDraft || isDibelsScored(a) || !/^[0-9a-f-]{36}$/i.test(a.id)) return false;
        return getAssessmentStudentWork(cid, a.id).students_send === 'nothing';
      })
      .sort(function (x: FvAssessment, y: FvAssessment) {
        return String(y.date || '') < String(x.date || '') ? -1 : String(y.date || '') > String(x.date || '') ? 1 : 0;
      });
    const out: FvAssessment[] = [];
    const none: FvAssessment[] = [];
    let fresh = 0;
    const newOk = !_newAt[cid] || now - _newAt[cid] >= NEW_EVERY_MS;
    pieces.forEach(function (a: FvAssessment) {
      const k = cid + '|' + a.id;
      const was = seen[a.id];
      if (!was) {
        if (newOk && fresh < NEW_PER_CLASS) {
          fresh++;
          out.push(a);
        }
      } else if (was[0] === 1) {
        if (!_readAt[k] || now - _readAt[k] >= QUIZ_EVERY_MS) out.push(a);
      } else none.push(a);
    });
    if (fresh) _newAt[cid] = now;
    if (!_roundAt[cid] || now - _roundAt[cid] >= ROUND_EVERY_MS) {
      const slow = none
        .filter(function (a) {
          return now - seen[a.id][1] >= ROUND_EVERY_MS;
        })
        .slice(0, ROUND_PIECES);
      if (slow.length) _roundAt[cid] = now;
      slow.forEach(function (a) {
        out.push(a);
      });
    }
    out.forEach(function (a: FvAssessment) {
      _readAt[cid + '|' + a.id] = now;
    });
    return out;
  }

  function loadQuizzes(cid: string, changed: () => void) {
    if (!cid || !on() || !window.QuizData || !window.QuizTries) return;
    if (!QuizData.onServer || !QuizData.onServer(cid)) return;
    // Asked of the class once; a class whose server keeps no quizzes is not asked about its pieces.
    Promise.resolve(QuizData.probe(cid))
      .then(null, function () {
        return false;
      })
      .then(function (ok: boolean) {
        if (!ok) return;
        _due(cid).forEach(function (a: FvAssessment) {
          _queue.push({ cid: cid, aid: a.id, changed: changed });
        });
        _pump();
      });
  }

  /**
   * One piece's quiz, then its tries when it has one, read on this same queue: Assignments' card line asks here
   * (teacher/quiz-card-line.js), so a page never has more than AT_ONCE quiz reads going, whoever asks. Not behind the
   * quizCard switch: the line is drawn with the quizzes switch alone. done() runs once both are read.
   **/
  function readPiece(cid: string, aid: string, done: () => void) {
    if (!cid || !aid || !window.QuizData || !window.QuizTries) return;
    _readAt[cid + '|' + aid] = Date.now();
    _queue.push({ cid: cid, aid: aid, changed: done });
    _pump();
  }

  /** For tests: forget what this page has read and when. */
  function _forget() {
    _readAt = {};
    _roundAt = {};
    _newAt = {};
    _queue = [];
  }

  return {
    on: on,
    work: quizWork,
    waitingInClass: waitingInClass,
    load: loadQuizzes,
    read: readPiece,
    forget: _forget,
  };
})();

window.GraderQuiz = GraderQuiz; // bridge until the classic files that read it import it
