// What shared/grader.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var Grader: typeof import('../../../shared/grader.ts').Grader;

/** What GraderWork.workCounts says of one piece's work (shared/grader.ts). */
interface GraderWorkCounts {
  tograde: number;
  toreturn: number;
  returned: number;
  notin: number;
  all: number;
  groups: number;
  revised: number;
  oldest: string | null;
  ids: Record<string, string[]>;
}

/** The counts the grader's Show menu reads: students per state. */
type GraderShowCounts = Pick<GraderWorkCounts, 'tograde' | 'toreturn' | 'returned' | 'notin' | 'all'>;

/** What GraderWork.classWorkCounts says of a class's work (shared/grader.ts). */
interface GraderClassWorkCounts {
  tograde: number;
  toreturn: number;
  notin: number;
  groups: number;
  revised: number;
  oldest: string | null;
  pieces: { aid: string; tograde: number; toreturn: number; notin: number }[];
}

declare var GraderWork: {
  workShown(cid: string, a: unknown): boolean;
  draftsIn(cid: string, aid: string, shownIds: string[]): string[];
  workOnInClass(cid: string): boolean;
  workCounts(cid: string, aid: string, shownIds?: string[]): GraderWorkCounts;
  workShownInClass(cid: string): boolean;
  draftsReturned(cid: string, aid: string, studentIds: string[]): string[];
  // Called by the Assignments pieces (teacher/assign-*.js).
  deleteWork(cid: string, sid: string, aid: string): Promise<unknown>;
  returnArea(
    cid: string,
    a: FvAssessment | null | undefined,
    sid: string,
    ids: string[],
    opts?: { revisions?: boolean; marks?: boolean },
  ): AssignReturnArea | null;
  revisionsOnInClass(cid: string): boolean;
  samePhotoAs(cid: string, aid: string, sid: string, studentIds?: string[]): string[];
  setToFromPaper(cid: string, aid: string, sid: string, level: number): { set: number; paper: Promise<unknown> };
  unsubmitAsk(
    a: FvAssessment | null | undefined,
    st: FvStudent,
    sub: { files?: unknown[]; links?: unknown[] } | null | undefined,
  ): { title: string; message: string; danger: boolean };
  workInIds(cid: string, aid: string, studentIds: string[]): string[];
  workOn(cid: string, a: FvAssessment | null | undefined): boolean;
  workStateOf(cid: string, aid: string, sid: string): 'returned' | 'tograde' | 'toreturn' | 'notin' | null;
  revisionStateOf(cid: string, sid: string, aid: string): string | null;
  classWorkCounts(cid: string, studentIds?: string[], aids?: string[]): GraderClassWorkCounts;
  returnedThisWeek(cid: string, today?: string): number;
  heldForRevision(cid: string, sid: string, aid: string): boolean;
  quizConfirmPlan(cid: string, aid: string, rows: QuizConfirmRow[]): QuizPlan;
};
interface Window {
  GraderWork?: typeof GraderWork;
}
