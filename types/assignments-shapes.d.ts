// Shapes for the Assignments pieces that PageAssignments hands handles to: teacher/assign-returns.ts,
// assign-past.js, assign-form-work.js and assign-rubric-grading.js, written so those files pass
// `tsc --strict`. The data getters are untyped, so the files cast what they read to these at the call
// site. Types only; no running code reads this.

/** What GraderWork.returnArea says of the row under a grade (shared/grader.ts). */
interface AssignReturnArea {
  kind: string;
  returnedAt?: string | null;
  given?: { returnedAt?: string | null } | null;
  revise?: boolean;
  revision?: GraderRevision | null;
}
