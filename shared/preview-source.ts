// @ts-check
/* preview-source.ts: what Preview as a Student (shared/preview-student.ts) asks of a class. data-api/previewReplies.ts answers
   it through shared/preview-replies.ts. */
import type { QuizTryOrder } from './quiz-try-rules.ts';

export interface PvOpened {
  url?: string | null;
  release?: () => void;
}
export interface PvHandout {
  id: string;
  kind: string;
  title: string;
  pageCount?: number | null;
}
/** A bulletin as s/bulletins-view.ts draws it, before it is marked seen. */
export type PvBulletin = Record<string, unknown> & { id: string; files: { id: string; page_count?: number | null }[] };
/** The quiz and its questions, with their keys: the teacher's own. */
export type PvQuiz = QuizReply;
/** The try a returned grade is of, and how it was marked. */
export interface PvBack {
  counted: {
    question_order?: (QuizTryOrder & { questions?: string[] }) | null;
    answers?: { question_id: string; answer: unknown; given_points?: number | null }[];
  };
  marked?: {
    earned: number;
    possible: number;
    questions?: Record<string, { result?: string; level?: unknown }>;
  } | null;
  notes: Record<string, string>;
}

export interface PreviewSource {
  /** Their page. Not ready while the class is still coming. `learning`: My Learning, as if the class showed it. */
  built(cid: string, sid: string, opts: { learning: boolean }): SvFromCache;
  student(cid: string, sid: string): FvStudent | undefined;
  /** This student's page is paused. */
  isPaused(cid: string, sid: string): boolean;
  /** Those students are sent, the oldest first. Null: the class has none to show. */
  bulletins(cid: string): PvBulletin[] | null;
  bulletinPage(cid: string, file: string, page: number): Promise<PvOpened | null>;
  handouts(cid: string, piece: string): PvHandout[];
  handoutPage(cid: string, handout: string, page: number): Promise<PvOpened | null>;
  handoutFile(cid: string, handout: string): Promise<{ blob: Blob } | null>;
  /** The pages handed in on a piece, in order, each with the marks the student was given on it. */
  pages(cid: string, sid: string, aid: string): { open: () => Promise<PvOpened | null>; marks: unknown }[];
  /** Null: the piece has no quiz a student could start. */
  quiz(cid: string, aid: string): PvQuiz | null;
  /** Null: nothing of a try is back. */
  quizBack(cid: string, sid: string, aid: string): PvBack | null;
  /** Whether they may still answer it. Null: not known yet. */
  quizTurn(cid: string, sid: string, aid: string, view: SvView): { hasOpenTry: boolean; mayAnswer: boolean } | null;
  /** The days `quiz-list` says of a student who writes it later. */
  quizDays(cid: string, aid: string, sid: string): { writes_on: string | null; opens_on: string | null };
  /** What came back, with no word of right or wrong while a classmate has still to write it. */
  quizHeld(cid: string, aid: string, sid: string, back: StudentRouteReply): StudentRouteReply;
  /** Corrections: what can still be put right. */
  quizFixes(cid: string, aid: string, given: PvBack, back: StudentRouteReply): StudentRouteReply;
  /** Asks for what isn't here yet, and says each time some came. */
  read(cid: string, sid: string, came: () => void): void;
}

const _given: { source: PreviewSource | null } = { source: null };
export function givePreviewSource(source: PreviewSource): void {
  _given.source = source;
}
export function previewSource(): PreviewSource {
  if (!_given.source) throw new Error('No class was given to the preview.');
  return _given.source;
}

/** The passage a question is asked about, as a student's page is sent one. */
export function passageOf(quiz: QuizReply | null, { passage_id }: { passage_id?: string | null }) {
  const passage = passage_id && quiz?.passages?.find(({ id }) => id === passage_id);
  return passage ? { id: passage.id, title: passage.title, text: passage.text } : null;
}
