/* Shapes shared by the teacher/cm-pts-ruler.ts family and the other L2-23 files. */

/* ── shared/report-issues.ts: an issued report, as the index keeps it and as the server sends it ── */

/** An issue as the index on this device keeps it (serverId once the server has it). */
export interface RiEntry {
  id: string;
  serverId?: string;
  cid: string;
  termId: string;
  termLabel: string;
  paper: string;
  issuedAt: string;
  count: number;
  hashes: Record<string, string | undefined>;
}

/** A report_issue row from the server (list_report_issues has no students; get_report_issue has). */
export interface RiRow {
  id: string;
  course_id: string;
  term: number;
  term_label?: string | null;
  paper?: string | null;
  issued_at: string;
  student_count?: number;
  hashes?: Record<string, string | undefined> | null;
  students?: { enrollment_id: string; sheets: number; html: string }[] | null;
}

/** What Issue is given: the class, the term, the form and each student's sheets. */
export interface RiIssueOpts {
  cid: string;
  termId: string;
  termLabel?: string;
  paper?: string;
  form?: Record<string, unknown> | null;
  students: { sid: string; name: string; sheets: number; html: string }[];
}

/** What list_report_issues answers: a list of rows. */
export interface RiListRes {
  data?: RiRow[] | null;
  error?: unknown;
}

/** What get_report_issue and create_report_issue answer: one row. */
export interface RiGetRes {
  data?: RiRow | null;
  error?: unknown;
}

/* ── teacher/cm-roster-import.ts: the Class Manager state as this file reads it, and what it is handed ── */

/* ── teacher/cm-wizard.ts: the New Class wizard's state as it reads it, and what it is handed ── */
