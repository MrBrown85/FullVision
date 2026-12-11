// What shared/grader.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var Grader: typeof import('../../../shared/grader.js').Grader;

declare var GraderWork: {
  workShown(cid: string, a: unknown): boolean;
  draftsIn(cid: string, aid: string, shownIds: unknown): any[];
  workOnInClass(cid: string): boolean;
  workCounts(cid: string, aid: string, shownIds?: unknown): any;
  workShownInClass(cid: string): boolean;
  draftsReturned(...args: any[]): any;
  // Called by the Assignments pieces (teacher/assign-*.js).
  deleteWork(...args: any[]): any;
  returnArea(...args: any[]): any;
  revisionsOnInClass(...args: any[]): any;
  samePhotoAs(...args: any[]): any;
  setToFromPaper(...args: any[]): any;
  unsubmitAsk(...args: any[]): any;
  workInIds(...args: any[]): any;
  workOn(...args: any[]): any;
  workStateOf(...args: any[]): any;
  revisionStateOf(...args: any[]): any;
  classWorkCounts(...args: any[]): any;
  returnedThisWeek(...args: any[]): any;
  heldForRevision(...args: any[]): any;
  quizConfirmPlan(...args: any[]): any;
};
interface Window {
  GraderWork?: typeof GraderWork;
}
