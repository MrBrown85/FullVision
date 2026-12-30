// Shapes for the grader's work pane and parts (teacher/assign-grader-work.ts, assign-grader-parts.js)
// and the DIBELS grading on the Assignments page (teacher/assign-dibels.ts), written so those files
// pass `tsc --strict`. The data getters (getStudentSubmission, getScores and the rest) are untyped, so
// the files cast what they read to these at the call site. Types only; no running code reads this.

/** One page of a student's work as the grader shows it: a work file that always has its id. */
interface GraderWorkFile extends FvWorkFile {
  id: string;
}

/** What the work pane shows for one student: their own send, or a group's as one answer (assign-grader-work.js _workSubOf). */
interface GraderWorkSub extends FvWorkSubmission {
  files?: GraderWorkFile[];
  /** True on a One per Group piece: the group's work, whoever sent it. */
  group?: boolean;
  /** The group member who sent it. */
  sender?: string | null;
  /** Each member's own send: writing and a kept file are read, and commented on, as the one who sent them. */
  parts?: FvWorkSubmission[];
  noteBy?: string | null;
  /** The student's own send, beside the group's. */
  own?: FvWorkSubmission | null;
}

/** A revision request on one student's piece (assign-revisions.js). */
interface GraderRevision {
  state?: string;
  revision_submission_id?: string | null;
  revision_sent_at?: string | null;
  first_submission_id?: string | null;
  first_returned_at?: string | null;
  revise_by?: string | null;
  id?: string;
  first_grade?: Record<string, any> | null; // any: a grade copy; GsCopy needs a value-nullable GsPart that teacher/assign-revisions.ts _revisionLevelRows reads as a number
  what_to_fix?: string | null;
  revision_note?: string | null;
  criterion_ids?: string[];
}

/** The work pane's view: what GraderView.fresh() makes, and what the work actions add to it. */
interface GraderWorkView {
  page: number;
  fit: string;
  zoom: number;
  turns: Record<string, number>;
  focus: boolean;
  widths: Record<string, number | null>;
  place: 'beside' | 'over';
  version?: string | null;
  setTo?: string | null;
  busy?: boolean;
  msg?: string;
  sid?: string | null;
  canUnsubmit?: boolean;
  /** How many pages are photos, and whether the first is writing (shared/writing-work.ts pages). */
  photoPages?: number;
  hasWriting?: boolean;
}

/** A pair or group of students on Pair or Group work (groupGradingUnits). */
interface GraderGroup {
  kind: string;
  index: number;
  members: string[];
}

/** The grade the grader shows for a student, in words, with the tone its capsule takes. */
interface GraderGrade {
  text: string;
  tone?: string;
}

/** One DIBELS window's four numbers, nothing where not entered (getDibelsScore). */
interface DibelsRow {
  orfWrc?: number | null;
  orfErrors?: number | null;
  mazeCorrect?: number | null;
  mazeIncorrect?: number | null;
}

/** A DIBELS benchmark window: Beginning, Middle or End of Year. */
type DibelsPeriod = 'boy' | 'moy' | 'eoy';
