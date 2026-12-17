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
import { moduleGraph, staticImports } from '../../scripts/modulepreload.mjs';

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
    such as shared/offline-queue.js, which tests load themselves). */
export const phoneTestFiles = () =>
  phoneFiles().filter(f => f.startsWith('teacher-mobile/') && f !== 'teacher-mobile/shell.js');

/** The desktop's entry, teacher/entry.js: the files teacher/app.html runs, in order. tests/setup.js loads them from
    this list (desktopTestFiles, below: less DESKTOP_LEFT_OUT, then DESKTOP_LATER). */
export const DESKTOP_ENTRY = 'teacher/entry.js';
export const desktopFiles = () => entryFiles(DESKTOP_ENTRY);

/* Left out of what tests/setup.js loads: the page's files these tests did not load before the entry (Dec 15 2026),
   so each test runs what it ran then. shared/supabase.js and shared/offline-queue.js would replace setup.js's stubs
   (tests that want the outbox load it themselves), and the page-*.js files its page stubs; loading every file failed
   most of the suite (supabase.js wants the Supabase SDK, and scan-label-read.js reads the classic
   scan-label-look.js as it loads). A test that needs one of these loads it itself. tests/entry-generator.test.js
   fails on a name here the entry no longer imports. */
export const DESKTOP_LEFT_OUT = new Set([
  'shared/seg-glide.js',
  'shared/open-glide.js',
  'shared/link-nav.js',
  'shared/supabase.js',
  'shared/offline-queue.js',
  'shared/auto-update.js',
  'shared/app-old.js',
  'shared/data-recordings-live.js',
  'shared/seed-recordings.js',
  'shared/seed-kept-file.js',
  'shared/audio-timeline.js',
  'shared/audio-peaks.js',
  'shared/audio-output.js',
  'shared/audio-squeeze.js',
  'shared/audio-player.js',
  'shared/audio-rec-store.js',
  'shared/audio-rec-session.js',
  'shared/audio-recorder.js',
  'shared/audio-wave.js',
  'shared/handout-files.js',
  'shared/handout-viewer.js',
  'shared/handout-pdf.js',
  'shared/handout-out.js',
  's/question-kinds.js',
  's/quiz-model.js',
  's/quiz-view.js',
  's/quiz-later.js',
  's/quiz-fix.js',
  's/quiz-fix-demo.js',
  'teacher/help-video.js',
  'teacher/print-legal.js',
  'teacher/cm-reflect-builder.js',
  'teacher/cm-reflect-answers.js',
  'shared/data-scan-labels.js',
  'shared/scan-label-pool.js',
  'shared/scan-label-read.js',
  'teacher/scan-labels.js',
  's/send-note.js',
  's/send-writing.js',
  's/send-word-from.js',
  's/send-word-view.js',
  's/send-word-keep.js',
  's/send-word.js',
  's/send-ways.js',
  's/send-ways-held.js',
  's/send.js',
  'teacher/dash-inbox-rollcall.js',
  'teacher/dash-tile-redraw.js',
  'teacher/dash-next-report.js',
  'teacher/class-results.js',
  'teacher/export-all.js',
  'teacher/add-work-split-stickers.js',
  'teacher/page-dashboard.js',
  'teacher/expand-motion.js',
  'teacher/crit-bank.js',
  'teacher/crit-comment.js',
  'teacher/rubric-comment-lines.js',
  'shared/transcribe.js',
  'teacher/grader-transcript-model.js',
  'teacher/grader-transcript-html.js',
  'teacher/grader-transcript-run.js',
  'teacher/grader-transcript-events.js',
  'teacher/grader-transcript.js',
  'teacher/page-assignments.js',
  'teacher/student-overview.js',
  'teacher/page-student.js',
  'teacher/page-gradebook.js',
  'teacher/gradebook-csv.js',
  'teacher/page-observations.js',
  'teacher/page-starters.js',
  'teacher/bulletin-share.js',
  'teacher/bulletin-edit-files.js',
  'teacher/bulletin-seen.js',
  'teacher/page-bulletins.js',
]);

/* What the page loads later, on demand (teacher/router-imports.js, Router.withScripts), and the student-page files
   the tests use: tests/setup.js loads them after the page's own files, as the browser has them. None is in the
   entry (tests/entry-generator.test.js). */
export const DESKTOP_LATER = [
  'shared/data-bulletins-queue.js',
  's/rec-card-model.js',
  'teacher/report-sheets.js',
  'teacher/report-issues.js',
  'shared/comment-bank.js',
  'shared/bank-sets.js',
  'teacher/report-qn-browse-cases.js',
  'teacher/report-qn-voice-observations.js',
  'teacher/report-qn-motion.js',
  'teacher/report-wc-parts.js',
  'teacher/report-wc-look.js',
  'teacher/report-wc-boxes-more.js',
  'teacher/report-wc-boxes.js',
  'teacher/report-wc-habits.js',
  'teacher/report-wc-draw.js',
  'teacher/report-wc-comment.js',
  'teacher/report-wc-class.js',
  'teacher/report-wc-card.js',
  'teacher/report-wc-host.js',
  'teacher/report-wc-env.js',
  'teacher/report-wc-act.js',
  'teacher/report-wc.js',
  'teacher/report-toolbar.js',
  'teacher/report-questionnaire.js',
  'teacher/grade-report.js',
  'teacher/report-one.js',
  'teacher/report-preview.js',
  'vendor/qrcode.js',
  's/quiz-changed-demo.js',
  'teacher/report-feedback.js',
  'teacher/report-feedback-cards.js',
  'teacher/report-feedback-recording.js',
  'teacher/grades-print.js',
  'teacher/rubric-library.js',
  'teacher/rubric-bank.js',
  'teacher/grading-setup-copy.js',
  'teacher/grading-setup-copy-dialog.js',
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
