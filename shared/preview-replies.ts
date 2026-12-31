// @ts-check
/* preview-replies.ts: Preview as a Student from the replies a student's phone gets (data-api/previewReplies.ts writes them from
   the new data layer). They are read and drawn by the code the phone runs, so the two can't differ. */
import './preview-page.ts'; // the page's own files, in the order they need
import './student-grades.ts';
import { givePreviewSource } from './preview-source.ts';
import type { PreviewSource, PvBack, PvHandout, PvOpened } from './preview-source.ts';
import { StudentView } from './student-view.ts';
import { StudentQuizFixDemo } from '../s/quiz-fix-demo.ts';
import { StudentQuizLater } from '../s/quiz-later.ts';
import { StudentQuizPicture } from '../s/quiz-picture.ts';
import { StudentData } from '../s/student-data.ts';

type Reply = Readonly<Record<string, unknown>>;
type Rows = readonly Reply[];

/** What a class has of one student's page. */
export interface PreviewReplies {
  /** The `page`, `work`, `feedback` and `group_work` replies. Null: the class or the student isn't here. */
  page(cid: string, sid: string, learning: boolean): Record<'page' | 'work' | 'feedback' | 'groups', Reply> | null;
  student(cid: string, sid: string): { firstName: string; lastName: string; preferred: string } | null;
  isPaused(cid: string, sid: string): boolean;
  /** As the `bulletins` reply lists them. */
  bulletins(cid: string): readonly (Reply & { id: string })[];
  bulletinPage(cid: string, file: string, page: number): Promise<PvOpened | null>;
  handouts(cid: string, piece: string): readonly PvHandout[];
  handoutPage(cid: string, handout: string, page: number): Promise<PvOpened | null>;
  handoutFile(cid: string, handout: string): Promise<{ blob: Blob } | null>;
  /** The marks as they are drawn. None: no marks. */
  pages(cid: string, sid: string, aid: string): readonly { open: () => Promise<PvOpened | null>; marks: Rows }[];
  quiz(cid: string, aid: string): { quiz: Reply; questions: Rows; passages: Rows } | null;
  quizBack(
    cid: string,
    sid: string,
    aid: string,
  ): { counted: Reply; marked: Reply; notes: Record<string, string> } | null;
  quizStands(
    cid: string,
    sid: string,
    aid: string,
  ): { writesOn: string | null; opensOn: string | null; hasOpenTry: boolean; mayAnswer: boolean } | null;
  quizPicture(cid: string, picture: string): Promise<{ url: string; description: string } | null>;
  /** Whether a classmate has still to write it. */
  isStillWritten(cid: string, sid: string, aid: string): boolean;
  look(cid: string): void;
}

function sourceOf(from: PreviewReplies): PreviewSource {
  let open = '';
  StudentQuizPicture.setSource(id => from.quizPicture(open, id));
  const quiz = (cid: string, aid: string) => from.quiz(cid, aid) as unknown as ReturnType<PreviewSource['quiz']>;
  return {
    built(cid, sid, opts) {
      open = cid;
      const all = from.page(cid, sid, opts.learning);
      if (!all) return { ready: false } as SvFromCache;
      // As one who has opened none of it yet, and so with no word of what they have seen.
      const page = StudentView.unopened(all.page as unknown as SvReplyPage) as SvReplyPage;
      // A phone has the few words of the comment bank its page brings. Here the bank itself is open.
      const bank = window.CommentBank;
      const read = StudentData.fromServer(page as unknown as Parameters<typeof StudentData.fromServer>[0]);
      StudentData.use(read);
      window.CommentBank = bank;
      const view = StudentView.fromPage(page, read as unknown as SvStudentPage, all.work, all.feedback, all.groups);
      return { ready: true, reply: page, feedback: all.feedback, work: all.work, view };
    },
    student: (cid, sid) => {
      const student = from.student(cid, sid);
      return student ? ({ id: sid, ...student } as FvStudent) : undefined;
    },
    isPaused: from.isPaused,
    bulletins: cid => from.bulletins(cid) as unknown as ReturnType<PreviewSource['bulletins']>,
    bulletinPage: from.bulletinPage,
    handouts: (cid, piece) => [...from.handouts(cid, piece)],
    handoutPage: from.handoutPage,
    handoutFile: from.handoutFile,
    pages: (cid, sid, aid) =>
      from.pages(cid, sid, aid).map(({ open, marks }) => ({ open, marks: marks.length ? { v: 1, marks } : null })),
    quiz,
    quizBack: (cid, sid, aid) => from.quizBack(cid, sid, aid) as unknown as PvBack | null,
    quizTurn: from.quizStands,
    quizDays(cid, aid, sid) {
      const stands = from.quizStands(cid, sid, aid);
      return { writes_on: stands ? stands.writesOn : null, opens_on: stands ? stands.opensOn : null };
    },
    quizHeld: (cid, aid, sid, back) => StudentQuizLater.demo(back, from.isStillWritten(cid, sid, aid)),
    quizFixes(cid, aid, given, back) {
      const held = quiz(cid, aid);
      return held ? StudentQuizFixDemo.demo(back, held.quiz, given.counted, held.questions) : back;
    },
    // It all comes with the class, and the page is drawn again when it does.
    read: from.look,
  };
}

/** From now on the preview is drawn from these. */
export const previewFrom = (replies: PreviewReplies): void => givePreviewSource(sourceOf(replies));
