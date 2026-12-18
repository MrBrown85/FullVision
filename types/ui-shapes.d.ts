// Shapes for the shared UI file (teacher/ui.ts), the Reports page, the phone shell and the
// grader, written so those files pass `tsc --strict`. Types only; no running code reads this.

/** What queueSessionExpiredRetry takes (teacher/ui.ts): a retry to run once the teacher signs in again. */
interface UiSessionRetryOpts {
  key?: string;
  retry?: () => unknown;
  getDraftText?: () => string;
  email?: string;
}

/** A tab on the Reports bar (teacher/page-reports.ts, TABS). Only `id`, `label`, `title`, `show` and `render` are on every tab. */
interface ReportsTab {
  id?: string;
  label?: string;
  title?: string;
  hidden?: boolean;
  show?: (on: boolean) => void;
  render: (cid: string, output: HTMLElement, keep?: boolean) => void;
  teardown?: () => void;
  address?: () => string;
  longForm?: () => { kind: string; getDraftText: () => string };
  printButton?: boolean;
  print?: () => void;
  key?: (e: KeyboardEvent) => void;
  resize?: () => void;
  pickStudent?: (sid: string) => void;
}

/** The class fit the Reports page keeps (what ReportOne's layout measured): one entry per student, by id. */
interface ReportsFitSummary {
  continued: string[];
  over?: string[];
  noComment: string[];
  noAttendance: string[];
  perStudent: Record<
    string,
    {
      sheets: number;
      used: number;
      html?: string;
      name?: string;
      noComment?: boolean;
      noAttendance?: boolean;
      reason?: string;
      badge?: string;
    }
  >;
}

/** An issued copy of the progress reports (ReportIssues.load), as the page paints it. */
interface ReportsIssueRec {
  id: string;
  termLabel: string;
  students: { sid: string; name?: string; html?: string }[];
  paper?: string;
  cid?: string;
}

/** A reporting term as the Reports page reads it: calc.js ReportTerm with its two dates, which the page always has. */
interface ReportsTermRow {
  ordinal: number;
  label?: string;
  starts_on: string;
  ends_on: string;
}

/** A screen open on a phone tab, as the shell writes it to data-restore and puts it back (teacher-mobile/shell.ts). */
interface PhoneScreenDesc {
  kind: string;
  sid?: string | null;
  aid?: string | null;
  ids?: string[];
  only?: string;
  student?: string;
  aids?: string[];
  kinds?: string[];
}

/** One screen pushed on a phone tab, with what screen-keep.js kept of it. */
interface PhonePushedScreen {
  desc: PhoneScreenDesc;
  keep?: ReturnType<typeof MScreenKeep.capture> | null;
}

/** What the phone shell remembers of a tab it left. */
interface PhoneTabState {
  cardIndex?: number;
  keep?: ReturnType<typeof MScreenKeep.capture> | null;
  pushed: PhonePushedScreen[];
  gradeReturnSid: string | null;
}

/** A level a quiz result suggests for one competency (shared/grader.ts, the confirm plan). */
interface QuizConfirmLevel {
  tagId: string;
  level: number;
  mod?: number;
  suggested?: number | null;
}

/** A quiz try's marking as it is stored: each question's result ('waiting' while it needs the teacher). */
type QuizMarkedAttempt = QzMarked;

/** One student's row of what the teacher is confirming from a quiz (shared/grader.ts quizConfirmPlan). */
interface QuizConfirmRow {
  sid: string;
  attemptId?: string | null;
  marked?: QuizMarkedAttempt | null;
  prior?: { attempt_id?: string; marked?: QuizMarkedAttempt | null } | null;
  levels?: QuizConfirmLevel[];
  points?: number | null;
  outOf?: number | null;
  waiting?: number;
}

/** What a quiz cell is wanted to hold, and what the quiz suggested for it. */
interface QuizWant {
  level?: number;
  score?: number | null;
  mod?: number;
  sugg?: number | null;
  suggOutOf?: number;
  outOf?: number | null;
}

/** One cell a Confirm writes. */
interface QuizPlanCell {
  sid: string;
  key: string;
  level?: number;
  mod?: number;
  points?: number;
  want: QuizWant;
  replaces?: QuizWant | null;
}

/** The marking of one counted try, stored when a Confirm runs. */
interface QuizPlanMark {
  sid: string;
  always: boolean;
  mark: { attempt_id: string; marked: QuizMarkedAttempt | undefined };
  undo: { attempt_id: string; marked: QuizMarkedAttempt | null | undefined };
}

/** What quizConfirmPlan works out. */
interface QuizPlan {
  aid: string;
  points: boolean;
  cells: QuizPlanCell[];
  students: number;
  kept: number;
  locked: number;
  waiting: number;
  replaced: number;
  marks: QuizPlanMark[];
  ask?: { title: string; message: string; button: string; none?: boolean };
}

/** What confirmQuiz answers, for undoConfirmQuiz. */
interface QuizDone {
  set: number;
  replaced: number;
  before: Record<string, FvScoreEntry[]>;
  after: Record<string, FvScoreEntry[]> | null;
  record: Record<string, QuizWant>;
  undoMarks: QuizPlanMark['undo'][];
  /** What the quiz's card adds after a Confirm or an Update (teacher/quiz-card-undo.ts, quiz-card-update.ts). */
  drafts?: string[];
  word?: string;
  said?: string;
}
