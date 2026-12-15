/**
 * Test setup — bridges script-tag globals into Node for Vitest.
 * Reads source files as text and evaluates them so all top-level
 * functions become available as globals, just like in the browser.
 */
import { appSource } from './helpers/app-source.js';
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, resolve } from 'path';
import { runInThisContext } from 'vm';
import { beforeEach } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = resolve(__dirname, '..');

// Shim browser globals that source files reference
globalThis.window = globalThis;
globalThis.localStorage = {
  _store: {},
  getItem(k) {
    return this._store[k] ?? null;
  },
  setItem(k, v) {
    this._store[k] = String(v);
  },
  removeItem(k) {
    delete this._store[k];
  },
  clear() {
    this._store = {};
  },
  key(i) {
    return Object.keys(this._store)[i] ?? null;
  },
  get length() {
    return Object.keys(this._store).length;
  },
};
globalThis.sessionStorage = {
  _store: {},
  getItem(k) {
    return this._store[k] ?? null;
  },
  setItem(k, v) {
    this._store[k] = String(v);
  },
  removeItem(k) {
    delete this._store[k];
  },
  clear() {
    this._store = {};
  },
};
// Minimal DOM element stub
function _stubElement() {
  return {
    innerHTML: '',
    style: {},
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() {
        return false;
      },
    },
    setAttribute() {},
    getAttribute() {
      return null;
    },
    removeAttribute() {},
    appendChild() {},
    contains() {
      return false;
    },
    closest() {
      return null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    childNodes: [],
    nodeType: 1,
    tagName: 'DIV',
    attributes: [],
    replaceWith() {},
    textContent: '',
  };
}
globalThis.document = {
  createElement: () => _stubElement(),
  createTextNode: t => ({ nodeType: 3, textContent: t }),
  getElementById: () => _stubElement(),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  body: { appendChild: () => {} },
};
globalThis.URLSearchParams = URLSearchParams;
// Delivers to every other open channel with the same name, a tick later, the
// way the browser does between tabs. A test that loads shared/offline-queue.js
// twice gets two "tabs" that hear each other.
const _channels = {};
globalThis.BroadcastChannel = class {
  constructor(name) {
    this.name = String(name);
    this.onmessage = null;
    this._open = true;
    (_channels[this.name] = _channels[this.name] || []).push(this);
  }
  postMessage(data) {
    const copy = JSON.parse(JSON.stringify(data === undefined ? null : data));
    (_channels[this.name] || []).forEach(ch => {
      if (ch === this || !ch._open) return;
      queueMicrotask(() => {
        if (ch._open && typeof ch.onmessage === 'function') ch.onmessage({ data: copy });
      });
    });
  }
  close() {
    this._open = false;
    _channels[this.name] = (_channels[this.name] || []).filter(ch => ch !== this);
  }
};
// Web Locks: one holder per name, the rest wait in order; a waiter can leave
// with its AbortSignal. shared/offline-queue.js elects the sending tab with it.
const _locks = {};
function _fakeLocksRequest(name, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  options = options || {};
  return new Promise((resolve, reject) => {
    const lock = (_locks[name] = _locks[name] || { held: false, waiters: [] });
    const waiter = { run, abort };
    function run() {
      lock.held = true;
      Promise.resolve()
        .then(() => callback({ name, mode: 'exclusive' }))
        .then(
          value => {
            letGo();
            resolve(value);
          },
          err => {
            letGo();
            reject(err);
          },
        );
    }
    function letGo() {
      lock.held = false;
      const next = lock.waiters.shift();
      if (next) next.run();
    }
    function abort() {
      const at = lock.waiters.indexOf(waiter);
      if (at < 0) return;
      lock.waiters.splice(at, 1);
      reject(new Error('AbortError: the lock request was aborted'));
    }
    if (options.signal) {
      if (options.signal.aborted) return reject(new Error('AbortError: the lock request was aborted'));
      options.signal.addEventListener('abort', abort);
    }
    if (lock.held) lock.waiters.push(waiter);
    else run();
  });
}
globalThis.getSupabase = () => ({
  auth: {
    getSession: () => Promise.resolve({ data: { session: null } }),
    getUser: () => Promise.resolve({ data: { user: null } }),
  },
  from: () => ({
    upsert: () => Promise.resolve({}),
    delete: () => ({ eq: () => ({ eq: () => ({ eq: () => Promise.resolve({}) }) }) }),
    select: () => Promise.resolve({ data: [] }),
  }),
});
globalThis.showSyncToast = () => {};
// Tests mock the separate reads; tests/data-class-bundle.test.js turns the
// single get_class_bundle request on.
globalThis.__FV_CLASS_BUNDLE = false;
// Override setTimeout to prevent teacher/ui.js _populateDockUser from firing
const _realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms) => {
  /* no-op during setup */
};
// navigator is read-only in Node — define serviceWorker if missing
if (!globalThis.navigator) globalThis.navigator = { userAgent: 'test' };
Object.defineProperty(globalThis.navigator, 'locks', {
  value: { request: _fakeLocksRequest },
  configurable: true,
  writable: true,
});
globalThis.requestAnimationFrame = fn => fn();
globalThis.addEventListener = () => {};
globalThis.history = { replaceState() {}, pushState() {} };
globalThis.location = { hash: '', href: '', pathname: '', search: '' };

// Page module stubs (required by teacher/router.js)
['PageDashboard', 'PageAssignments', 'PageStudent', 'PageGradebook', 'PageObservations', 'PageReports'].forEach(p => {
  globalThis[p] = { init() {}, destroy() {} };
});

// Boot dependency stubs (required by teacher/router.js boot())
globalThis.requireAuth = () => {};
globalThis.initAllCourses = async () => {};
globalThis.initData = async () => {};
globalThis.seedIfNeeded = () => {};
globalThis.migrateAllStudents = () => {};

// Load source files in dependency order using vm.runInThisContext
// This executes code in the actual global scope (unlike new Function which creates a new scope)
function load(file) {
  const code = readFileSync(resolve(root, file), 'utf-8');
  runInThisContext(code, { filename: file });
}

// A file that is a module (it has `import` or `export`, docs/plans/es-modules-plan.md) is imported, not run as text:
// its own imports resolve, and its bridge lines (`window.X = X`) set the globals load() would. Resolves to its exports.
globalThis.loadModule = file => import(/* @vite-ignore */ pathToFileURL(resolve(root, file)).href);

await loadModule('shared/html.js');
await loadModule('shared/build-flags.js');
// "Open this website in a new tab?" (a handout's link and a bulletin's ask it).
await loadModule('shared/website-ask.js');
await loadModule('shared/constants.js');
await loadModule('shared/line-icons-more.js');
// Demo Mode's class (DEFAULT_COURSES, LEARNING_MAP) lives in seed-data.js.
// Only those two are taken from it here, run inside a function so nothing
// else of the file becomes global: seeding stays the stub above, and a test
// that wants the sample class runs seed-data.js and seedIfNeeded itself.
// The file is a module: its bridge (Object.assign(window, …)) writes to a
// window of the function's own, which reads through to the real one.
Object.assign(
  globalThis,
  runInThisContext(
    '(function (window) {\n' +
      appSource(resolve(root, 'shared/seed-data.js')) +
      '\nreturn { DEFAULT_COURSES: DEFAULT_COURSES, LEARNING_MAP: LEARNING_MAP };\n})(Object.create(globalThis))',
    { filename: 'shared/seed-data.js' },
  ),
);
await loadModule('shared/reporting-term-presets.js');
await loadModule('shared/data-utilities.js');
await loadModule('shared/data-report-notes.js');
await loadModule('shared/data-scoring.js');
await loadModule('shared/score-own-total.js');
await loadModule('shared/data-shape-upgrades.js');
await loadModule('shared/data-draft-returned.js');
await loadModule('shared/data-server-rows.js');
await loadModule('shared/data-quiz-copy.js');
await loadModule('shared/data-resources.js');
await loadModule('shared/data-map-helpers.js');
await loadModule('shared/data-list-saves.js');
await loadModule('shared/rubric-rows-as-sent.js');
await loadModule('shared/data-dibels.js');
await loadModule('shared/data-write-scores.js');
await loadModule('shared/data-landing.js');
await loadModule('shared/data-class-bundle.js');
await loadModule('shared/saved-copy-cleanup.js');
await loadModule('shared/data.js');
await loadModule('shared/data-rpc-wrappers.js');
await loadModule('shared/data-learning-map.js');
await loadModule('shared/data-categories.js');
await loadModule('shared/data-rubrics.js');
await loadModule('shared/data-assessments.js');
await loadModule('shared/data-group-rows.js');
await loadModule('shared/data-group-rows-set.js');
await loadModule('shared/data-config-settings.js');
await loadModule('shared/data-observations.js');
await loadModule('shared/data-term-ratings.js');
await loadModule('shared/data-student-records.js');
await loadModule('shared/data-student-cards.js');
await loadModule('shared/data-work-until.js');
await loadModule('shared/data-work-kinds.js');
await loadModule('shared/data-student-work.js');
await loadModule('shared/data-assessment-dates.js');
await loadModule('shared/late-work.js');
// Recordings: the model's arithmetic and the teacher's Demo Mode store (the audio slices).
await loadModule('shared/recording-model.js');
await loadModule('shared/data-recordings.js');
await loadModule('shared/data-recordings-shape.js');
await loadModule('shared/recording-over.js');
await loadModule('shared/data-teacher-writing.js');
await loadModule('shared/data-handout-files.js');
await loadModule('shared/data-feedback-live.js');
await loadModule('shared/data-markup.js');
await loadModule('shared/data-markup-student.js');
await loadModule('shared/data-writing-comments.js');
await loadModule('shared/team-groups.js');
await loadModule('shared/data-teams.js');
await loadModule('shared/data-teams-demo.js');
await loadModule('teacher/team-teacher-model.js');
await loadModule('teacher/team-dialog.js');
await loadModule('teacher/team-asking.js');
await loadModule('teacher/team-change-move.js');
await loadModule('teacher/team-change.js');
await loadModule('teacher/team-hooks.js');
await loadModule('shared/data-teams-live.js');
await loadModule('shared/data-reflect.js');
await loadModule('shared/data-bulletins.js');
await loadModule('shared/bulletins-refusals.js');
await loadModule('shared/data-bulletins-demo.js');
await loadModule('shared/data-bulletin-files.js');
await loadModule('shared/data-bulletins-queue.js');
await loadModule('shared/data-revisions.js');
await loadModule('shared/data-roster.js');
await loadModule('shared/data-withdrawn.js');
await loadModule('shared/data-overrides.js');
await loadModule('shared/data-profile-summaries.js');
await loadModule('shared/data-courses-terms.js');
await loadModule('shared/photo-expiry.js');
await loadModule('shared/data-demo.js');
await loadModule('shared/data-curriculum-index.js');
// Where the outbox keeps its entries, and the tab's copy. Tests load shared/offline-queue.js themselves, after them.
await loadModule('shared/outbox-store.js');
await loadModule('shared/outbox-mirror.js');
// Counts waiting scores that meet newer ones; attaches only to a loaded outbox.
await loadModule('shared/overwrite-count.js');
// One trim rule for typed answers, and an added item's place in a try (migration 2026120702); calc.js uses it.
await loadModule('shared/quiz-try-rules.js');
await loadModule('shared/calc.js');
await loadModule('teacher/calc-scale.js');
await loadModule('shared/grade-state.js');
await loadModule('shared/grader.js');
await loadModule('shared/grader-quiz.js');
await loadModule('shared/quiz-piece.js');
await loadModule('shared/rubric-draft.js');
await loadModule('shared/rubric-checks.js');
await loadModule('shared/rubric-comments.js');
await loadModule('shared/rubric-scale.js');
await loadModule('shared/core-self.js');
await loadModule('shared/student-view.js');
// Photos: shrinking and the queue that keeps them (Add Work in the grader).
await loadModule('shared/photo-shrink.js');
await loadModule('shared/quiz-picture-shrink.js');
await loadModule('shared/photo-queue.js');
// The PDF reader (pdf.js is fetched only when a PDF is opened).
await loadModule('shared/photo-readers.js');
// A teacher's files made into pages of work (Add Work, the row's +).
await loadModule('shared/add-work-files.js');
await loadModule('shared/name-match.js');
// Pictures of student work through one helper (S14-T1).
await loadModule('shared/work-thumbs.js');
// Mark Up: drawing over a page of student work (S9).
await loadModule('shared/markup-draw.js');
await loadModule('shared/markup-paint.js');
await loadModule('s/rubric-whole.js');
await loadModule('s/work-marks.js');
await loadModule('s/page-work.js');
await loadModule('s/fb-rubric-grid.js');
await loadModule('s/fb-rubric.js');
await loadModule('s/page-reflections.js');
await loadModule('s/page-view.js');
// A handout's pages on a card still to do, to swipe through.
await loadModule('s/page-carousel.js');
// Bulletins on the student's page, as teacher/app.html loads it for Preview as Student (B1d).
await loadModule('s/bulletins-tabs.js');
await loadModule('s/bulletins-view.js');
// The recording cards' dates, states and comment marks (student page, slice A4).
await loadModule('s/rec-card-model.js');
await loadModule('teacher/focus-back.js');
await loadModule('teacher/keep-dom.js');
await loadModule('teacher/sidebar-keep.js');
await loadModule('shared/app-badge.js');
await loadModule('shared/app-badge-teacher.js');
await loadModule('teacher/ui.js');
await loadModule('teacher/markup.js');
await loadModule('teacher/report-scores.js');
await loadModule('teacher/drafts-before-print.js');
await loadModule('teacher/report-blocks.js');
await loadModule('teacher/report-response.js');
await loadModule('teacher/report-legend.js');
await loadModule('teacher/report-student-page.js');
await loadModule('teacher/report-sheets.js');
await loadModule('teacher/report-issues.js');
await loadModule('shared/comment-bank.js');
await loadModule('teacher/comment-realiser.js');
await loadModule('teacher/comment-lint.js');
await loadModule('shared/bank-comment.js');
await loadModule('shared/bank-sets.js');
await loadModule('teacher/comment-bank-habits.js');
await loadModule('teacher/comment-bank.js');
await loadModule('teacher/comment-personal.js');
await loadModule('teacher/report-qn-browse-cases.js');
await loadModule('teacher/report-qn-voice-observations.js');
await loadModule('teacher/report-qn-motion.js');
await loadModule('teacher/report-wc-parts.js');
await loadModule('teacher/report-wc-look.js');
await loadModule('teacher/report-wc-boxes-more.js');
await loadModule('teacher/report-wc-boxes.js');
await loadModule('teacher/report-wc-habits.js');
await loadModule('teacher/report-wc-draw.js');
await loadModule('teacher/report-wc-comment.js');
await loadModule('teacher/report-wc-class.js');
await loadModule('teacher/report-wc-card.js');
await loadModule('teacher/report-wc-host.js');
await loadModule('teacher/report-wc-env.js');
await loadModule('teacher/report-wc-act.js');
await loadModule('teacher/report-wc.js');
await loadModule('teacher/report-toolbar.js');
await loadModule('teacher/report-questionnaire.js');
// Write Comments' boxes start closed but Work Habits; a test that reads a box's facts opens them all.
globalThis.wcOpenAll = () => {
  ReportWcParts.ORDER.forEach(k => {
    ReportWc.ui.open[k] = true;
  });
};
await loadModule('teacher/grade-report.js');
await loadModule('teacher/report-one.js');
await loadModule('teacher/report-preview.js');
load('vendor/qrcode.js');
await loadModule('shared/questionnaire-templates.js');
await loadModule('shared/questionnaires.js');
await loadModule('teacher/qr-slips.js');
await loadModule('teacher/question-cards.js');
// Fill in the Blanks: its answer read one way (shared), and the student page's blanks.
await loadModule('shared/quiz-blanks.js');
await loadModule('s/quiz-blanks.js');
await loadModule('shared/quiz-match.js');
await loadModule('s/quiz-match.js');
await loadModule('shared/quiz-order.js');
await loadModule('s/quiz-order.js');
await loadModule('shared/quiz-number.js');
await loadModule('s/quiz-number.js');
await loadModule('s/quiz-picture.js');
await loadModule('s/quiz-passage.js');
await loadModule('s/quiz-level.js');
await loadModule('s/quiz-changed.js');
await loadModule('s/quiz-changed-demo.js');
await loadModule('shared/data-quiz-kinds.js');
await loadModule('shared/data-quiz-passages.js');
await loadModule('shared/data-quiz-read.js');
await loadModule('shared/data-quizzes.js');
await loadModule('shared/data-quiz-pictures.js');
await loadModule('shared/data-quiz-pictures-send.js');
await loadModule('shared/data-quiz-tries.js');
await loadModule('shared/data-quiz-overrides.js');
await loadModule('shared/data-quiz-later.js');
await loadModule('shared/data-quiz-fix.js');
await loadModule('teacher/quiz-card-draw.js');
await loadModule('teacher/quiz-creator.js');
await loadModule('teacher/quiz-creator-keys.js');
await loadModule('teacher/quiz-creator-edit.js');
await loadModule('teacher/quiz-creator-short.js');
await loadModule('teacher/quiz-creator-blanks.js');
await loadModule('teacher/quiz-creator-match.js');
await loadModule('teacher/quiz-creator-order.js');
await loadModule('teacher/quiz-creator-number.js');
await loadModule('teacher/quiz-creator-level.js');
await loadModule('teacher/quiz-creator-passage.js');
await loadModule('teacher/quiz-creator-passage-draw.js');
await loadModule('teacher/quiz-creator-picture.js');
await loadModule('teacher/quiz-creator-side.js');
await loadModule('teacher/quiz-creator-draw.js');
await loadModule('teacher/quiz-glide.js');
await loadModule('teacher/quiz-builder.js');
await loadModule('teacher/quiz-results-same.js');
await loadModule('teacher/quiz-results.js');
await loadModule('teacher/quiz-card-line.js');
await loadModule('teacher/quiz-card-grade-draw.js');
await loadModule('teacher/quiz-card-kit.js');
await loadModule('teacher/quiz-card-level.js');
await loadModule('teacher/quiz-card-grade-answers.js');
await loadModule('teacher/quiz-card-grade.js');
await loadModule('teacher/quiz-card-later.js');
await loadModule('teacher/quiz-card-fix.js');
await loadModule('teacher/quiz-card-groups.js');
await loadModule('teacher/quiz-card-override.js');
await loadModule('teacher/quiz-card-question-draw.js');
await loadModule('teacher/quiz-card-question-open.js');
await loadModule('teacher/quiz-card-question.js');
await loadModule('teacher/quiz-card-question-pointer.js');
await loadModule('teacher/quiz-card-update.js');
await loadModule('teacher/quiz-card-undo.js');
await loadModule('teacher/quiz-card-competency.js');
await loadModule('teacher/quiz-card-observe.js');
await loadModule('teacher/class-results-quiz.js');
await loadModule('teacher/cm-questionnaires.js');
await loadModule('teacher/card-show.js');
await loadModule('teacher/student-cards.js');
await loadModule('teacher/student-page-students.js');
// Your Competencies on the Overview, and the ranking the Competencies tab's line shares.
await loadModule('teacher/student-comps.js');
await loadModule('teacher/preview-send.js');
await loadModule('teacher/preview-student.js');
await loadModule('teacher/view-as-student.js');
await loadModule('teacher/cm-student-page.js');
await loadModule('shared/student-voice.js');
await loadModule('teacher/learner-profile.js');
await loadModule('shared/loading-screen.js');
await loadModule('shared/backup-restore.js');
await loadModule('teacher/cm-roster-dates.js');
await loadModule('teacher/cm-roster-file.js');
await loadModule('teacher/cm-block-picker.js');
await loadModule('teacher/cm-std-help.js');
await loadModule('teacher/cm-keep-draw.js');
await loadModule('teacher/cm-keep-menu.js');
await loadModule('teacher/cm-terms-start.js');
await loadModule('teacher/cm-terms.js');
await loadModule('teacher/cm-grading-bars.js');
await loadModule('teacher/cm-pts-model.js');
await loadModule('teacher/cm-pts-ruler.js');
await loadModule('teacher/cm-pts-edit.js');
await loadModule('teacher/cm-pct-view.js');
await loadModule('teacher/cm-pct-edit.js');
await loadModule('teacher/cm-pts-save.js');
await loadModule('teacher/cm-pts-pointer.js');
await loadModule('teacher/cm-students.js');
await loadModule('teacher/cm-roster-import.js');
await loadModule('teacher/cm-import-pronouns.js');
await loadModule('teacher/cm-guardians.js');
await loadModule('teacher/cm-other-classes.js');
await loadModule('teacher/cm-grading.js');
await loadModule('teacher/cm-wizard.js');
await loadModule('teacher/cm-edit-actions.js');
await loadModule('teacher/cm-class-actions.js');
await loadModule('teacher/cm-curriculum.js');
await loadModule('teacher/cm-dispatch.js');
await loadModule('teacher/cm-competency-edit.js');
await loadModule('teacher/cm-relink.js');
await loadModule('teacher/cm-competency-import.js');
await loadModule('teacher/cm-withdrawn.js');
await loadModule('teacher/cm-competency-cards.js');
await loadModule('teacher/dash-class-manager.js');
await loadModule('teacher/dash-inbox-questions.js');
await loadModule('teacher/dash-row-fit.js');
await loadModule('teacher/dash-notes-need.js');
await loadModule('teacher/dash-row-size.js');
await loadModule('teacher/dash-coming-up.js');
await loadModule('teacher/dash-overview.js');
await loadModule('teacher/dash-competencies.js');
await loadModule('teacher/dash-recent.js');
await loadModule('teacher/bulletins-format.js');
await loadModule('teacher/dash-bulletins-strip.js');
await loadModule('teacher/dash-bulletins.js');
await loadModule('teacher/dash-inbox-model.js');
await loadModule('teacher/dash-inbox.js');
await loadModule('teacher/dash-inbox-drop.js');
await loadModule('teacher/dash-inbox-quiz.js');
await loadModule('teacher/dash-inbox-queue.js');
await loadModule('teacher/dash-inbox-stacks.js');
await loadModule('teacher/dash-inbox-targets.js');
await loadModule('teacher/dash-observations.js');
await loadModule('teacher/obs-roster.js');
await loadModule('teacher/obs-toolbar.js');
await loadModule('teacher/dash-student-cards.js');
await loadModule('teacher/dash-insights.js');
await loadModule('teacher/assign-collab.js');
await loadModule('teacher/assessment-copy.js');
await loadModule('teacher/factor-field.js');
await loadModule('teacher/rubric-words.js');
await loadModule('teacher/rubric-guard.js');
await loadModule('shared/obs-capture.js');
await loadModule('shared/obs-card.js');
await loadModule('shared/obs-follow-ups.js');
await loadModule('teacher/student-evidence.js');
await loadModule('teacher/competency-evidence.js');
await loadModule('shared/work-viewer.js');
await loadModule('shared/writing-model.js');
await loadModule('shared/writing-marks-rule.js');
await loadModule('shared/writing-rule.js');
await loadModule('shared/writing-html.js');
await loadModule('shared/writing-work.js');
await loadModule('shared/kept-file.js');
await loadModule('shared/work-glance.js');
await loadModule('shared/work-wall.js');
await loadModule('teacher/student-overrides.js');
await loadModule('teacher/print-box.js');
await loadModule('teacher/print-box-bind.js');
await loadModule('teacher/rubric-print-controls.js');
await loadModule('teacher/rubric-print.js');
await loadModule('teacher/work-rubric-card.js');
await loadModule('teacher/add-work-stage.js');
await loadModule('teacher/add-work-targets.js');
await loadModule('teacher/add-work-split-model.js');
await loadModule('teacher/add-work-split.js');
await loadModule('teacher/add-work-page-view.js');
await loadModule('teacher/add-work-split-setup.js');
await loadModule('teacher/add-work-split-move.js');
await loadModule('teacher/add-work-split-turn.js');
await loadModule('teacher/add-work-class.js');
await loadModule('teacher/add-work-tray.js');
await loadModule('teacher/add-work-two-classes.js');
await loadModule('shared/competency-wording.js');
await loadModule('teacher/report-feedback.js');
await loadModule('teacher/report-feedback-cards.js');
await loadModule('teacher/report-feedback-recording.js');
await loadModule('teacher/grades-print.js');
await loadModule('teacher/rubric-library.js');
await loadModule('teacher/rubric-bank.js');
await loadModule('teacher/grading-setup-copy.js');
await loadModule('teacher/grading-setup-copy-dialog.js');
await loadModule('teacher/assign-show.js');
await loadModule('teacher/assign-toolbar.js');
await loadModule('teacher/assign-views.js');
await loadModule('teacher/grade-change.js');
await loadModule('teacher/assign-list-work.js');
await loadModule('teacher/student-list-keep.js');
await loadModule('teacher/assign-list-bulk.js');
await loadModule('teacher/assign-list.js');
await loadModule('teacher/assign-calendar-layout.js');
await loadModule('teacher/assign-calendar-draw.js');
await loadModule('teacher/assign-calendar-form.js');
await loadModule('teacher/assign-calendar-rules.js');
await loadModule('teacher/assign-calendar-bars.js');
await loadModule('teacher/assign-calendar-save.js');
await loadModule('teacher/assign-calendar-edit.js');
await loadModule('teacher/assign-calendar-selbar.js');
await loadModule('teacher/assign-calendar-drag.js');
await loadModule('teacher/assign-calendar-events.js');
await loadModule('teacher/assign-calendar-keep.js');
await loadModule('teacher/assign-calendar-menu.js');
await loadModule('teacher/assign-calendar-actions.js');
await loadModule('teacher/assign-calendar-act.js');
await loadModule('teacher/assign-calendar-days.js');
await loadModule('teacher/assign-calendar-new.js');
await loadModule('teacher/assign-calendar-menu-events.js');
await loadModule('teacher/assign-calendar.js');
await loadModule('teacher/assign-revisions.js');
await loadModule('teacher/grader-top.js');
await loadModule('teacher/grader-view.js');
await loadModule('teacher/grader-pages.js');
await loadModule('teacher/writing-marks.js');
await loadModule('teacher/writing-comments-view.js');
await loadModule('teacher/writing-comments.js');
await loadModule('teacher/grader-tools.js');
await loadModule('teacher/grader-foot.js');
await loadModule('teacher/grader-divider.js');
await loadModule('teacher/grader-pan.js');
await loadModule('teacher/grader-audio-model.js');
await loadModule('teacher/grader-audio-group-model.js');
await loadModule('teacher/grader-audio-keymap.js');
await loadModule('teacher/grader-audio-html.js');
await loadModule('teacher/grader-audio.js');
await loadModule('teacher/grader-audio-comments.js');
await loadModule('teacher/grader-audio-play.js');
await loadModule('teacher/grader-audio-link.js');
await loadModule('teacher/grader-audio-again.js');
await loadModule('teacher/grader-audio-group.js');
await loadModule('teacher/grader-audio-events.js');
await loadModule('teacher/grader-audio-keys.js');
await loadModule('teacher/assign-grader-work.js');
await loadModule('teacher/assign-returns.js');
await loadModule('teacher/assign-grader-notes.js');
await loadModule('teacher/assign-audio-model.js');
await loadModule('teacher/assign-audio-wave.js');
await loadModule('teacher/assign-audio.js');
await loadModule('teacher/assign-audio-play.js');
await loadModule('teacher/assign-audio-bar.js');
await loadModule('teacher/assign-audio-inbox.js');
await loadModule('teacher/assign-audio-events.js');
await loadModule('teacher/assign-grader-queue.js');
await loadModule('teacher/grader-group-rows-kinds.js');
await loadModule('teacher/grader-group-rows-notes.js');
await loadModule('teacher/grader-group-rows.js');
await loadModule('teacher/grader-group-rows-draw.js');
await loadModule('teacher/grader-group-rows-act.js');
await loadModule('teacher/grader-group-rows-back.js');
await loadModule('teacher/assign-grader-parts.js');
await loadModule('teacher/assign-grader-dialog.js');
await loadModule('teacher/assign-grader-keys.js');
await loadModule('teacher/assign-comment-popover.js');
await loadModule('teacher/assign-rubric-grading.js');
await loadModule('teacher/assign-group-lines.js');
await loadModule('teacher/assign-block-return.js');
await loadModule('teacher/assign-levels.js');
await loadModule('teacher/assign-ledger.js');
await loadModule('teacher/assign-dibels.js');
await loadModule('teacher/assign-inputs.js');
await loadModule('teacher/assign-drag-events.js');
await loadModule('teacher/assign-card-open.js');
await loadModule('teacher/assign-cards.js');
await loadModule('teacher/assign-card-list.js');
await loadModule('teacher/assign-focus.js');
await loadModule('teacher/assign-modules.js');
await loadModule('teacher/assign-rubric-editor.js');
await loadModule('teacher/assign-rubric-criteria.js');
await loadModule('teacher/assign-past.js');
await loadModule('teacher/assign-crud.js');
await loadModule('teacher/assign-copy-class-view.js');
await loadModule('teacher/assign-copy-class.js');
await loadModule('teacher/assign-blank-rubric.js');
await loadModule('teacher/assign-form-rubric.js');
await loadModule('teacher/assign-form-checks.js');
await loadModule('teacher/assign-form-helpers.js');
await loadModule('teacher/assign-form-rec.js');
await loadModule('teacher/assign-form-card.js');
await loadModule('teacher/assign-form-peek.js');
await loadModule('teacher/assign-form-groups.js');
await loadModule('teacher/assign-form-each.js');
await loadModule('teacher/assign-form-each-save.js');
await loadModule('teacher/assign-form-work.js');
await loadModule('teacher/assign-form.js');
await loadModule('teacher/assign-form-tips.js');
await loadModule('teacher/assign-draft.js');
await loadModule('teacher/assessment-type-field.js');
await loadModule('teacher/add-from-class.js');
await loadModule('teacher/card-menu.js');
await loadModule('teacher/assign-competency-picker.js');
await loadModule('teacher/student-edit-dialog.js');
await loadModule('teacher/student-groups.js');
await loadModule('teacher/student-outlook.js');
await loadModule('teacher/gradebook-chrome.js');
await loadModule('teacher/gradebook-name-width.js');
await loadModule('teacher/gradebook-student-menu.js');
await loadModule('teacher/gradebook-toolbar.js');
await loadModule('teacher/top-bar.js');
await loadModule('teacher/router-held-press.js');
await loadModule('teacher/router-imports.js');
await loadModule('teacher/router.js');

// Restore real setTimeout after loading (tests may need it)
globalThis.setTimeout = _realSetTimeout;

// The server-state baseline (shared/data.js) is per-session memory; each test
// starts a fresh session alongside its cleared localStorage and cache.
beforeEach(() => {
  _serverState = {};
  _localWrites = {};
  _refreshState = {};
  _refusalsReported = {}; // the refusals already reported to Sentry this page load
  _keptText = {}; // the fourth piece of per-session memory: each tab's own copy of scores and statuses
  _scoresApart = {}; // and whether a class's scores in memory may have parted from that copy
  wcOpenAll();
});
