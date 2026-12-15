/* The table of what the app keeps in localStorage (shared/storage-kinds.js), held to the source, and the saved
   copies' one doorway (shared/class-copies.js): no other file reads, writes, removes or looks through a copy's key.
   tests/helpers/storage-keys.js finds every use of localStorage in the app and works out its key. */
import { describe, it, expect } from 'vitest';
import { resolve } from 'path';
import { COPIES, STORAGE_KINDS, storageRowOf } from '../shared/storage-kinds.js';
import { appFiles, storageUses } from './helpers/storage-keys.js';

const ROOT = resolve(__dirname, '..');
const DOORWAY = 'shared/class-copies.js';

/* Uses whose key the source does not spell out, or that look through every key. Each says what it may reach. A new
   one fails the test below: name the key where it is used, or read it here and say why it cannot be a copy's. */
const BY_HAND = {
  // The data layer's own reader and writer. A copy comes to them through the doorway (_readCopy, _saveCopy).
  'shared/data.js: _safeParseLS': 'its callers are read as uses themselves',
  'shared/data.js: save': '_safeLSSet, whose callers are read as uses themselves',
  'shared/data.js: _readCopy': 'the key is the doorway’s, and so is the read',
  'shared/data.js: _saveCopy': 'the key is the doorway’s, and so is the write',
  'shared/data-utilities.js: _read': 'its callers are the grader’s and the calendar’s view settings',
  'shared/data-courses-terms.js: _clearCourseLocalState': '_CLASS_ONLY_HERE, held to the table below',
  // Wipes: the copies go through the doorway first, then everything else by how its key starts.
  'shared/data-landing.js: _removeLocalKeys': 'a class gone, a copy evicted or purged, another teacher',
  'shared/data-demo.js: leaveDemoMode': 'ClassCopies.clear, then every gb- key',
  'shared/sign-in.js: startDemoMode': 'ClassCopies.clear, then every gb- key',
  'shared/supabase.js: _leaveDemoMode': 'ClassCopies.clear, then every gb- key',
  'shared/supabase.js: _removeSavedClassData': 'ClassCopies.clear, then every gb- key',
  'shared/supabase.js: _clearDeviceData': 'ClassCopies.clear, then every key of the app',
  // Looks for keys that are only here, by how they start.
  'shared/data-bulletins-queue.js: _bltAllQueued': 'gb-bulletins-pending-',
  'shared/data-quiz-pictures.js: classes': 'gb-quiz-pictures-',
  'shared/data-quizzes.js: _quizUnsentFind': 'gb-quiz-unsent-',
  'shared/data-scan-labels.js: _demoScanCodesTaken': 'gb-scan-labels-',
  'shared/data-student-cards.js: _dropOldCardCodes': 'gb-student-cards-',
  // The outbox and its tab lease: fv-sync-queue-v1, fv-sync-dead-letter-v1, fv-oq-j:, and the sign-in (sb-).
  'shared/offline-queue.js: currentOwner': 'sb-…-auth-token',
  'shared/offline-queue.js: read': 'the outbox',
  'shared/offline-queue.js: save': 'the outbox',
  'shared/offline-queue.js: clear': 'the outbox',
  'shared/outbox-notes.js: all': 'fv-oq-j:',
  'shared/outbox-old.js: lockFree': 'fv-sync-owner-v1',
  'shared/outbox-old.js: readOld': 'the outbox',
  'shared/outbox-old.js: dropOld': 'the outbox',
  'shared/outbox-old.js: putBack': 'the outbox',
  'shared/outbox-store.js: readText': 'the outbox',
  'shared/outbox-store.js: writeList': 'the outbox',
  'shared/outbox-store.js: clearLocal': 'the outbox',
  'teacher/ui.js: _getLocalStorageKeys': 'for _getStoredAuthEmail: sb-…-auth-token',
  'teacher/ui.js: _getStoredAuthEmail': 'sb-…-auth-token',
  'index.html: (top)': 'is anyone signed in: sb-…-auth-token or gb-demo-mode',
  // View settings.
  'teacher/comment-personal.js: _read': 'gb-comment-templates-removed and gb-bank-suggest',
  'teacher/comment-personal.js: _write': 'gb-comment-templates-removed and gb-bank-suggest',
  'teacher/report-one-zoom.js: readChoice': 'gb-report-zoom-',
  'teacher/report-one-zoom.js: saveChoice': 'gb-report-zoom-',
  'teacher-mobile/sweep.js: readSkipped': 'gb-sweep-skipped-',
  'teacher-mobile/sweep.js: writeSkipped': 'gb-sweep-skipped-',
  // Demo Mode's student page is handed localStorage; s/student-data.js reads two keys of it, found there.
  's/app.js: demoPage': 'gb-student-page-options-sci8',
  's/app.js: demoCard': 'gb-student-page-options-sci8',
  's/app.js: startDemo': 'gb-student-page-options-sci8',
  's/bulletins-demo.js: demoList': 'gb-bulletins-sci8',
  's/home-screen-card.js: draw': 'sp-a2hs-dismissed',
};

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
    unknown: [...new Set(uses.filter(use => use.unknown || !use.keys.length).map(place))].sort(),
  };
}

const FILES = appFiles(ROOT);
const app = problems(FILES);
// Beside a file made up for a test: the one whose small reader (_read) other files call.
const HELPERS = FILES.filter(f => f.file === 'shared/data-utilities.js');

describe('the table of what the app keeps in localStorage', () => {
  it('has every key the app uses', () => {
    expect(app.unlisted).toEqual([]);
  });

  it('has no row for a key the app no longer uses', () => {
    const source = FILES.filter(f => !/storage-kinds/.test(f.file))
      .map(f => f.source)
      .join('\n');
    // comment-personal.js writes -demo and the colon apart from the key's start.
    const start = key => key.replace(/(-demo)?:?$/, '');
    const used = row => (row.part ? source.includes("'" + row.part + "'") : source.includes(start(row.key)));
    expect(STORAGE_KINDS.filter(row => !used(row)).map(row => row.key)).toEqual([]);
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

  it('names, for every copy, the load that brings it back', () => {
    COPIES.forEach(row => expect(row.load, row.part).toMatch(/get_class_bundle|list_|written with each load/));
  });

  it('has every field a class is saved in as a copy', () => {
    const parts = COPIES.filter(row => row.of === 'class').map(row => row.part);
    Object.values(_DATA_KEYS).forEach(part => expect(parts).toContain(part));
  });

  it('calls what a deleted class leaves on this device, beside its copies, only here', async () => {
    const { _CLASS_ONLY_HERE } = await loadModule('shared/data-courses-terms.js');
    _CLASS_ONLY_HERE.forEach(key => expect((storageRowOf(key + 'x') || {}).kind, key).toBe('only-here'));
  });
});

describe('a saved copy is reached only through shared/class-copies.js', () => {
  it('in every app file', () => {
    expect(app.copies, 'read and save a copy with ClassCopies, _readCopy or _saveCopy').toEqual([]);
  });

  it('and every key that cannot be worked out is listed, with what it may be', () => {
    expect(app.unknown).toEqual(Object.keys(BY_HAND).sort());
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

  it('and for one that looks through every key', () => {
    const round = {
      'key by key':
        'export function f() {\n  for (let i = 0; i < localStorage.length; i++) localStorage.removeItem(localStorage.key(i));\n}',
      'all at once': 'export const f = () => Object.keys(localStorage);',
      cleared: 'export const f = () => localStorage.clear();',
    };
    Object.entries(round).forEach(([how, source]) => {
      const bad = { file: 'shared/goes-round.js', source };
      expect(problems([...HELPERS, bad]).unknown, how).toContain('shared/goes-round.js: f');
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
    expect(found.unknown).not.toContain('shared/fine.js: f');
  });
});
