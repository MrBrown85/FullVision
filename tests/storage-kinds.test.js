/* The table of what the app keeps in localStorage (shared/storage-kinds.ts), held to the source, and the saved
   copies' one doorway (shared/class-copies.ts): no other file reads, writes, removes or looks through a copy's key.
   tests/helpers/storage-keys.js finds every use of localStorage in the app and works out its key. */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { CLASS_ONLY_HERE, COPIES, STORAGE_KINDS, storageRowOf } from '../shared/storage-kinds.ts';
import { appFiles, storageUses } from './helpers/storage-keys.js';

const ROOT = resolve(__dirname, '..');
const DOORWAY = 'shared/class-copies.ts';

/* Uses whose key the source does not spell out, or that look through every key: how many in each place, and what they
   may reach. A new one fails the test below, in a new place or a listed one: name the key where it is used, or read
   it here, count it and say why it cannot be a copy's. */
const BY_HAND = {
  // The data layer's own reader and writer. A copy comes to them through the doorway (_readCopy, _saveCopy).
  'shared/data-local-copies.ts: _safeParseLS': [1, 'its callers are read as uses themselves'],
  'shared/data-local-copies.ts: save': [1, '_safeLSSet, whose callers are read as uses themselves'],
  'shared/data-local-copies.ts: _readCopy': [1, 'the key is the doorway’s, and so is the read'],
  'shared/data-local-copies.ts: _saveCopy': [1, 'the key is the doorway’s, and so is the write'],
  'shared/data-utilities.ts: _read': [1, 'its callers are the grader’s and the calendar’s view settings'],
  'shared/data-term-ratings.ts: getViewPref': [1, 'the new app’s view settings, each by its whole name (data-api/)'],
  'shared/data-courses-terms.ts: _clearCourseLocalState': [
    1,
    'CLASS_ONLY_HERE in shared/storage-kinds.ts, held to the table below',
  ],
  // Wipes: the copies go through the doorway first, then everything else by how its key starts.
  'shared/data-landing.ts: _removeLocalKeys': [3, 'a class gone, a copy evicted or purged, another teacher'],
  'shared/data-demo.ts: leaveDemoMode': [2, 'ClassCopies.clear, then every gb- key'],
  'shared/dead-leftovers.ts: remove': [3, 'gb-mig-bak-: old backups nothing reads, removed at start-up'],
  'shared/sign-in.ts: startDemoMode': [2, 'ClassCopies.clear, then every gb- key'],
  // Sign-out and leaving Demo Mode from the sign-in code remove every gb- key, the copies with them, as before. A
  // backend other than localStorage needs ClassCopies.clear() here first (slice 2).
  'shared/supabase.ts: _leaveDemoMode': [3, 'every gb- key'],
  'shared/supabase.ts: _removeSavedClassData': [3, 'every gb- key'],
  'shared/supabase.ts: _clearDeviceData': [3, 'every key of the app'],
  // Looks for keys that are only here, by how they start.
  'shared/data-bulletins-queue.ts: _bltAllQueued': [3, 'gb-bulletins-pending-'],
  'shared/data-quiz-pictures.ts: classes': [2, 'gb-quiz-pictures-'],
  'shared/data-quizzes.ts: _quizUnsentFind': [2, 'gb-quiz-unsent-'],
  'shared/data-scan-labels.ts: _demoScanCodesTaken': [2, 'gb-scan-labels-'],
  'shared/data-student-cards.ts: _dropOldCardCodes': [2, 'gb-student-cards-'],
  // Counts what is only on this device, and the size of every key by its kind; a copy is read through the doorway.
  // Suggested for Your Bank: one report's sheet is written under the key its reader worked out, and a student's new
  // id is put into every report of the class (the keys that start gb-bank-suggest:<class>:).
  'shared/data-bank-review.ts: _keepSheet': [1, 'gb-bank-suggest: and gb-bank-suggest-demo:'],
  'shared/data-bank-review.ts: _bankReviewRekeyed': [2, 'gb-bank-suggest:<class>:'],
  'shared/device-only-held.ts: countStorage': [3, 'every key; a copy through ClassCopies.get'],
  // The outbox and its tab lease: fv-sync-queue-v1, fv-sync-dead-letter-v1, fv-oq-j:, and the sign-in (sb-).
  'shared/offline-queue.ts: savedUser': [3, 'sb-…-auth-token'],
  'shared/offline-queue.ts: read': [1, 'the outbox'],
  'shared/offline-queue.ts: save': [1, 'the outbox'],
  'shared/offline-queue.ts: clear': [2, 'the outbox'],
  'shared/outbox-notes.ts: all': [5, 'fv-oq-j:'],
  'shared/outbox-old.ts: lockFree': [1, 'fv-sync-owner-v1'],
  'shared/outbox-old.ts: readOld': [2, 'the outbox'],
  'shared/outbox-old.ts: dropOld': [4, 'the outbox'],
  'shared/outbox-old.ts: putBack': [2, 'the outbox'],
  'shared/outbox-store.ts: readText': [2, 'the outbox'],
  'shared/outbox-store.ts: writeList': [1, 'the outbox'],
  'shared/outbox-store.ts: clearLocal': [1, 'the outbox'],
  'index.html: (top)': [1, 'is anyone signed in: sb-…-auth-token or gb-demo-mode'],
  // View settings.
  'teacher-mobile/sweep.ts: readSkipped': [1, 'gb-sweep-skipped-'],
  'teacher-mobile/sweep.ts: writeSkipped': [5, 'gb-sweep-skipped-'],
  // Demo Mode's student page is handed localStorage; s/student-data.ts reads two keys of it, found there.
  's/app.ts: demoPage': [2, 'gb-student-page-options-sci8'],
  's/app.ts: demoCard': [1, 'gb-student-page-options-sci8'],
  's/app.ts: startDemo': [1, 'gb-student-page-options-sci8'],
  's/bulletins-demo.ts: demoList': [1, 'gb-bulletins-sci8'],
  's/home-screen-card.ts: draw': [1, 'sp-a2hs-dismissed'],
};

/* View settings only the old computer app kept, in teacher/. Their rows can leave shared/storage-kinds.ts with it, and
   this list then empties; a device that ran it may still hold them. */
const OLD_PAGE_ONLY = [
  'fv-add-from-',
  'fv-obs-view',
  'fv-tq-habit-keep',
  'gb-client-errors',
  'rubric-bank-selected',
  'td-help-open',
];

/** Can this key, or how it starts, be a copy's? */
const mayBeCopy = ({ text, whole }) =>
  (storageRowOf(text) || {}).kind === 'copy' ||
  (!whole && STORAGE_KINDS.some(row => row.kind === 'copy' && row.key.startsWith(text)));
const place = use => use.file + ': ' + use.fn;

/** What breaks the rules in `files`: uses of a copy's key outside the doorway, keys not in the table, and places
 * whose key cannot be worked out. */
function problems(files) {
  const uses = storageUses(files).filter(use => use.file !== DOORWAY);
  const where = use => use.file + ':' + use.line + ' (' + use.fn + ')';
  return {
    uses,
    copies: uses.filter(use => use.keys.some(mayBeCopy)).map(where),
    unlisted: uses.flatMap(use =>
      use.keys.filter(key => !mayBeCopy(key) && !storageRowOf(key.text)).map(key => key.text + ' at ' + where(use)),
    ),
    unknown: uses
      .filter(use => use.unknown || !use.keys.length)
      .reduce(
        (n, use) => ({ ...n, [place(use)]: (n[place(use)] || 0) + 1 }),
        /** @type {Record<string, number>} */ ({}),
      ),
  };
}

const FILES = appFiles(ROOT);
const app = problems(FILES);
// Beside a file made up for a test: the one whose small reader (_read) other files call.
const HELPERS = FILES.filter(f => f.file === 'shared/data-utilities.ts');

describe('the table of what the app keeps in localStorage', () => {
  it('has every key the app uses', () => {
    expect(app.unlisted).toEqual([]);
  });

  it('has no row for a key the app no longer uses', () => {
    // The new app keeps things of its own through its door (data-api/), such as a class half made in New Class.
    const door = readdirSync(resolve(ROOT, 'data-api'))
      .filter(name => name.endsWith('.ts'))
      .map(name => readFileSync(resolve(ROOT, 'data-api', name), 'utf-8'));
    const source = FILES.filter(f => !/storage-kinds/.test(f.file))
      .map(f => f.source)
      .concat(door)
      .join('\n');
    // comment-personal.js writes -demo and the colon apart from the key's start.
    const start = key => key.replace(/(-demo)?:?$/, '');
    // data-api/dashboardChoices.ts puts fv-dash- before the choice's own name.
    const names = row => (row.key?.startsWith('fv-dash-') ? "'" + start(row.key).slice(8) + "'" : start(row.key));
    const used = row => source.includes(row.part ? "'" + row.part + "'" : names(row));
    expect(
      STORAGE_KINDS.filter(row => !used(row))
        .map(row => row.key)
        .sort(),
    ).toEqual(OLD_PAGE_ONLY);
  });

  it('has each key once, and finds the longest', () => {
    const keys = STORAGE_KINDS.map(row => row.key);
    expect(keys.length).toBe(new Set(keys).size);
    const kind = key => (storageRowOf(key) || {}).kind;
    expect(kind('gb-scores-sci8')).toBe('copy');
    expect(kind('gb-bulletins-pending-sci8')).toBe('only-here');
    expect(kind('gb-comment-templates')).toBe('copy');
    expect(kind('gb-comment-templates-removed')).toBe('only-here');
    expect(kind('gb-mig-bak-statuses-sci8')).toBe('only-here');
    expect(kind('gb-config')).toBe('view');
    expect(kind('gb-configs')).toBeUndefined();
  });

  // The server move, step 1: self-assessments and goal dates are sent and read back with every class load.
  it('self-assessments and goal dates are plain copies; what the first read set aside is only here', () => {
    const row = key => storageRowOf(key) || {};
    const CLASS = 'e0000000-0000-4000-8000-000000000001';
    ['core-self', 'goal-dates'].forEach(part => {
      const copy = COPIES.find(c => c.part === part);
      expect(copy.load, part).toMatch(/^list_course_.*with every class load$/);
      expect(copy.has, part + ' holds nothing the server lacks').toBeUndefined();
      expect(row('gb-' + part + '-' + CLASS).kind, part).toBe('copy');
    });
    // The longer key wins: a set-aside is not taken for the copy it came from.
    expect(row('gb-core-self-held-' + CLASS).kind).toBe('only-here');
    expect(row('gb-goal-dates-held-' + CLASS).kind).toBe('only-here');
    // Deleting a class leaves them (nothing is deleted from a device in this step).
    expect(CLASS_ONLY_HERE).not.toContain('gb-core-self-held-');
    expect(CLASS_ONLY_HERE).not.toContain('gb-goal-dates-held-');
    // The note that a first send was made holds no teacher work.
    expect(row('fv-sent-up:' + CLASS + ':report-config').kind).toBe('view');
  });

  it('names, for every copy, the load that brings it back', () => {
    COPIES.forEach(row => expect(row.load, row.part).toMatch(/get_class_bundle|list_|written with each load/));
  });

  it('has every field a class is saved in as a copy', () => {
    const parts = COPIES.filter(row => row.of === 'class').map(row => row.part);
    Object.values(_DATA_KEYS).forEach(part => expect(parts).toContain(part));
  });

  it('calls what a deleted class leaves on this device, beside its copies, only here', () => {
    CLASS_ONLY_HERE.forEach(key => expect((storageRowOf(key + 'x') || {}).kind, key).toBe('only-here'));
  });
});

describe('a saved copy is reached only through shared/class-copies.ts', () => {
  it('in every app file', () => {
    expect(app.copies, 'read and save a copy with ClassCopies, _readCopy or _saveCopy').toEqual([]);
  });

  it('and every key that cannot be worked out is listed, with what it may be', () => {
    expect(app.unknown).toEqual(Object.fromEntries(Object.entries(BY_HAND).map(([where, [n]]) => [where, n])));
  });

  it('fails for a file that goes round it, however the key is written', () => {
    const round = {
      'a read': "export const f = cid => localStorage.getItem('gb-scores-' + cid);",
      'a write': 'export const f = (cid, t) => localStorage.setItem(`gb-statuses-${cid}`, t);',
      'a removal': "export const f = () => window.localStorage.removeItem('gb-rubrics-sci8');",
      "the teacher's list": "export const f = () => localStorage.getItem('gb-courses');",
      'a prefix kept in a name':
        "const KEY = 'gb-withdrawn-';\nexport const f = cid => localStorage.getItem(KEY + cid);",
      'a key worked out by a function':
        "const key = cid => 'gb-goals-' + cid;\nexport const f = cid => localStorage.getItem(key(cid));",
      'a key handed to a helper':
        "function get(k) {\n  return localStorage.getItem(k);\n}\nexport const f = cid => get('gb-flags-' + cid);",
      'a part from the field list': "export const f = (p, cid) => localStorage.getItem('gb-' + p + '-' + cid);",
      'the data layer’s reader': "export const f = cid => _safeParseLS('gb-notes-' + cid, {});",
      'the data layer’s writer': "export const f = (cid, t) => _safeLSSet('gb-modules-' + cid, t);",
      'the small reader': "export const f = cid => _read('gb-overrides-' + cid);",
      'a store handed on': "export const f = (store, cid) => store.getItem('gb-students-' + cid);",
    };
    Object.entries(round).forEach(([how, source]) => {
      const bad = { file: 'shared/goes-round.js', source };
      expect(problems([...HELPERS, bad]).copies, how).not.toEqual([]);
    });
  });

  it('and for a key handed to a helper inside another file’s wrapper, which that file calls too', () => {
    const wrapper = {
      file: 'shared/wrapper.js',
      source:
        "export const B = (function () {\n  function _rd(k) {\n    return localStorage.getItem(k);\n  }\n  _rd('gb-config');\n  return { _rd };\n})();",
    };
    const bad = { file: 'shared/goes-round.js', source: "export const f = cid => B._rd('gb-scores-' + cid);" };
    expect(problems([...HELPERS, wrapper, bad]).copies).toEqual(['shared/wrapper.js:3 (_rd)']);
  });

  it('and for one that looks through every key', () => {
    const round = {
      'key by key':
        'export function f() {\n  for (let i = 0; i < localStorage.length; i++) localStorage.removeItem(localStorage.key(i));\n}',
      'all at once': 'export const f = () => Object.keys(localStorage);',
      cleared: 'export const f = () => localStorage.clear();',
    };
    Object.entries(round).forEach(([how, source]) => {
      const bad = { file: 'shared/goes-round.js', source };
      expect(Object.keys(problems([...HELPERS, bad]).unknown), how).toContain('shared/goes-round.js: f');
    });
  });

  it('but not for a value that is only here, or a view setting', () => {
    const fine = {
      file: 'shared/fine.js',
      source:
        "export const f = cid => [localStorage.getItem('gb-category-draft-' + cid), localStorage.getItem('gb-config')];",
    };
    const found = problems([...HELPERS, fine]);
    expect(found.copies).toEqual([]);
    expect(found.unlisted).toEqual([]);
    expect(Object.keys(found.unknown)).not.toContain('shared/fine.js: f');
  });
});
