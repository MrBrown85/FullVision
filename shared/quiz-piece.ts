// @ts-check
/* quiz-piece.js — what the class bundle says of a quiz piece (migrations/2026120507_quiz_bundle_dropped.sql), so the
   Gradebook, Reports and the phone have it without reading a quiz.

   - quizDroppedPoints: what the piece's questions dropped for everyone are worth. calc.js's pieceTotal takes it off
     the piece's total for everyone (decision 8 of docs/decisions/2026-12-05-quiz-grading-math.md): 13 less 1 is 12.
     shared/data-class-bundle.js puts the bundle's on the piece; keepDropped keeps it in step with the quiz as this
     page holds it (a read, a drop or a put back here, and every read in Demo Mode, which has no bundle).
   - quizAssessing: the students with a Text answer still to assess, whom no Return gives a grade (assessing, leftOut);
     keepAssessing keeps it in step with this page's own reading of the quiz (GraderQuiz.work).
   - quizLater: Writes Later (2026120801), { student id: 'YYYY-MM-DD' }, the day each writes it; {} when none, absent
     from a bundle before 2026120801. shared/data-quiz-later.js reads and sets it. */
import { droppedPoints } from '../layer/grades/quiz.ts';
import type { Asked } from '../layer/grades/quiz-key.ts';

/** What a quiz's questions dropped for everyone are worth. */
function droppedFrom(questions: (CalcQuizQuestion | null | undefined)[] | null | undefined): number {
  const asked = (questions || []).flatMap(q =>
    q && !q.archived_at ? [{ ...q, forEveryone: q.for_everyone, points: Number(q.points) || 0 }] : [],
  );
  return droppedPoints(asked as unknown as Asked[]);
}

export const QuizPiece = (function () {
  'use strict';

  /** Whether quizzes count in To Grade on this device: the quizCard and quizzes build switches. */
  function on() {
    const flags = window.BuildFlags;
    return !!flags && flags.on('quizCard') && flags.on('quizzes');
  }

  /**
   * The bundle's two keys for one piece, students by their place in its roster, as quizDroppedPoints and
   * quizAssessing (shared/data-class-bundle.js), each only when it has one: a piece with none, or a bundle from
   * before 2026120507, keeps the shape it had.
   * @param gb the bundle's gradebook @param raw one of its assessments
   */
  function fromBundle(gb: B20BundleGradebook, raw: B20BundleAssessment) {
    const roster = (gb && gb.students) || [];
    const ids = (raw.quiz_assessing || []).map((ix: number) => roster[ix] && roster[ix].enrollment_id);
    const out: { quizDroppedPoints?: number; quizAssessing?: string[]; quizLater?: Record<string, string> } = {};
    if (Number(raw.quiz_dropped_points) > 0) out.quizDroppedPoints = Number(raw.quiz_dropped_points);
    if (ids.filter(Boolean).length) out.quizAssessing = ids.filter(Boolean);
    if ('quiz_later' in raw) {
      const later: Record<string, string> = {};
      (raw.quiz_later || []).forEach((x: [number, string]) => {
        const e = roster[x[0]] && roster[x[0]].enrollment_id;
        if (e && typeof x[1] === 'string') later[e] = x[1].slice(0, 10);
      });
      out.quizLater = later;
    }
    return out;
  }

  /**
   * The piece's quizDroppedPoints from a quiz as list_quiz answers it (none when the piece has no quiz), saved with
   * the class's pieces on this device when it changed. Nothing is sent: the server works out its own. Returns the
   * reply, so a read can pass through it.
   **/
  function keepDropped<R extends { quiz?: unknown; questions?: CalcQuizQuestion[] } | null | undefined>(
    cid: string,
    aid: string,
    reply: R,
  ): R {
    if (!cid || !aid || !reply) return reply;
    const list = getAssessments(cid) || [];
    const a = list.find((x: FvAssessment | null) => x && x.id === aid);
    const n = reply.quiz ? droppedFrom(reply.questions) : 0;
    if (a && (Number(a.quizDroppedPoints) || 0) !== n) {
      a.quizDroppedPoints = n;
      _persistLoadedField(cid, 'assessments', list);
    }
    return reply;
  }

  /**
   * The piece's quizAssessing from this page's own reading of the quiz (GraderQuiz.work), saved with the class's
   * pieces when it changed, so a page that reads no quiz has it too: the phone in Demo Mode, which has no bundle.
   **/
  function keepAssessing(cid: string, aid: string, who: Record<string, boolean>) {
    const list = getAssessments(cid) || [];
    const a = list.find((x: FvAssessment | null) => x && x.id === aid);
    const ids = Object.keys(who || {}).sort();
    if (!a || (a.quizAssessing || []).slice().sort().join() === ids.join()) return;
    if (ids.length) a.quizAssessing = ids;
    else delete a.quizAssessing;
    _persistLoadedField(cid, 'assessments', list);
  }

  /**
   * Who has a quiz answer still to assess, { sid: true }: this page's own reading of the quiz when it has read it
   * (GraderQuiz.work), else the class bundle's. None with the build switches off.
   **/
  function assessing(cid: string, aid: string): Record<string, boolean> {
    if (!on()) return {};
    const read = window.GraderQuiz ? GraderQuiz.work(cid, aid) : null;
    if (read) return read.assessing;
    const out: Record<string, boolean> = {};
    const a = (getAssessments(cid) || []).find((x: FvAssessment | null) => x && x.id === aid);
    ((a && a.quizAssessing) || []).forEach((sid: string) => (out[sid] = true));
    return out;
  }

  /**
   * What a Return of `sids` says of the drafts it leaves out because an answer waits to be assessed: " Not returned:
   * Fatima and Mateo, with an answer still to assess.", or ''. The Assignments page, the Gradebook and the phone. With
   * Writes Later (quiz slice H2) it also says whom the answers wait for: " Answers wait for Ethan."
   **/
  function leftOut(cid: string, aid: string, sids: string[]) {
    const waits = assessing(cid, aid);
    const names = GradeState.draftNames(
      cid,
      GradeState.draftsIn(cid, aid, sids).filter((sid: string) => waits[sid]),
    );
    const later = window.QuizLater && QuizLater.on(cid) ? GradeState.draftNames(cid, QuizLater.waiting(cid, aid)) : [];
    return (
      (names.length ? ' Not returned: ' + _and(names) + ', with an answer still to assess.' : '') +
      (later.length ? ' Answers wait for ' + _and(later) + '.' : '')
    );
  }

  /** "Fatima, Mateo and Ines".*/
  function _and(names: string[]) {
    return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  }

  return { on, fromBundle, keepDropped, keepAssessing, assessing, leftOut };
})();

window.QuizPiece = QuizPiece; // bridge until the classic files that read it import it
