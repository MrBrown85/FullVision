// @ts-check
/* Corrections where no server is asked (quiz slice H3; migration 2026120802): what student_submit.quiz_result and
   quiz_fix answer, for Demo Mode's sample on the student page (s/quiz.js) and the teacher's Preview as a Student
   (teacher/preview-student.js). The same rule as the server's and calc.js's (_quizFixed): an answer can be fixed when
   the returned marking has it Not Right, it is of a kind the page takes a fix for, the teacher did not decide it for
   this student (Change Points, Count As Right, an answer given points by hand, Full Points or Dropped for everyone), and fixing has not ended (Show Answers to Everyone). Nothing here knows a right answer it is not given,
   or works out a grade. */
export const StudentQuizFixDemo = (function () {
  'use strict';

  const F = /** @type {any} */ (window).StudentQuizFix;
  const KINDS = F.KINDS;
  const BACKS = F.BACKS;
  const WHY_MAX = F.WHY_MAX;

  /** Whether a question as quiz_result marks it may be fixed: Not Right, of a kind the page takes a fix for, worth
   * points (a 0-point question earns nothing back). @param {any} q */
  const fixable = q => q.result === 'wrong' && KINDS.indexOf(q.kind) >= 0 && Number(q.points) > 0;

  /** The questions of a try the teacher decided for this student, which no fix moves (calc.js _quizFixed): Change
   * Points, Count As Right or Doesn't Count, Points for This Answer at or above what the question is worth, an answer
   * given points by hand (a Short Answer, or a Number With a Unit To Assess), a question Dropped or given Full Points
   * for everyone.
   * @param {any} row the try (its reviews and answers) @param {any[]} questions the quiz's, with for_everyone
   * @param {Record<string, number>} worth each question's points */
  function decided(row, questions, worth) {
    /** @type {Record<string, boolean>} */
    const out = {};
    ((row && row.reviews) || []).forEach((/** @type {any} */ v) => {
      const full = v.reason === 'answer' && v.points != null && Number(v.points) >= (worth[v.question_id] || 0);
      if (v.reason === 'changed' || v.reason === 'right' || v.reason === 'out' || full) out[v.question_id] = true;
    });
    (questions || []).forEach((/** @type {any} */ q) => {
      if (q.for_everyone) out[q.id] = true;
    });
    ((row && row.answers) || []).forEach((/** @type {any} */ a) => {
      if (a.given_points != null) out[a.question_id] = true;
    });
    return out;
  }

  /** What quiz_result answers with Corrections on (2026120802), from a returned view built where no server is asked:
   * corrections, can_fix and fix on each question, and while any can still be fixed, no right answer, why or accepted.
   * The same rule as the server's: Not Right, of a kind the page takes a fix for, not decided by the teacher for this
   * student, and fixing not ended (Show Answers to Everyone).
   * @param {any} out quiz_result's shape @param {any} quiz the quiz (corrections, fixes_closed_at)
   * @param {any} [row] the try returned (its fixes, reviews and answers) @param {any[]} [questions] the quiz's */
  function demo(out, quiz, row, questions) {
    const back = quiz && quiz.corrections;
    if (!out || out.returned !== true || out.wait || BACKS.indexOf(back) < 0 || !Array.isArray(out.questions))
      return out;
    const fixes = (row && row.fixes) || [];
    const closed = !!(quiz && quiz.fixes_closed_at);
    /** @type {Record<string, number>} */
    const worth = {};
    out.questions.forEach((/** @type {any} */ q) => (worth[q.id] = Number(q.points) || 0));
    const held = decided(row, questions || [], worth);
    /** @type {Record<string, any>} */
    const by = {};
    fixes.forEach((/** @type {any} */ f) => (by[f.question_id] = f));
    const sent = fixes.length > 0;
    const open = (/** @type {any} */ q) => !closed && fixable(q) && !held[q.id];
    const hide = !sent && out.questions.some(open);
    return Object.assign({}, out, {
      corrections: { back: back, sent: sent, closed: closed },
      questions: out.questions.map((/** @type {any} */ q) => {
        const f = by[q.id];
        const one = Object.assign({}, q, {
          can_fix: !sent && open(q),
          fix: f ? { answer: f.answer, why: f.why || null } : null,
        });
        if (hide) ['answer', 'why', 'accepted'].forEach(k => delete one[k]);
        return one;
      }),
    });
  }

  /** What quiz_fix answers for Demo Mode's sample: the fixes kept on `kept` (its returned record), once, for the
   * questions the view offers to fix. @param {any} kept @param {any} view quiz_result's answer (demo) @param {any} body */
  function demoSend(kept, view, body) {
    if (!kept || !view || !view.corrections) return { ok: false, error: 'not_fixable' };
    if (view.corrections.sent) return { ok: true, sent_at: kept.fixedAt };
    const open = (view.questions || []).filter((/** @type {any} */ q) => q.can_fix).map((/** @type {any} */ q) => q.id);
    const list = Array.isArray(body && body.fixes) ? body.fixes : [];
    if (!list.length || list.some((/** @type {any} */ f) => !f || open.indexOf(f.question_id) < 0))
      return { ok: false, error: 'not_fixable' };
    kept.fixes = list.map((/** @type {any} */ f) => ({
      question_id: f.question_id,
      answer: f.answer,
      why:
        String(f.why || '')
          .trim()
          .slice(0, WHY_MAX) || null,
    }));
    kept.fixedAt = new Date().toISOString();
    return { ok: true, sent_at: kept.fixedAt };
  }

  return { demo: demo, demoSend: demoSend };
})();

window.StudentQuizFixDemo = StudentQuizFixDemo; // bridge until the classic files that read it import it
