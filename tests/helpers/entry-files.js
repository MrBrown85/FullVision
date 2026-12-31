/**
 * The files a page's entry module imports, in order, as repo paths (docs/plans/es-modules-plan.md, slice 10):
 * teacher-mobile/entry.js for the phone, teacher/entry.js for the desktop. The unit tests never import an entry, since
 * it starts the app; the setup files load its files one by one instead, from this list (scripts/modules/entry-list.mjs
 * reads it).
 */
import { readFileSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entryImports } from '../../scripts/modules/entry-list.mjs';
import { moduleGraph, staticImports } from '../../scripts/modules/import-graph.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** @param {string} entryRel e.g. 'teacher-mobile/entry.js' */
export function entryFiles(entryRel) {
  return entryImports(readFileSync(resolve(root, entryRel), 'utf-8'), entryRel);
}

/** The phone's entry, teacher-mobile/entry.js: the files teacher-mobile/index.html runs, in order. */
export const PHONE_ENTRY = 'teacher-mobile/entry.js';
export const phoneFiles = () => entryFiles(PHONE_ENTRY);
/** What tests/setup-mobile.js loads: the phone's own files (teacher-mobile/) in the entry's order, but shell.js,
    which boots the app. The shared files the phone runs are tests/setup.js's to load (it leaves some out on purpose,
    such as shared/offline-queue.ts, which tests load themselves). */
export const phoneTestFiles = () =>
  phoneFiles().filter(f => f.startsWith('teacher-mobile/') && f !== 'teacher-mobile/shell.ts');

/** What tests/setup.js loads: the files the pages share, in the order the old computer app ran them (it was deleted in
    Dec 2026; the order still matters). shared/supabase.ts and shared/offline-queue.ts are left out on purpose: a test
    that wants the outbox loads it itself. */
export const SHARED_TEST_FILES = [
  'shared/html.ts',
  'shared/build-flags.ts',
  'shared/outbox-store.ts',
  'shared/loading-screen.ts',
  'shared/app-level.ts',
  'shared/constants.ts',
  'shared/points-typed.ts',
  'shared/reporting-term-presets.ts',
  'shared/data-utilities.ts',
  'shared/data-report-notes.ts',
  'shared/data-scoring.ts',
  'shared/score-own-total.ts',
  'shared/data-shape-upgrades.ts',
  'shared/data-draft-returned.ts',
  'shared/data-server-rows.ts',
  'shared/data-quiz-copy.ts',
  'shared/data-resources.ts',
  'shared/data-map-helpers.ts',
  'shared/data-list-saves.ts',
  'shared/rubric-rows-as-sent.ts',
  'shared/data-dibels.ts',
  'shared/data-write-scores.ts',
  'shared/data-landing.ts',
  'shared/data-class-bundle.ts',
  'shared/saved-copy-cleanup.ts',
  'shared/data-state.ts',
  'shared/data-server-baseline.ts',
  'shared/data-lookups.ts',
  'shared/data-resources-state.ts',
  'shared/data-local-copies.ts',
  'shared/data-course-list.ts',
  'shared/data-from-server.ts',
  'shared/data-gradebook-from-server.ts',
  'shared/data-returned-read.ts',
  'shared/data-sync-status.ts',
  'shared/data-server-changes.ts',
  'shared/data-other-tabs.ts',
  'shared/data-local-to-server.ts',
  'shared/data-id-kinds.ts',
  'shared/data-pending-ids.ts',
  'shared/data-rekey-rows.ts',
  'shared/data-rekey.ts',
  'shared/data-refused-writes.ts',
  'shared/data-created.ts',
  'shared/data-server-errors.ts',
  'shared/data-server-calls.ts',
  'shared/data-term-rating-save.ts',
  'shared/data-class-loading.ts',
  'shared/data.ts',
  'shared/data-rpc-wrappers.ts',
  'shared/data-learning-map.ts',
  'shared/data-categories.ts',
  'shared/data-rubrics.ts',
  'shared/data-assessments.ts',
  'shared/data-recently-deleted-snap.ts',
  'shared/data-recently-deleted.ts',
  'shared/data-group-rows.ts',
  'shared/data-group-rows-set.ts',
  'shared/data-config-settings.ts',
  'shared/data-observations.ts',
  'shared/data-term-ratings.ts',
  'shared/data-student-records.ts',
  'shared/student-records-sync.ts',
  'shared/data-student-cards.ts',
  'shared/data-work-until.ts',
  'shared/data-work-kinds.ts',
  'shared/data-student-work.ts',
  'shared/data-assessment-dates.ts',
  'shared/late-work.ts',
  'shared/data-teacher-writing.ts',
  'shared/data-handout-files.ts',
  'shared/data-feedback-live.ts',
  'shared/data-markup.ts',
  'shared/data-markup-student.ts',
  'shared/take-back-match.ts',
  'shared/data-take-back.ts',
  'shared/data-writing-comments.ts',
  'shared/data-reflect.ts',
  'shared/bulletin-reactions.ts',
  'shared/data-bulletins.ts',
  'shared/bulletins-refusals.ts',
  'shared/data-bulletins-demo.ts',
  'shared/data-bulletin-files.ts',
  'shared/data-revisions.ts',
  'shared/data-roster.ts',
  'shared/data-withdrawn.ts',
  'shared/withdrawn-never-sent.ts',
  'shared/data-overrides.ts',
  'shared/data-profile-summaries.ts',
  'shared/data-courses-terms.ts',
  'shared/photo-expiry.ts',
  'shared/data-demo.ts',
  'shared/data-curriculum-index.ts',
  'shared/outbox-mirror.ts',
  'shared/change-age.ts',
  'shared/overwrite-count.ts',
  'shared/stale-release.ts',
  'shared/quiz-try-rules.ts',
  'shared/calc.ts',
  'shared/data-grades.ts',
  'shared/grade-state.ts',
  'shared/grader.ts',
  'shared/grader-quiz.ts',
  'shared/quiz-piece.ts',
  'shared/rubric-draft.ts',
  'shared/rubric-checks.ts',
  'shared/rubric-comments.ts',
  'shared/recording-model.ts',
  'shared/data-recordings.ts',
  'shared/data-recordings-shape.ts',
  'shared/recording-over.ts',
  'shared/rubric-scale.ts',
  'shared/core-self.ts',
  'shared/student-view.ts',
  'shared/student-view-today.ts',
  'shared/team-groups.ts',
  'shared/data-teams.ts',
  'shared/data-teams-demo.ts',
  'shared/data-teams-live.ts',
  'shared/photo-shrink.ts',
  'shared/quiz-picture-shrink.ts',
  'shared/photo-queue.ts',
  'shared/photo-readers.ts',
  'shared/add-work-files.ts',
  'shared/website-ask.ts',
  'shared/name-match.ts',
  'shared/work-thumbs.ts',
  'shared/markup-draw.ts',
  'shared/markup-paint.ts',
  's/rubric-whole.ts',
  's/work-marks.ts',
  's/page-work.ts',
  's/fb-rubric-grid.ts',
  's/fb-rubric.ts',
  's/page-reflections.ts',
  's/page-view.ts',
  's/page-carousel.ts',
  's/bulletins-tabs.ts',
  's/bulletins-view.ts',
  'shared/quiz-blanks.ts',
  's/quiz-blanks.ts',
  'shared/quiz-match.ts',
  's/quiz-match.ts',
  'shared/quiz-order.ts',
  's/quiz-order.ts',
  'shared/quiz-number.ts',
  's/quiz-number.ts',
  's/quiz-picture.ts',
  's/quiz-passage.ts',
  's/quiz-level.ts',
  's/quiz-changed.ts',
  'shared/app-badge.ts',
  'shared/app-badge-teacher.ts',
  'shared/report-scores.ts',
  'shared/report-blocks.ts',
  'shared/report-response.ts',
  'shared/report-legend.ts',
  'shared/report-student-page.ts',
  'shared/comment-realiser.ts',
  'shared/comment-lint.ts',
  'shared/bank-comment.js',
  'shared/comment-bank-habits.ts',
  'shared/comment-bank-engine.ts',
  'shared/server-copy.ts',
  'shared/data-bank-review.ts',
  'shared/comment-personal.ts',
  'shared/questionnaire-templates.ts',
  'shared/questionnaires.ts',
  'shared/data-quiz-kinds.ts',
  'shared/data-quiz-passages.ts',
  'shared/data-quiz-read.ts',
  'shared/data-quizzes.ts',
  'shared/data-quiz-pictures.ts',
  'shared/data-quiz-pictures-send.ts',
  'shared/data-quiz-written.ts',
  'shared/data-quiz-tries.ts',
  'shared/data-quiz-overrides.ts',
  'shared/data-quiz-later.ts',
  'shared/data-quiz-fix.ts',
  'shared/quiz-results-same.ts',
  'shared/quiz-model.ts',
  'shared/preview-send.ts',
  'shared/preview-student.ts',
  'shared/student-voice.ts',
  'shared/backup-restore.ts',
  'shared/writing-model.ts',
  'shared/writing-marks-rule.ts',
  'shared/writing-rule.ts',
  'shared/writing-html.ts',
  'shared/writing-work.ts',
  'shared/kept-file.ts',
  'shared/add-work-stage.ts',
  'shared/add-work-split-model.ts',
  'shared/competency-wording.ts',
  'shared/data-no-school.ts',
  'shared/writing-marks.ts',
  'shared/data-bulletins-queue.ts',
  's/rec-card-model.ts',
  'shared/report-sheets.ts',
  'shared/report-issues.ts',
  'shared/comment-bank.js',
  'shared/bank-sets.js',
  'shared/report-qn-browse-cases.ts',
  'shared/grade-report.ts',
  'shared/report-one.ts',
  'vendor/qrcode.js',
  's/quiz-changed-demo.ts',
];

/** Every file `page` runs, as repo paths: its classic tags' files in page order, then for its module tag (the entry)
    the entry and every file it imports, at any depth. A check of what a page loads (a worker, the updater, Sentry, a
    file from another site) reads this, not the page's tags alone: since slice 10 a page names one module. `outside`
    lists the srcs and imports that point at another site. `read` gives a repo file's text. */
export function pageFiles(page, read = rel => readFileSync(resolve(root, rel), 'utf-8')) {
  const html = read(page);
  const files = [];
  const outside = [];
  const dir = posix.dirname('/' + page);
  for (const m of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)) {
    if (/^(https?:)?\/\//.test(m[1])) {
      outside.push(m[1]);
      continue;
    }
    const url = posix.normalize(m[1].startsWith('/') ? m[1] : posix.join(dir, m[1])).split(/[?#]/)[0];
    if (!/\btype=["']?module\b/i.test(m[0])) {
      files.push(url.slice(1));
      continue;
    }
    for (const u of moduleGraph([url], v => read(v.slice(1)))) {
      files.push(u.slice(1));
      outside.push(...staticImports(read(u.slice(1))).filter(spec => /^(https?:)?\/\//.test(spec)));
    }
  }
  return Object.assign(files, { outside });
}
