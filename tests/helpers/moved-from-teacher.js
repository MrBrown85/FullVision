/** The files that were in teacher/ until Dec 29 2026 and are in shared/ now (scripts/move-out-of-teacher.mjs). A test that
    reads every file of teacher/ of one kind reads these with them, so it holds what it held before the move. */
export const MOVED_FROM_TEACHER = [
  ...['styles', 'obs-capture', 'work-wall', 'writing-work', 'team', 'reports', 'preview-student'].map(n => `${n}.css`),
  ...['writing-marks', 'add-work-stage', 'add-work-split-model'].map(n => `${n}.ts`),
  ...['issues', 'issue-pages', 'blocks', 'response', 'sheets', 'legend', 'student-page', 'one', 'qn-browse-cases'].map(
    n => `report-${n}.ts`,
  ),
  'grade-report.ts',
  ...['realiser', 'lint', 'bank-engine', 'bank-habits', 'bank-families', 'personal', 'today'].map(
    n => `comment-${n}.ts`,
  ),
  ...['send', 'student', 'today', 'quiz-turn'].map(n => `preview-${n}.ts`),
].map(name => `shared/${name}`);
