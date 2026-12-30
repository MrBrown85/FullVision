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
import { desktopTestFiles } from './helpers/entry-files.js';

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
// way the browser does between tabs. A test that loads shared/offline-queue.ts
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
// with its AbortSignal. shared/offline-queue.ts elects the sending tab with it.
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
// A saved class copy read before ClassCopies.ready() has read it throws here, and answers null in the app, so a reader
// that runs too early fails a test instead of drawing an empty class (docs/plans/class-copies-indexeddb-plan.md).
globalThis.__FV_COPIES_STRICT = true;
// Override setTimeout to prevent teacher/ui.ts _populateDockUser from firing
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

// Page module stubs (required by teacher/router.ts)
['PageDashboard', 'PageAssignments', 'PageStudent', 'PageGradebook', 'PageObservations', 'PageReports'].forEach(p => {
  globalThis[p] = { init() {}, destroy() {} };
});

// Boot dependency stubs (required by teacher/router.ts boot())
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

// Demo Mode's class (DEFAULT_COURSES, LEARNING_MAP) lives in seed-data.js.
// Only those two are taken from it here, run inside a function so nothing
// else of the file becomes global: seeding stays the stub above, and a test
// that wants the sample class runs seed-data.js and seedIfNeeded itself.
// The file is a module: its bridge (Object.assign(window, …)) writes to a
// window of the function's own, which reads through to the real one.
function seedClass() {
  Object.assign(
    globalThis,
    runInThisContext(
      '(function (window) {\n' +
        appSource(resolve(root, 'shared/seed-data.js')) +
        '\nreturn { DEFAULT_COURSES: DEFAULT_COURSES, LEARNING_MAP: LEARNING_MAP };\n})(Object.create(globalThis))',
      { filename: 'shared/seed-data.js' },
    ),
  );
}
// The desktop's files, in the order teacher/app.html runs them, less those left out, then what it loads later
// (tests/helpers/entry-files.js desktopTestFiles, which says why). A new desktop file is an import line in
// teacher/entry.js, and the tests load it with no line here.
/* One await between files, which the browser's entry does not give (it runs every file in one go, microtasks after
   the last): a file that, as it loads, depends on a promise another file settles would pass here and fail in the
   browser. The browser specs catch that; docs/testing.md says so. */
for (const file of desktopTestFiles()) {
  await (file.startsWith('vendor/') ? load(file) : loadModule(file));
  // Demo Mode's class, where it always came: right after line-icons-more.js.
  if (file === 'shared/line-icons-more.ts') seedClass();
}

// Step 2 of the server move exports its names and puts none on window (the count of bridged names only falls). A
// test reads them here, and so does a file a test runs as text, whose imports are taken out (helpers/app-source.js).
for (const file of ['server-copy', 'data-no-school', 'data-quiz-written', 'data-bank-review'])
  Object.assign(globalThis, await loadModule('shared/' + file + '.js'));
// The same for shared/app-level.ts (the app's number), which shared/supabase.ts imports.
Object.assign(globalThis, await loadModule('shared/app-level.ts'));
for (const file of ['auth-check', 'session-ended', 'outbox-aside'])
  Object.assign(globalThis, await loadModule('shared/' + file + '.ts'));
// The same for shared/quiz-model.ts (what a quiz's answers come to), which the sample class and To Grade import.
Object.assign(globalThis, await loadModule('shared/quiz-model.ts'));
// The same for teacher/held-score.ts (a score kept under Missing or Excused), which the grader imports.
Object.assign(globalThis, await loadModule('teacher/held-score.ts'));
// The same for teacher/take-back-ui.ts (Take Back in the menus), which the gradebook imports.
Object.assign(globalThis, await loadModule('teacher/take-back-ui.ts'));
// The same for shared/points-typed.ts (a typed number that can't be a score), which every score box imports.
Object.assign(globalThis, await loadModule('shared/points-typed.ts'));
// The same for shared/blank-cells.ts (Mark Blank Cells Missing or Excused), which the gradebook imports.
Object.assign(globalThis, await loadModule('shared/blank-cells.ts'));
// The same for shared/row-marks.ts (Mark Missing, Excuse and Clear on a student's row), which the name menu imports.
Object.assign(globalThis, await loadModule('shared/row-marks.ts'));
// The same for shared/student-card.ts (what the card on a student's name says), which student-outlook.ts imports.
Object.assign(globalThis, await loadModule('shared/student-card.ts'));
// The same for shared/unfinished.ts (what a sign-in that ends leaves), which shared/supabase.ts imports.
Object.assign(globalThis, await loadModule('shared/unfinished.ts'));
// The same for shared/work-habits.ts (the six habits' names) and shared/all-my-data.ts (Download All My Data's file).
Object.assign(globalThis, await loadModule('shared/work-habits.ts'), await loadModule('shared/all-my-data.ts'));
// And how a comment names a skill, which shared/comment-bank-engine.ts reads.
Object.assign(globalThis, await loadModule('shared/comment-skill-words.ts'));
Object.assign(globalThis, await loadModule('shared/comment-bank-families.ts'));
// And what a comment is told of a class: from today's data layer, or from the new one.
Object.assign(globalThis, await loadModule('shared/comment-source.ts'), await loadModule('shared/comment-today.ts'));

// Write Comments' boxes start closed but Work Habits; a test that reads a box's facts opens them all.
globalThis.wcOpenAll = () => {
  ReportWcParts.ORDER.forEach(k => {
    ReportWc.ui.open[k] = true;
  });
};

// Restore real setTimeout after loading (tests may need it)
globalThis.setTimeout = _realSetTimeout;

// The server-state baseline (shared/data.ts) is per-session memory; each test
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
