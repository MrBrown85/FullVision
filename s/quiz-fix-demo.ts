// @ts-check
/* Corrections where no server is asked (quiz slice H3; migration 2026120802): what student_submit.quiz_result and
   quiz_fix answer, for Demo Mode's sample on the student page (s/quiz.js) and the teacher's Preview as a Student
   (teacher/preview-student.js). The same rule as the server's and calc.js's (_quizFixed): an answer can be fixed when
   the returned marking has it Not Right, it is of a kind the page takes a fix for, the teacher did not decide it for
   this student (Change Points, Count As Right, an answer given points by hand, Full Points or Dropped for everyone), and fixing has not ended (Show Answers to Everyone). Nothing here knows a right answer it is not given,
   or works out a grade. */
/** One review the teacher gave an answer of a try (the Change Points, Count As Right … menu), as the demo keeps it. */
interface FdReview {
  question_id: string;
  reason?: string;
  points?: number | null;
}
/** One fix the student sent, as the demo keeps it. */
interface FdFix {
  question_id: string;
  answer: unknown;
  why?: string | null;
}
/** A try returned: its reviews, the points given by hand to answers, the fixes sent and when. */
interface FdRow {
  reviews?: FdReview[];
  answers?: { question_id: string; given_points?: number | null }[];
  fixes?: FdFix[];
  fixedAt?: string;
}
/** A question of the quiz as the teacher holds it. */
interface FdQuestion {
  id: string;
  for_everyone?: unknown;
}
/** The quiz row: how much of the points a right fix earns back, and when fixing ended. */
interface FdQuiz {
  corrections?: unknown;
  fixes_closed_at?: unknown;
}

export const StudentQuizFixDemo = (function () {
  'use strict';

  const F = window.StudentQuizFix;
  const KINDS = F.KINDS;
  const BACKS = F.BACKS;
  const WHY_MAX = F.WHY_MAX;

  /** Whether a question as quiz_result marks it may be fixed: Not Right, of a kind the page takes a fix for, worth
   * points (a 0-point question earns nothing back).*/
  const fixable = (q: StudentQuizRawQuestion) =>
    q.result === 'wrong' && KINDS.indexOf(q.kind!) >= 0 && Number(q.points) > 0;

  /** The questions of a try the teacher decided for this student, which no fix moves (calc.js _quizFixed): Change
   * Points, Count As Right or Doesn't Count, Points for This Answer at or above what the question is worth, an answer
   * given points by hand (a Short Answer, or a Number With a Unit To Assess), a question Dropped or given Full Points
   * for everyone.
   * @param row the try (its reviews and answers) @param questions the quiz's, with for_everyone
   * @param worth each question's points */
  function decided(row: FdRow | null | undefined, questions: FdQuestion[], worth: Record<string, number>) {
    const out: Record<string, boolean> = {};
    ((row && row.reviews) || []).forEach(v => {
      const full = v.reason === 'answer' && v.points != null && Number(v.points) >= (worth[v.question_id] || 0);
      if (v.reason === 'changed' || v.reason === 'right' || v.reason === 'out' || full) out[v.question_id] = true;
    });
    (questions || []).forEach(q => {
      if (q.for_everyone) out[q.id] = true;
    });
    ((row && row.answers) || []).forEach(a => {
      if (a.given_points != null) out[a.question_id] = true;
    });
    return out;
  }

  /** What quiz_result answers with Corrections on (2026120802), from a returned view built where no server is asked:
   * corrections, can_fix and fix on each question, and while any can still be fixed, no right answer, why or accepted.
   * The same rule as the server's: Not Right, of a kind the page takes a fix for, not decided by the teacher for this
   * student, and fixing not ended (Show Answers to Everyone).
   * @param out quiz_result's shape @param quiz the quiz (corrections, fixes_closed_at)
   * @param [row] the try returned (its fixes, reviews and answers) @param [questions] the quiz's */
  function demo(
    out: StudentRouteReply,
    quiz: FdQuiz | null | undefined,
    row?: FdRow | null,
    questions?: FdQuestion[],
  ): StudentRouteReply {
    const back = quiz && quiz.corrections;
    if (!out || out.returned !== true || out.wait || BACKS.indexOf(back as string) < 0 || !Array.isArray(out.questions))
      return out;
    const fixes = (row && row.fixes) || [];
    const closed = !!(quiz && quiz.fixes_closed_at);
    const worth: Record<string, number> = {};
    out.questions.forEach(q => (worth[q.id!] = Number(q.points) || 0));
    const held = decided(row, questions || [], worth);
    const by: Record<string, FdFix> = {};
    fixes.forEach(f => (by[f.question_id] = f));
    const sent = fixes.length > 0;
    const open = (q: StudentQuizRawQuestion) => !closed && fixable(q) && !held[q.id!];
    const hide = !sent && out.questions.some(open);
    return Object.assign({}, out, {
      corrections: { back: back as string, sent: sent, closed: closed },
      questions: out.questions.map(q => {
        const f = by[q.id!];
        const one = Object.assign({}, q, {
          can_fix: !sent && open(q),
          fix: f ? { answer: f.answer, why: f.why || null } : null,
        });
        if (hide) (['answer', 'why', 'accepted'] as const).forEach(k => delete one[k]);
        return one as StudentQuizRawQuestion;
      }),
    });
  }

  /** What quiz_fix answers for Demo Mode's sample: the fixes kept on `kept` (its returned record), once, for the
   * questions the view offers to fix.@param view quiz_result's answer (demo)*/
  function demoSend(
    kept: FdRow | null | undefined,
    view: StudentRouteReply | null | undefined,
    body: { fixes?: unknown } | null | undefined,
  ): StudentRouteReply {
    if (!kept || !view || !view.corrections) return { ok: false, error: 'not_fixable' };
    if (view.corrections.sent) return { ok: true, sent_at: kept.fixedAt };
    const open = (view.questions || []).filter(q => q.can_fix).map(q => q.id);
    const list: FdFix[] = Array.isArray(body && body.fixes) ? (body!.fixes as FdFix[]) : [];
    if (!list.length || list.some(f => !f || open.indexOf(f.question_id) < 0))
      return { ok: false, error: 'not_fixable' };
    kept.fixes = list.map(f => ({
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
