// What Preview as a Student needs of a class, as the server would send it to the student's phone (layer/student-page/).
// shared/preview-replies.ts has the phone's own code read and draw it.
import type { Fields } from '../layer/fields.ts';
import { feedbackReply, markupOn } from '../layer/student-page/feedback.ts';
import { pageReply } from '../layer/student-page/page.ts';
import { quizBack, quizStands } from '../layer/student-page/quiz.ts';
import { groupReply, workReply } from '../layer/student-page/work.ts';
import type { PreviewReplies } from '../shared/preview-replies.ts';
import { openPage } from './bulletinPictures.ts';
import { readHandouts } from './handouts.ts';
import { toAssessmentId, toClassId, toPictureId, toStudentId } from './ids.ts';
import { layer } from './parts.ts';
import { questionOf, settingsOf, tryRow } from './quizModel.ts';
import { pictureAddress, pictureDescription } from './quizPictures.ts';
import { answersWaitFor } from './returnWords.ts';
import { sendSoon } from './sending.ts';
import { pagesOf } from './sentWork.ts';
import { markOn } from './separate.ts';
import { returning } from './standing.ts';

const partsNow = () => ({ ...layer(), returns: returning() });
const whose = (cid: string, sid: string) => ({ classId: toClassId(cid), student: toStudentId(sid) });

function page(cid: string, sid: string, learning: boolean): ReturnType<PreviewReplies['page']> {
  const [parts, who] = [partsNow(), whose(cid, sid)];
  const reply = pageReply(parts, who, learning ? 'learning' : undefined);
  const [work, feedback, groups] = [workReply(parts, who), feedbackReply(parts, who), groupReply(parts, who)];
  // A phone calls its one class what it likes. Here it goes by its id.
  const named = reply && { ...reply, course: { ...reply.course, id: cid } };
  return named && work && feedback && groups && { page: named, work, feedback, groups };
}

type StoredFile = Parameters<ReturnType<typeof layer>['files']['open']>[1];
const open = (cid: string, file: StoredFile) => layer().files.open(toClassId(cid), file, 'whole');
/** An address for a stored file, on this device alone. */
async function opened(cid: string, file: StoredFile | undefined) {
  if (!file) return null;
  const url = URL.createObjectURL(await open(cid, file));
  return { url, release: () => URL.revokeObjectURL(url) };
}

function pages(cid: string, sid: string, aid: string): ReturnType<PreviewReplies['pages']> {
  const assessmentId = toAssessmentId(aid);
  const marks = markupOn(partsNow(), whose(cid, sid), assessmentId);
  return pagesOf({ classId: toClassId(cid), studentId: toStudentId(sid), assessmentId }).map(file => ({
    open: () => opened(cid, file),
    marks: (marks.get(file.id) ?? []).map(({ id, put }) => ({ ...put, id })),
  }));
}

/** The oldest first, each with its files that are stored. A file goes by its first page. */
function bulletins(cid: string): ReturnType<PreviewReplies['bulletins']> {
  const files = layer().things.list(toClassId(cid), 'file');
  const isStored = (id: string): boolean => files.some(file => file.id === id && file.arrivedAt !== null);
  const papersOf = ({ files: papers }: Pick<Fields<'bulletin'>, 'files'>) =>
    papers
      .filter(paper => paper.pages.every(isStored))
      .map(({ name, kind, pages: its }) => ({ id: its[0], kind, title: name, page_count: its.length }));
  const posted = layer()
    .bulletins.list(toClassId(cid))
    .filter(({ isPosted }) => isPosted)
    .map(bulletin => ({
      id: bulletin.id,
      kind: bulletin.kind,
      body: bulletin.words,
      link_url: bulletin.link,
      link_title: bulletin.linkTitle,
      pinned: bulletin.isPinned,
      pinned_until: bulletin.pinnedUntil,
      assessment_id: bulletin.work,
      reactions_on: bulletin.reactionsOn,
      posted_at: bulletin.postedAt,
      edited_at: bulletin.editedAt,
      files: papersOf(bulletin),
    }));
  return posted.reverse();
}

async function bulletinPage(cid: string, first: string, at: number) {
  const papers = layer()
    .bulletins.list(toClassId(cid))
    .flatMap(({ files }) => files);
  const id = papers.find(({ pages: its }) => its[0] === first)?.pages[at];
  const url = id ? await openPage(toClassId(cid), id) : null;
  return url ? { url } : null;
}

function handoutIn(cid: string, id: string) {
  const file = layer()
    .things.list(toClassId(cid), 'file')
    .find(each => each.id === id);
  return file?.work
    ? layer()
        .handouts.on(toClassId(cid), file.work)
        .find(each => each.id === id)
    : undefined;
}

function quiz(cid: string, aid: string): ReturnType<PreviewReplies['quiz']> {
  const [classId, id] = [toClassId(cid), toAssessmentId(aid)];
  const work = layer().work.read(classId, id);
  if (!work?.quiz) return null;
  const { questions, passages } = layer().work.questions(classId, id);
  return {
    quiz: { ...settingsOf(work.quiz, work.fixesClosed), add_total: work.quiz.showsTotal },
    questions: questions.map((question, position) => ({ ...questionOf(question), position })),
    passages: passages.map(({ id: key, title, words }) => ({ id: key, title, text: words })),
  };
}

function backOf(cid: string, sid: string, aid: string): ReturnType<PreviewReplies['quizBack']> {
  const cell = { classId: toClassId(cid), studentId: toStudentId(sid), assessmentId: toAssessmentId(aid) };
  const back = quizBack(partsNow(), whose(cid, sid), cell.assessmentId);
  const sent = layer()
    .tries.of(cell.classId, { student: cell.studentId, work: cell.assessmentId })
    .find(({ id }) => id === back?.try);
  if (!back || !sent) return null;
  const counted = { ...tryRow(sent, markOn(cell)), question_order: sent.asked };
  return { counted, marked: back.marked, notes: { ...back.notes } };
}

export const replies: PreviewReplies = {
  page,
  student: (cid, sid) =>
    layer()
      .students.list(toClassId(cid))
      .find(({ id }) => id === sid) ?? null,
  isPaused: (cid, sid) => layer().things.read(toClassId(cid), 'student', toStudentId(sid))?.pagePaused === true,
  bulletins,
  bulletinPage,
  handouts: (cid, piece) =>
    readHandouts(toClassId(cid), toAssessmentId(piece))
      .filter(({ isUploading }) => !isUploading)
      .map(({ key, kind, title, pages: count }) => ({ id: key, kind, title, pageCount: count })),
  handoutPage: (cid, handout, at) => opened(cid, handoutIn(cid, handout)?.pages[at]),
  async handoutFile(cid, handout) {
    const file = handoutIn(cid, handout);
    return file ? { blob: await open(cid, file) } : null;
  },
  pages,
  quiz,
  quizBack: backOf,
  async quizPicture(cid, picture) {
    const [classId, id] = [toClassId(cid), toPictureId(picture)];
    const url = await pictureAddress(classId, null, id);
    return url ? { url, description: pictureDescription(classId, id) ?? '' } : null;
  },
  quizStands: (cid, sid, aid) => quizStands(partsNow(), whose(cid, sid), toAssessmentId(aid)),
  isStillWritten: (cid, sid, aid) => answersWaitFor(toClassId(cid), toAssessmentId(aid)).some(id => id !== sid),
  look: cid => sendSoon(toClassId(cid)),
};
