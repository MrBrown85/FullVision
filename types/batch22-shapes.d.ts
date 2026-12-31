// Shapes for teacher-mobile/sweep.ts, split-scan.ts and add-work.ts, s/assignments.ts and s/reflect.ts. Types only:
// nothing here runs.

/** Options for MSweep.refresh. */
interface SweepRefreshOpts {
  scroll?: boolean;
  focusText?: boolean;
}

/** Options for MSweep.render. */
interface SweepRenderOpts {
  keep?: boolean;
}

/** A set of student ids, true for each member. */
type SweepIdMap = Record<string, boolean>;

/* ── The Assignments screen of the student page (s/assignments.ts) ── */

/** What s/assignments.ts, s/quiz.ts and s/bulletins.ts add to StudentPage that the page asks for by name. */
interface StudentPageExtras {
  quizMarks: (view: SvView, state: StudentPageState) => void;
  quizWaiting: () => number;
  bulletinsOf: (state: StudentPageState) => unknown;
  bulletinNews: (state: StudentPageState) => Record<string, number> | null;
  iconCountView: (state: StudentPageState) => { on: boolean; busy: boolean; line: string } | null;
}

/** The page state as the Assignments screen reads it: what s/student.ts's typedef lists, and the bulletin and class-hold fields s/app.ts adds. */
type AssignmentsUiState = StudentPageState & { classHold?: string; bulletinFile?: string; bulletinPage?: number };

/* ── Reflect on Feedback (s/reflect.ts) ── */

/** The reflection open on screen: the piece, the student, the step and what has been typed. */
interface RflState {
  id: string;
  student: string;
  step: string;
  sense: string;
  plan: string;
  went: string;
  question: string;
  follow: string;
  asking: boolean;
  busy: boolean;
  message: string;
}
