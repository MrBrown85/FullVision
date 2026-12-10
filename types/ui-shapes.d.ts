// Shapes for the shared UI file (teacher/ui.js), the Reports page, the phone shell and the
// grader, written so those files pass `tsc --strict`. Types only; no running code reads this.

/** What queueSessionExpiredRetry takes (teacher/ui.js): a retry to run once the teacher signs in again. */
interface UiSessionRetryOpts {
  key?: string;
  retry?: () => unknown;
  getDraftText?: () => string;
  email?: string;
}

/** A tab on the Reports bar (teacher/page-reports.js, TABS). Only `id`, `label`, `title`, `show` and `render` are on every tab. */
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
  perStudent: Record<string, { sheets: number; used: number; html?: string; name?: string; [field: string]: any }>;
  [field: string]: any;
}

/** An issued copy of the progress reports (ReportIssues.load), as the page paints it. */
interface ReportsIssueRec {
  students: { sid: string; name?: string; html?: string }[];
  paper?: string;
  cid?: string;
  [field: string]: any;
}

/** A reporting term as the Reports page reads it: calc.js ReportTerm with its two dates, which the page always has. */
interface ReportsTermRow {
  ordinal: number;
  label?: string;
  starts_on: string;
  ends_on: string;
}

/** A screen open on a phone tab, as the shell writes it to data-restore and puts it back (teacher-mobile/shell.js). */
interface PhoneScreenDesc {
  kind: string;
  sid?: string | null;
  aid?: string | null;
  ids?: string[];
  [field: string]: any;
}

/** One screen pushed on a phone tab, with what screen-keep.js kept of it. */
interface PhonePushedScreen {
  desc: PhoneScreenDesc;
  keep?: { grade?: { ids?: string[] } } | null;
}

/** What the phone shell remembers of a tab it left. */
interface PhoneTabState {
  cardIndex?: number;
  keep?: unknown;
  pushed: PhonePushedScreen[];
  gradeReturnSid: string | null;
}
