// Shapes for the shared UI file (teacher/ui.js), the Reports page, the phone shell and the
// grader, written so those files pass `tsc --strict`. Types only; no running code reads this.

/** What queueSessionExpiredRetry takes (teacher/ui.js): a retry to run once the teacher signs in again. */
interface UiSessionRetryOpts {
  key?: string;
  retry?: () => unknown;
  getDraftText?: () => string;
  email?: string;
}
