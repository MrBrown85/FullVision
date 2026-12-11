// @ts-check
/* Corrections, the teacher's one write of its own (quiz slice H3; migration 2026120802_quiz_corrections.sql):
   Show Answers to Everyone. It ends fixing for the quiz (close_quiz_fixes sets quiz.fixes_closed_at once): no student
   can send fixes after it, every student is given the right answers as the quiz shows them, and the fixes already sent
   keep counting. Shown at once; signed in, sent through the outbox with a key made here, so it is safe to repeat; a
   refusal puts it back and only the sync dot says so (CLAUDE.md rule 5). In Demo Mode the quiz's own store keeps it.
   The Corrections setting itself is saved with the quiz (save_quiz's corrections). Nothing here works out a grade. */

/** When fixing ended on a quiz (an ISO time), or '' while students may still send fixes. @param {string} cid @param {string} aid */
export function quizFixesClosed(cid, aid) {
  const held = getQuiz(cid, aid);
  return (held && held.quiz && held.quiz.fixes_closed_at) || '';
}

/** The quiz as this device keeps it, with fixing ended at `at` (or not, with null). @param {string} cid @param {string} aid @param {string | null} at */
export function _qfPut(cid, aid, at) {
  if (_quizOnDevice(cid)) {
    const store = _quizDemoLoad(cid);
    const one = store.quizzes[aid];
    if (!one || !one.quiz) return;
    one.quiz.fixes_closed_at = at;
    _safeLSSet(_quizDemoKey(cid), JSON.stringify(store));
    return;
  }
  const held = _quizHeld[aid] || _quizHeld[_resolveKnownId('assessment', aid)];
  if (held && held.quiz) held.quiz.fixes_closed_at = at;
}

/**
 * Show Answers to Everyone: end fixing for the quiz. A Promise of { ok }.
 * @param {string} cid @param {string} aid
 */
export function closeQuizFixes(cid, aid) {
  const held = getQuiz(cid, aid);
  if (!held || !held.quiz || !held.quiz.corrections) return Promise.resolve({ ok: false });
  if (quizFixesClosed(cid, aid)) return Promise.resolve({ ok: true });
  _qfPut(cid, aid, new Date().toISOString());
  if (_quizOnDevice(cid)) return Promise.resolve({ ok: true });
  const key = _newEntryId();
  const params = { p_assessment_id: _resolveKnownId('assessment', aid), p_idempotency_key: key };
  const done = Promise.resolve()
    .then(() => _writeRpc('close_quiz_fixes', params, { entryId: key, key: 'id:' + aid }))
    .then((/** @type {any} */ res) => {
      const data = _rpcObject(res && res.data);
      if (res && res.error) return { ok: false };
      // The server's own time, the same on every device.
      if (data && data.fixes_closed_at) _qfPut(cid, aid, String(data.fixes_closed_at));
      return { ok: true };
    })
    .then(null, () => ({ ok: false }))
    .then((/** @type {{ ok: boolean }} */ r) => {
      if (!r.ok) {
        _qfPut(cid, aid, null);
        const card = /** @type {any} */ (window).QuizCardGrade;
        if (card && card.redraw) card.redraw(aid);
      }
      return r;
    });
  _trackPendingSync(done);
  return done;
}

export const QuizFixData = { closed: quizFixesClosed, close: closeQuizFixes };

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { quizFixesClosed, _qfPut, closeQuizFixes, QuizFixData });
