/** Tests of the old computer app (teacher/), from tests/storage-kinds.test.js. They go with it. */
import { describe, it, expect } from 'vitest';
import { resolve } from 'path';
import { STORAGE_KINDS, storageRowOf } from '../shared/storage-kinds.ts';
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
  'teacher/ui.ts: _getLocalStorageKeys': [8, 'for _getStoredAuthEmail: sb-…-auth-token'],
  'teacher/ui.ts: _getStoredAuthEmail': [1, 'sb-…-auth-token'],
  'index.html: (top)': [1, 'is anyone signed in: sb-…-auth-token or gb-demo-mode'],
  // View settings.
  'teacher/report-one-zoom.ts: readChoice': [1, 'gb-report-zoom-'],
  'teacher/report-one-zoom.ts: saveChoice': [1, 'gb-report-zoom-'],
  'teacher-mobile/sweep.ts: readSkipped': [1, 'gb-sweep-skipped-'],
  'teacher-mobile/sweep.ts: writeSkipped': [5, 'gb-sweep-skipped-'],
  // Demo Mode's student page is handed localStorage; s/student-data.ts reads two keys of it, found there.
  's/app.ts: demoPage': [2, 'gb-student-page-options-sci8'],
  's/app.ts: demoCard': [1, 'gb-student-page-options-sci8'],
  's/app.ts: startDemo': [1, 'gb-student-page-options-sci8'],
  's/bulletins-demo.ts: demoList': [1, 'gb-bulletins-sci8'],
  's/home-screen-card.ts: draw': [1, 'sp-a2hs-dismissed'],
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
    unknown: uses
      .filter(use => use.unknown || !use.keys.length)
      .reduce(
        (n, use) => ({ ...n, [place(use)]: (n[place(use)] || 0) + 1 }),
        /** @type {Record<string, number>} */ ({}),
      ),
  };
}

const FILES = appFiles(ROOT, ['shared', 'teacher', 'teacher-mobile', 's']);
const app = problems(FILES);

describe('what the old computer app keeps in localStorage', () => {
  it('each key is in the table, no saved copy is reached past its doorway, and a key not spelled out is listed', () => {
    expect(app.unlisted).toEqual([]);
    expect(app.copies).toEqual([]);
    expect(app.unknown).toEqual(Object.fromEntries(Object.entries(BY_HAND).map(([where, [n]]) => [where, n])));
  });
});
