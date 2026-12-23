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

/** The desktop's entry, teacher/entry.js: the files teacher/app.html runs, in order. tests/setup.js loads them from
    this list (desktopTestFiles, below: less DESKTOP_LEFT_OUT, then DESKTOP_LATER). */
export const DESKTOP_ENTRY = 'teacher/entry.js';
export const desktopFiles = () => entryFiles(DESKTOP_ENTRY);

/* Left out of what tests/setup.js loads: the page's files these tests did not load before the entry (Dec 15 2026),
   so each test runs what it ran then. shared/supabase.ts and shared/offline-queue.ts would replace setup.js's stubs
   (tests that want the outbox load it themselves), and the page-*.js files its page stubs; loading every file failed
   most of the suite (supabase.js wants the Supabase SDK, and scan-label-read.js reads the classic
   scan-label-look.js as it loads). A test that needs one of these loads it itself. tests/entry-generator.test.js
   fails on a name here the entry no longer imports. */
export const DESKTOP_LEFT_OUT = new Set([
  'shared/seg-glide.ts',
  'shared/open-glide.ts',
  'shared/link-nav.js',
  'shared/supabase.ts',
  'shared/offline-queue.ts',
  'shared/auto-update.ts',
  'shared/app-old.ts',
  'shared/data-recordings-live.ts',
  'shared/seed-recordings.ts',
  'shared/seed-kept-file.ts',
  'shared/audio-timeline.ts',
  'shared/audio-peaks.ts',
  'shared/audio-output.ts',
  'shared/audio-squeeze.ts',
  'shared/audio-player.ts',
  'shared/audio-rec-store.ts',
  'shared/audio-rec-session.ts',
  'shared/audio-recorder.ts',
  'shared/audio-wave.ts',
  'shared/handout-files.ts',
  'shared/handout-viewer.ts',
  'shared/handout-pdf.ts',
  'shared/handout-out.ts',
  's/question-kinds.ts',
  's/quiz-model.ts',
  's/quiz-view.ts',
  's/quiz-later.ts',
  's/quiz-fix.ts',
  's/quiz-fix-demo.ts',
  'teacher/help-video.ts',
  'teacher/print-legal.ts',
  'teacher/cm-reflect-builder.ts',
  'teacher/cm-reflect-answers.ts',
  'shared/data-scan-labels.ts',
  'shared/scan-label-pool.ts',
  'shared/scan-label-read.ts',
  'teacher/scan-labels.ts',
  's/send-note.ts',
  's/send-writing.ts',
  's/send-word-from.ts',
  's/send-word-view.ts',
  's/send-word-keep.ts',
  's/send-word.ts',
  's/send-ways.ts',
  's/send-ways-held.ts',
  's/send.ts',
  'teacher/dash-inbox-rollcall.ts',
  'teacher/dash-tile-redraw.ts',
  'teacher/dash-next-report.ts',
  'teacher/class-results.ts',
  'teacher/export-all.ts',
  'teacher/add-work-split-stickers.ts',
  'teacher/page-dashboard.ts',
  'teacher/expand-motion.ts',
  'teacher/crit-bank.ts',
  'teacher/crit-comment.ts',
  'teacher/rubric-comment-lines.ts',
  'shared/transcribe.ts',
  'teacher/grader-transcript-model.ts',
  'teacher/grader-transcript-html.ts',
  'teacher/grader-transcript-run.ts',
  'teacher/grader-transcript-events.ts',
  'teacher/grader-transcript.ts',
  'teacher/page-assignments.ts',
  'teacher/student-overview.ts',
  'teacher/page-student.ts',
  'teacher/page-gradebook.ts',
  'teacher/gradebook-csv.ts',
  'teacher/page-observations.ts',
  'teacher/page-starters.ts',
  'teacher/bulletin-share.ts',
  'teacher/bulletin-edit-files.ts',
  'teacher/bulletin-seen.ts',
  'teacher/page-bulletins.ts',
]);

/* What the page loads later, on demand (teacher/router-imports.ts, Router.withScripts), and the student-page files
   the tests use: tests/setup.js loads them after the page's own files, as the browser has them. None is in the
   entry (tests/entry-generator.test.js). */
export const DESKTOP_LATER = [
  'shared/data-bulletins-queue.ts',
  's/rec-card-model.ts',
  'teacher/report-sheets.ts',
  'teacher/report-issues.ts',
  'shared/comment-bank.js',
  'shared/bank-sets.js',
  'teacher/report-qn-browse-cases.ts',
  'teacher/report-qn-voice-observations.ts',
  'teacher/report-qn-motion.ts',
  'teacher/report-wc-parts.ts',
  'teacher/report-wc-look.ts',
  'teacher/report-wc-boxes-more.ts',
  'teacher/report-wc-boxes.ts',
  'teacher/report-wc-habits.ts',
  'teacher/report-wc-draw.ts',
  'teacher/report-wc-comment.ts',
  'teacher/report-wc-class.ts',
  'teacher/report-wc-card.ts',
  'teacher/report-wc-host.ts',
  'teacher/report-wc-env.ts',
  'teacher/report-wc-act.ts',
  'teacher/report-wc.ts',
  'teacher/report-toolbar.ts',
  'teacher/report-questionnaire.ts',
  'teacher/grade-report.ts',
  'teacher/report-one.ts',
  'teacher/report-preview.ts',
  'vendor/qrcode.js',
  's/quiz-changed-demo.ts',
  'teacher/report-feedback.ts',
  'teacher/report-feedback-cards.ts',
  'teacher/report-feedback-recording.ts',
  'teacher/grades-print.ts',
  'teacher/rubric-library.ts',
  'teacher/rubric-bank.ts',
  'teacher/grading-setup-copy.ts',
  'teacher/grading-setup-copy-dialog.ts',
];

/** What tests/setup.js loads, in order: the desktop entry's files but those left out, then the later ones. */
export const desktopTestFiles = () => [...desktopFiles().filter(f => !DESKTOP_LEFT_OUT.has(f)), ...DESKTOP_LATER];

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
