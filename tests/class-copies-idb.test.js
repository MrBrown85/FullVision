/**
 * The saved class copies in IndexedDB (docs/plans/class-copies-indexeddb-plan.md, slice B), on the fake IndexedDB the
 * outbox's tests use. Each test proves one rule the plan's reviews asked for: what the download writes and commits, when
 * a copy is usable, what a refused or closed database does, what a failed load shows, and what the removals leave alone.
 */
import './setup.js';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClassCopies, sweepDatabase } from '../shared/class-copies.js';
import { ClassCache } from '../shared/class-copies-idb.js';
import {
  CACHED_CLASS_COPIES,
  CACHED_PARTS_NAME as PARTS_NAME,
  COPIES,
  PLAIN_CLASS_COPIES,
} from '../shared/storage-kinds.js';

const DB = 'fv-class-copies';
const CID = 'c0000000-0000-4000-8000-000000000001';
const OTHER = 'c0000000-0000-4000-8000-000000000002';
const SID = 'c0000000-0000-4000-8000-000000000011';
const EID = 'c0000000-0000-4000-8000-000000000021';
const TEACHER = 'teacher-1';
const ALL = Object.fromEntries(CACHED_CLASS_COPIES.map(part => [part, part === 'students' ? '[]' : '{}']));
const meta = cid => JSON.parse(localStorage.getItem('gb-bundle-meta-' + cid) || 'null');
const putMeta = (cid, m) => localStorage.setItem('gb-bundle-meta-' + cid, JSON.stringify(m));
const storedParts = (fake, cid) =>
  fake
    .dumpKeys(DB, 'part')
    .filter(k => k[0] === cid)
    .map(k => k[1]);

let fake;

beforeEach(async () => {
  fake = createFakeIndexedDB();
  globalThis.indexedDB = fake.indexedDB;
  localStorage.clear();
  localStorage.setItem('fv-build-classCopiesIdb', '1');
  ClassCache.reset();
  await ClassCopies.enable(true);
});
afterEach(() => {
  ClassCopies.enable(false);
  ClassCache.reset();
  delete globalThis.indexedDB;
  vi.restoreAllMocks();
});

/** A download as the data layer does it: begin, then commit from what it put in memory. */
function download(cid, version, extra = {}) {
  ClassCopies.beginDownload(cid);
  return ClassCopies.commit(cid, { owner: TEACHER, version, texts: ALL, unsent: false, ...extra });
}
/** What bundle-meta says after a commit. */
function record(cid, store) {
  putMeta(cid, { store, schema: 7, lastOpenedAt: Date.now() });
}

describe('the list of cached parts', () => {
  it('is the 14 plain parts, each with no `has` note', () => {
    expect(CACHED_CLASS_COPIES).toHaveLength(14);
    CACHED_CLASS_COPIES.forEach(part => {
      const row = COPIES.find(r => r.part === part);
      expect(row && row.of).toBe('class');
      expect(row && row.has).toBeUndefined();
      expect(PLAIN_CLASS_COPIES).toContain(part);
    });
  });
});

describe('a copy in IndexedDB', () => {
  it('is read once into memory and answered from there, and a new tab finds it usable', async () => {
    const store = download(CID, 5);
    record(CID, store);
    await fake.settle();
    expect(storedParts(fake, CID).sort()).toEqual([...CACHED_CLASS_COPIES].sort());
    expect(fake.dump(DB, 'stamp')).toEqual([{ owner: TEACHER, version: 5 }]);

    ClassCache.reset(); // a reload
    await ClassCopies.ready(CID);
    expect(ClassCopies.get('students', CID)).toBe('[]');
    expect(ClassCopies.usable(CID, TEACHER)).toBe(true);
    expect(ClassCopies.usable(CID, 'someone-else')).toBe(false);
  });

  it('is never read before ready: get throws in the tests and answers null in the app', async () => {
    record(CID, download(CID, 5));
    await fake.settle();
    ClassCache.reset();
    expect(() => ClassCopies.get('scores', CID)).toThrow(/before ready/);
    globalThis.__FV_COPIES_STRICT = false;
    try {
      expect(ClassCopies.get('scores', CID)).toBeNull();
    } finally {
      globalThis.__FV_COPIES_STRICT = true;
    }
    await ClassCopies.ready(CID);
    expect(ClassCopies.get('scores', CID)).toBe('{}');
  });

  it('never reads or writes the 14 old keys, and a class with no store has no copy', async () => {
    localStorage.setItem('gb-scores-' + CID, '{"old":1}');
    await ClassCopies.ready(CID);
    expect(ClassCopies.get('scores', CID)).toBeNull();
    ClassCopies.set('scores', CID, '{"new":1}');
    expect(localStorage.getItem('gb-scores-' + CID)).toBe('{"old":1}');
    expect(ClassCopies.classes('scores')).toEqual([]);
    expect(ClassCopies.usable(CID, TEACHER)).toBe(false);
  });

  it('is unusable when the stamp is behind the record, or the record has a top-level owner or version', async () => {
    const store = download(CID, 5);
    await fake.settle();
    ClassCache.reset();
    putMeta(CID, { store: { ...store, version: 6 } }); // the tab closed before the commit landed
    await ClassCopies.ready(CID);
    expect(ClassCopies.usable(CID, TEACHER)).toBe(false);

    ClassCache.reset();
    putMeta(CID, { store, owner: TEACHER, version: 5 }); // an older build's save merged them back
    await ClassCopies.ready(CID);
    expect(ClassCopies.usable(CID, TEACHER)).toBe(false);
    putMeta(CID, { store });
    ClassCache.reset();
    await ClassCopies.ready(CID);
    expect(ClassCopies.usable(CID, TEACHER)).toBe(true);
  });

  it('is unusable when its list of parts differs, or a part will not parse, until a download lands', async () => {
    const store = download(CID, 5);
    await fake.settle();
    ClassCache.reset();
    putMeta(CID, { store: { ...store, parts: 'students' } });
    await ClassCopies.ready(CID);
    expect(ClassCopies.usable(CID, TEACHER)).toBe(false);

    ClassCache.reset();
    putMeta(CID, { store });
    const text = new Map();
    await new Promise(resolve => {
      const req = fake.indexedDB.open(DB, 1);
      req.onsuccess = () => {
        const t = req.result.transaction(['part'], 'readwrite');
        t.objectStore('part').put('{not json', [CID, 'scores']);
        t.oncomplete = () => resolve(req.result.close());
      };
    });
    await ClassCopies.ready(CID);
    expect(text.size).toBe(0);
    expect(ClassCopies.usable(CID, TEACHER)).toBe(false);
    const again = download(CID, 6);
    putMeta(CID, { store: again });
    await fake.settle();
    expect(ClassCopies.usable(CID, TEACHER)).toBe(true);
  });
});

describe('a download', () => {
  it('commits all 14 parts, though the doorway held only some, from the text it is given', async () => {
    ClassCopies.beginDownload(CID);
    ClassCopies.set('scores', CID, '{"a":1}'); // memory only, until the commit
    expect(fake.dumpKeys(DB, 'part')).toEqual([]);
    const texts = { ...ALL, scores: '{"a":1,"b":2}' };
    expect(ClassCopies.commit(CID, { owner: TEACHER, version: 3, texts, unsent: false })).toEqual({
      parts: PARTS_NAME,
      owner: TEACHER,
      version: 3,
    });
    await fake.settle();
    expect(storedParts(fake, CID)).toHaveLength(14);
    expect(ClassCopies.get('scores', CID)).toBe('{"a":1,"b":2}');
  });

  it('commits nothing when one part is missing, when it was skipped, or when it threw', async () => {
    ClassCopies.beginDownload(CID);
    const { goals, ...lacking } = ALL;
    expect(goals).toBe('{}');
    expect(ClassCopies.commit(CID, { owner: TEACHER, version: 3, texts: lacking, unsent: false })).toBeNull();

    ClassCopies.beginDownload(CID);
    ClassCopies.abortDownload(CID);
    expect(ClassCopies.commit(CID, { owner: TEACHER, version: 3, texts: ALL, unsent: false })).toBeNull();
    expect(ClassCopies.commit(OTHER, { owner: TEACHER, version: 3, texts: ALL, unsent: false })).toBeNull();
    await fake.settle();
    expect(fake.dumpKeys(DB, 'part')).toEqual([]);
    expect(fake.dump(DB, 'stamp')).toEqual([]);
  });

  it('commits nothing while writes are unsent', async () => {
    expect(download(CID, 3, { unsent: true })).toBeNull();
    await fake.settle();
    expect(fake.dump(DB, 'stamp')).toEqual([]);
    expect(storedParts(fake, CID)).toEqual([]);
  });

  it('never replaces a newer stamp, and the tab that loses makes its class unopenable', async () => {
    const told = vi.fn();
    ClassCopies.onDrop(told);
    record(CID, download(CID, 9));
    await fake.settle();
    ClassCache.reset();
    await ClassCopies.ready(CID);
    expect(download(CID, 4)).not.toBeNull(); // this tab's older download
    await fake.settle();
    expect(fake.dump(DB, 'stamp')).toEqual([{ owner: TEACHER, version: 9 }]);
    expect(told).toHaveBeenCalledWith(CID);
  });

  it('after a store dropped, leaves the open tab on memory, and a later download commits nothing', async () => {
    const told = vi.fn();
    ClassCopies.onDrop(told);
    record(CID, download(CID, 5));
    await fake.settle();
    fake.failCommits('QuotaExceededError');
    ClassCopies.set('scores', CID, '{"edit":1}');
    await new Promise(r => setTimeout(r, 400));
    await fake.settle();
    fake.failCommits(null);
    expect(told).toHaveBeenCalledWith(CID);
    expect(ClassCopies.get('scores', CID)).toBe('{"edit":1}'); // the open class keeps working
    expect(download(CID, 6)).toBeNull(); // stays dropped until the page reloads
    expect(ClassCopies.usable(CID, TEACHER)).toBe(false);
  });

  it('refused at the commit: throws nothing, keeps the parts in memory, drops the class', async () => {
    const told = vi.fn();
    ClassCopies.onDrop(told);
    fake.failCommits('QuotaExceededError');
    expect(() => download(CID, 5)).not.toThrow();
    await fake.settle();
    expect(told).toHaveBeenCalledWith(CID);
    expect(ClassCopies.get('students', CID)).toBe('[]');
    expect(fake.dump(DB, 'stamp')).toEqual([]);
  });
});

describe('a closed database', () => {
  it('is reopened once when Safari closed the connection, and the write goes through', async () => {
    record(CID, download(CID, 5));
    await fake.settle();
    fake.connections(DB)[0].close(); // closed under the page, as Safari does
    const open = fake.indexedDB.open;
    let opened = 0;
    fake.indexedDB.open = (...a) => (opened++, open.apply(fake.indexedDB, a));
    ClassCopies.set('scores', CID, '{"after":1}');
    await new Promise(r => setTimeout(r, 400));
    await fake.settle();
    expect(opened).toBe(1);
    expect(fake.dump(DB, 'part')).toContain('{"after":1}');
    expect(ClassCopies.usable(CID, TEACHER)).toBe(true); // the class was not dropped
  });

  it('is never reopened by the pagehide flush after versionchange or a signed-out message', async () => {
    record(CID, download(CID, 5));
    await fake.settle();
    ClassCopies.set('scores', CID, '{"late":1}'); // queued, not sent yet
    const conn = fake.connections(DB)[0];
    conn.onversionchange({}); // sign-out deleted the database
    let opens = 0;
    const open = fake.indexedDB.open;
    fake.indexedDB.open = (...a) => (opens++, open.apply(fake.indexedDB, a));
    globalThis.dispatchEvent && globalThis.dispatchEvent(new Event('pagehide'));
    await new Promise(r => setTimeout(r, 400));
    await fake.settle();
    expect(opens).toBe(0);
    expect(ClassCopies.get('scores', CID)).toBe('{"late":1}'); // memory still answers
  });

  it('answers with no copy when the database will not open in time', async () => {
    const store = download(CID, 5);
    await fake.settle();
    ClassCache.reset();
    putMeta(CID, { store });
    fake.hangOpen(true);
    vi.useFakeTimers();
    const ready = ClassCopies.ready(CID);
    await vi.advanceTimersByTimeAsync(4100);
    await ready;
    vi.useRealTimers();
    expect(ClassCopies.usable(CID, TEACHER)).toBe(false);
  });
});

describe('the removals', () => {
  it('leave the cache alone unless it is the class that goes', async () => {
    record(CID, download(CID, 5));
    record(OTHER, download(OTHER, 2));
    await fake.settle();
    ClassCopies.removeLocal('scores', CID); // old keys: local only
    ClassCopies.removeClasses(cid => cid === OTHER);
    await fake.settle();
    expect(storedParts(fake, CID)).toHaveLength(14);
    expect(storedParts(fake, OTHER)).toEqual([]);
    expect(fake.dump(DB, 'stamp')).toEqual([{ owner: TEACHER, version: 5 }]);
  });

  it('are swept at start-up when no record names the class, and the database is kept when one does', async () => {
    record(CID, download(CID, 5));
    download(OTHER, 2); // a class dropped: its record names no store
    await fake.settle();
    ClassCache.reset();
    await sweepDatabase();
    expect(await names()).toContain(DB);
    ClassCache.reset();
    await ClassCopies.ready(CID); // opens, and sweeps the records nothing names
    await fake.settle();
    expect(storedParts(fake, OTHER)).toEqual([]);
    expect(storedParts(fake, CID)).toHaveLength(14);
  });

  it('delete the database at start-up when no record names a store', async () => {
    download(CID, 5);
    await fake.settle();
    await sweepDatabase();
    expect(await names()).not.toContain(DB);
  });
});

const names = async () => (await fake.indexedDB.databases()).map(d => d.name);
