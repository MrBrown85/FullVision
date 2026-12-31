// @ts-check
/* preview-today.ts: what the old data layer has for Preview as a Student (PreviewSource, shared/preview-source.ts). The
   page is shared/student-view-today.ts's, from the teacher's cache: returned grades only. What opens the preview over
   that data layer imports it (data-api/preview.ts), so the live app doesn't. */
import { _quizCopies } from './data-quiz-copy.ts';
import { quizLaterHold, quizLaterItem } from './data-quiz-later.ts';
import type { PreviewSource, PvBack, PvBulletin, PvOpened } from './preview-source.ts';
import { quizTurn } from './preview-quiz-turn.ts';
import type { StudentViewToday } from './student-view-today.ts';

const fromCache = (...of: Parameters<typeof StudentViewToday.fromCache>): SvFromCache =>
  (window.StudentView as typeof StudentViewToday).fromCache(...of);
const none = () => Promise.resolve(null);

function bulletinsOn(cid: string) {
  if (typeof BuildFlags === 'undefined' || !BuildFlags.on('bulletins') || typeof getBulletins !== 'function')
    return false;
  return typeof bulletinsOffered === 'function' && !!bulletinsOffered(cid);
}

/** Posted, and shown to students: the oldest first, each with its files that are stored. */
function bulletins(cid: string): PvBulletin[] | null {
  if (!bulletinsOn(cid)) return null;
  return (getBulletins(cid) || [])
    .filter(b => b && b.visible && b.posted_at && !isNaN(Date.parse(b.posted_at)))
    .sort((a, b) => Date.parse(a.posted_at as string) - Date.parse(b.posted_at as string) || (a.id < b.id ? -1 : 1))
    .map(b => ({
      id: b.id,
      kind: b.kind,
      body: b.body,
      link_url: b.link_url,
      link_title: b.link_title,
      pinned: b.pinned,
      pinned_until: b.pinned_until,
      assessment_id: b.assessment_id,
      reactions_on: b.reactions_on,
      posted_at: b.posted_at,
      edited_at: b.edited_at,
      files: (b.files || [])
        .filter(f => f.status === 'ready')
        .map(f => ({ id: f.id, kind: f.kind, title: f.title, page_count: f.page_count })),
    }));
}

/* getBulletinPage, the teacher's own reader: Demo Mode's pictures, or a signed link. */
function bulletinPage(cid: string, fid: string, i: number): Promise<PvOpened | null> {
  const files = (typeof getBulletins === 'function' ? getBulletins(cid) : []).flatMap(b => b.files || []);
  const file = files.filter(f => f.id === fid).pop();
  return file && typeof getBulletinPage === 'function' ? Promise.resolve(getBulletinPage(cid, file, i)) : none();
}

/* The newest work handed in, sent by the student or added by the teacher, in page order (on a One per Group piece each
   member's newest work in turn, as group-links gives the student's page), each page with the marks the student was given
   on it (getStudentMarkup: the given copy only, none while the piece hides its Mark Up or Missing or Excused is on it). */
function pages(cid: string, sid: string, aid: string) {
  const group = typeof getStudentWorkGroup === 'function' ? getStudentWorkGroup(cid, sid, aid) : null;
  const own = () => (typeof getStudentSubmission === 'function' ? [getStudentSubmission(cid, sid, aid)] : []);
  const subs = group && typeof getGroupSubmissions === 'function' ? getGroupSubmissions(cid, sid, aid) : own();
  const files = (subs || []).flatMap((sub: FvWorkSubmission | null) =>
    !sub || sub.on_paper
      ? []
      : (sub.files || [])
          .filter(Boolean)
          .sort((x: FvWorkFile, y: FvWorkFile) => (Number(x.page) || 0) - (Number(y.page) || 0)),
  );
  const given = typeof getStudentMarkup === 'function' ? getStudentMarkup(cid, sid, aid) : null;
  const byFile: Record<string, unknown> = {};
  ((given && given.ok && given.files) || []).forEach(f => {
    if (f && f.file_id) byFile[f.file_id] = f.marks || null;
  });
  return files.map((f: FvWorkFile) => ({
    open: () =>
      typeof openStudentWorkPage === 'function' ? Promise.resolve(openStudentWorkPage(cid, f, 'page')) : none(),
    marks: byFile[f.id as string] || null,
  }));
}

/* With the quizzes switch on, the teacher's own quiz. */
function quiz(cid: string, aid: string) {
  if (typeof BuildFlags === 'undefined' || !BuildFlags.on('quizzes') || typeof getQuiz !== 'function') return null;
  return typeof quizzesOffered === 'function' && quizzesOffered(cid) ? getQuiz(cid, aid) : null;
}

/* The try of the copy the student is given: the returned copy while a draft waits, else the grade as it is. */
function quizBack(cid: string, sid: string, aid: string): PvBack | null {
  const tries = typeof getQuizTries === 'function' ? getQuizTries(cid, aid) : null;
  const mine = ((tries && tries.students) || []).filter((s: { enrollment_id: string }) => s.enrollment_id === sid)[0];
  const row = typeof getGradeReturn === 'function' ? getGradeReturn(cid, sid, aid) : null;
  if (!mine || !row || !row.returned_at) return null;
  const given = row.is_draft ? (row.returned_copy || {}).quiz : ((_quizCopies(cid, aid) || {})[sid] || {}).quiz;
  const counted = given
    ? (mine.tries || []).filter((t: { attempt_id: string }) => t.attempt_id === given.try)[0]
    : null;
  return counted ? { counted, marked: given.marked, notes: given.notes || {} } : null;
}

const handouts = (cid: string, piece: string) =>
  typeof getAssessmentResources === 'function' ? getAssessmentResources(cid, piece, { ready: true }) : [];

/* Signed in, the class's quizzes are read (the teacher's own read) so the pieces that are quizzes show Start the Quiz;
   a returned one also needs the tries the teacher confirmed. Demo Mode has them on the device already. */
async function readQuizzes(cid: string, sid: string) {
  if (typeof BuildFlags === 'undefined' || !BuildFlags.on('quizzes') || typeof probeQuizzes !== 'function')
    return false;
  const built = (await probeQuizzes(cid)) ? fromCache(cid, sid, {}) : null;
  if (!built || !built.ready) return false;
  const work = built.view.work || [];
  const kinds = ['due', 'missing', 'back'];
  await Promise.all(work.filter(p => kinds.includes(p.kind) && !getQuiz(cid, p.id)).map(p => loadQuiz(cid, p.id)));
  const hasQuiz = (p: SvPiece) => !!(getQuiz(cid, p.id) || {}).quiz;
  if (typeof loadQuizTries === 'function') {
    const backs = work.filter(p => p.kind === 'back' && hasQuiz(p) && !getQuizTries(cid, p.id));
    await Promise.all(backs.map(p => loadQuizTries(cid, p.id)));
  }
  return true;
}

function read(cid: string, sid: string, came: () => void) {
  if (typeof BuildFlags !== 'undefined' && BuildFlags.on('bulletins') && typeof refreshBulletins === 'function')
    Promise.resolve(refreshBulletins(cid)).then(came);
  readQuizzes(cid, sid).then(
    is => is && came(),
    () => undefined, // the pieces stay as they were
  );
}

export const PreviewToday: PreviewSource = {
  built: fromCache,
  student: (cid, sid) => (getStudents(cid) || []).find((s: FvStudent) => s && s.id === sid),
  isPaused(cid, sid) {
    const own = typeof getStudentPageOptions === 'function' ? getStudentPageOptions(cid)[sid] : null;
    return !!(own && own.paused_at);
  },
  bulletins,
  bulletinPage,
  handouts,
  // This device's photo queue in Demo Mode, a signed link otherwise.
  handoutPage: (cid, rid, i) =>
    typeof openAssessmentHandoutPage === 'function' ? Promise.resolve(openAssessmentHandoutPage(cid, rid, i)) : none(),
  handoutFile: (cid, rid) =>
    typeof openAssessmentHandoutFile === 'function' ? Promise.resolve(openAssessmentHandoutFile(cid, rid)) : none(),
  pages,
  quiz,
  quizBack,
  quizTurn,
  quizDays: quizLaterItem,
  quizHeld: quizLaterHold,
  quizFixes: (cid, aid, given, back) => {
    const held = getQuiz(cid, aid);
    return window.StudentQuizFixDemo && held
      ? window.StudentQuizFixDemo.demo(back, held.quiz, given.counted, held.questions)
      : back;
  },
  read,
};
