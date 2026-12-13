// @ts-check
/* router-imports.js: the files teacher/router.js loads on demand that are modules (docs/plans/es-modules-plan.md,
   slice 9). Each has its own import() with a literal path, so a build that follows imports finds every one. The
   router still runs a list's files in its own order (_onDemand in router.js), one after the other: a file named
   here is loaded with its import(), any other with a script tag. scripts/modules/convert.mjs writes these lines
   when it converts a file the router loads, in the router's order; tests/reports-on-demand.test.js checks that
   each key is the file its import() names. */
/** @type {Record<string, () => Promise<unknown>>} */
export const RouterImports = {
  '/teacher/report-sheets.js': () => import('./report-sheets.js'),
  '/teacher/report-issues.js': () => import('./report-issues.js'),
  '/teacher/report-qn-browse-cases.js': () => import('./report-qn-browse-cases.js'),
  '/teacher/report-qn-voice-observations.js': () => import('./report-qn-voice-observations.js'),
  '/teacher/report-qn-motion.js': () => import('./report-qn-motion.js'),
  '/teacher/report-wc-parts.js': () => import('./report-wc-parts.js'),
  '/teacher/report-wc-look.js': () => import('./report-wc-look.js'),
  '/teacher/report-wc-boxes-more.js': () => import('./report-wc-boxes-more.js'),
  '/teacher/report-wc-boxes.js': () => import('./report-wc-boxes.js'),
  '/teacher/report-wc-habits.js': () => import('./report-wc-habits.js'),
  '/teacher/report-wc-draw.js': () => import('./report-wc-draw.js'),
  '/teacher/report-wc-comment.js': () => import('./report-wc-comment.js'),
  '/teacher/report-wc-class.js': () => import('./report-wc-class.js'),
  '/teacher/report-wc-card.js': () => import('./report-wc-card.js'),
  '/teacher/report-wc-host.js': () => import('./report-wc-host.js'),
  '/teacher/report-wc-env.js': () => import('./report-wc-env.js'),
  '/teacher/report-wc-act.js': () => import('./report-wc-act.js'),
  '/teacher/report-wc.js': () => import('./report-wc.js'),
  '/teacher/report-questionnaire.js': () => import('./report-questionnaire.js'),
  '/teacher/grade-report.js': () => import('./grade-report.js'),
  '/teacher/report-preview.js': () => import('./report-preview.js'),
  '/teacher/report-feedback.js': () => import('./report-feedback.js'),
  '/teacher/report-feedback-cards.js': () => import('./report-feedback-cards.js'),
  '/teacher/report-feedback-recording.js': () => import('./report-feedback-recording.js'),
  '/teacher/report-one.js': () => import('./report-one.js'),
  '/teacher/report-one-panel.js': () => import('./report-one-panel.js'),
  '/teacher/report-one-page.js': () => import('./report-one-page.js'),
  '/teacher/report-one-comment.js': () => import('./report-one-comment.js'),
  '/teacher/report-one-word-ops.js': () => import('./report-one-word-ops.js'),
  '/teacher/report-one-words.js': () => import('./report-one-words.js'),
  '/teacher/report-one-copy.js': () => import('./report-one-copy.js'),
  '/teacher/report-one-undo.js': () => import('./report-one-undo.js'),
  '/teacher/report-one-zoom.js': () => import('./report-one-zoom.js'),
  '/teacher/report-one-head.js': () => import('./report-one-head.js'),
  '/teacher/report-one-opts.js': () => import('./report-one-opts.js'),
  '/teacher/report-print-paper.js': () => import('./report-print-paper.js'),
  '/teacher/report-print-box.js': () => import('./report-print-box.js'),
  '/teacher/report-toolbar.js': () => import('./report-toolbar.js'),
  '/teacher/page-reports.js': () => import('./page-reports.js'),
  '/teacher/rubric-library.js': () => import('./rubric-library.js'),
  '/teacher/rubric-bank.js': () => import('./rubric-bank.js'),
  '/teacher/grades-print.js': () => import('./grades-print.js'),
  '/teacher/grading-setup-copy.js': () => import('./grading-setup-copy.js'),
  '/teacher/grading-setup-copy-dialog.js': () => import('./grading-setup-copy-dialog.js'),
};

window.RouterImports = RouterImports; // bridge until teacher/router.js imports it
