/**
 * What a full or stale device may remove (shared/saved-copy-cleanup.js): only the copies of a class that its load
 * brings back whole (PLAIN_CLASS_COPIES in shared/storage-kinds.js), and never while the outbox holds a save.
 *
 * Until Dec 15 2026 the removal of the oldest class when storage was full, and the 14-day purge of stale classes, took
 * every gb-…-<class id> key but the category draft: a post the server sent back, a quiz save that was refused, quiz
 * pictures waiting to upload, the No School days, and the copies that carry what only this device has. Eviction
 * waited only for queued saves, not refused ones; the purge waited for nothing. Safari's storage filled on a
 * teacher's device on Dec 14.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emptyOutbox } from './helpers/empty-outbox.js';

const STALE = '11111111-1111-4111-8111-111111111111';
const FRESH = '22222222-2222-4222-8222-222222222222';
const OLD = () => Date.now() - 15 * 24 * 60 * 60 * 1000;

// Only on this device: the server cannot give these back.
const ONLY_HERE = {
  'gb-bulletins-pending-': '[{"id":"p1","body":"Field trip forms due Friday"}]',
  'gb-bulletins-returned-': '[{"id":"r1","body":"The words the server sent back"}]',
  'gb-quiz-unsent-': '{"q1":{"title":"Cells quiz"}}',
  'gb-quiz-pictures-': '{"q1":["pic-1"]}',
  'gb-assign-cal-noschool-': '[{"day":"2026-12-01","moved":["a1"]}]',
  'gb-mig-bak-statuses-': '{"data":{},"ts":1}',
  'gb-category-draft-': '{"rows":[{"name":"Quizzes"}],"opened":[]}',
  // What a class's first read set aside (the server move, step 1): on this device only until Step 4a.
  'gb-core-self-held-': '{"s1":{"T1":{"CT":{"level":3}}}}',
  'gb-goal-dates-held-': '{"s1":{"sec1":"2026-11-01"}}',
};
// A view setting: no work, but nothing a full device needs to take.
const VIEW = { 'gb-grade-filters-': '{"term":"t1"}' };
// Copies that also carry what the server does not have (the `has` column of COPIES).
const DEVICE_ONLY_COPIES = {
  'gb-term-ratings-': '{"s1":{"t1":{"dims":{}}}}',
  'gb-courseconfig-': '{"gradingScale":"letter"}',
  'gb-withdrawn-': '{"s9":{"student":{"id":"s9"}}}',
  'gb-learningmap-': '{"_customized":true}',
  'gb-report-config-': '{"blocks":[]}',
  'gb-notes-': '{"s1":[]}',
};
// Copies a load brings back whole.
// Pin moved (the server move, step 1): self-assessments and goal dates are sent and read back with every load, so
// their copies are plain ones now (was: copies with device-only data, kept).
const PLAIN = {
  'gb-students-': '[]',
  'gb-scores-': '{}',
  'gb-assessments-': '[]',
  'gb-statuses-': '{}',
  'gb-core-self-': '{"s1":{}}',
  'gb-goal-dates-': '{"s1":"2026-11-01"}',
};

function fill(cid, lastOpenedAt) {
  _saveClassMeta(cid, { lastOpenedAt, noSendUp: true });
  [ONLY_HERE, VIEW, DEVICE_ONLY_COPIES, PLAIN].forEach(group =>
    Object.entries(group).forEach(([start, value]) => localStorage.setItem(start + cid, value)),
  );
}

function expectKept(cid) {
  [ONLY_HERE, VIEW, DEVICE_ONLY_COPIES].forEach(group =>
    Object.entries(group).forEach(([start, value]) => expect(localStorage.getItem(start + cid), start).toBe(value)),
  );
  expect(_classMeta(cid).noSendUp, 'bundle-meta keeps noSendUp').toBe(true);
}

const plainLeft = cid => Object.keys(PLAIN).filter(start => localStorage.getItem(start + cid) !== null);

describe('a full or stale device removes only copies a load brings back', () => {
  let restore;
  beforeEach(() => {
    localStorage.clear();
    restore = emptyOutbox();
  });
  afterEach(() => restore());
  const outbox = stats => {
    restore();
    restore = emptyOutbox(stats);
  };

  it('the 14-day purge keeps what is only here, the view settings and the copies with device-only data', () => {
    fill(STALE, OLD());
    fill(FRESH, Date.now());
    _purgeStaleSavedCopies();
    expect(plainLeft(STALE)).toEqual([]);
    expectKept(STALE);
    expect(plainLeft(FRESH)).toEqual(Object.keys(PLAIN));
    expectKept(FRESH);
  });

  it('a purged class is never opened from what is left: it is downloaded again', () => {
    fill(STALE, OLD());
    _purgeStaleSavedCopies();
    expect(_savedCopyUsable(STALE)).toBe(false);
  });

  it('storage full: the oldest class loses its plain copies and keeps the rest', () => {
    fill(STALE, 1);
    fill(FRESH, Date.now());
    expect(_evictOldestSavedCopy(FRESH)).toBe(true);
    expect(plainLeft(STALE)).toEqual([]);
    expectKept(STALE);
    expect(plainLeft(FRESH)).toEqual(Object.keys(PLAIN));
  });

  it('a class evicted with its roster still in memory is never opened from what is left', () => {
    const teacher = _teacherId;
    _teacherId = 'teacher-a';
    _saveClassMeta(STALE, { owner: 'teacher-a', schema: _BUNDLE_SCHEMA, lastOpenedAt: Date.now() - 1000, version: 5 });
    localStorage.setItem('gb-students-' + STALE, '[{"id":"s1"}]');
    _cache.students[STALE] = [{ id: 's1' }];
    try {
      expect(_savedCopyUsable(STALE)).toBe(true);
      expect(_evictOldestSavedCopy(FRESH)).toBe(true);
      expect(_savedCopyUsable(STALE)).toBe(false);
      expect(_classMeta(STALE).version).toBeUndefined();
    } finally {
      delete _cache.students[STALE];
      _teacherId = teacher;
    }
  });

  it('storage full again: the next class goes, and with none left nothing is freed', () => {
    const THIRD = '33333333-3333-4333-8333-333333333333';
    fill(STALE, 1);
    fill(THIRD, 2);
    fill(FRESH, Date.now());
    expect(_evictOldestSavedCopy(FRESH)).toBe(true);
    expect(_evictOldestSavedCopy(FRESH)).toBe(true);
    expect(plainLeft(THIRD)).toEqual([]);
    expectKept(THIRD);
    expect(_evictOldestSavedCopy(FRESH)).toBe(false);
    expect(plainLeft(FRESH)).toEqual(Object.keys(PLAIN));
  });

  /* The server move, step 1: nothing is deleted from a device. Self-assessments and goal dates were on this device
     only until then; a class's first read sets aside what the server lacks and leaves gb-core-self-held-<class> and
     gb-goal-dates-held-<class>. Before a class has them, its two copies may be the only place those words are. */
  describe('self-assessments and goal dates, before and after a class’s set-aside', () => {
    const TWO = ['gb-core-self-', 'gb-goal-dates-'];
    const MARKS = ['gb-core-self-held-', 'gb-goal-dates-held-'];
    const notSetAside = (cid, lastOpenedAt) => {
      fill(cid, lastOpenedAt);
      MARKS.forEach(start => localStorage.removeItem(start + cid));
    };
    const twoHeld = cid => TWO.map(start => localStorage.getItem(start + cid));
    const theirWords = TWO.map(start => PLAIN[start]);

    it('before: the 14-day purge keeps both and takes the other plain copies', () => {
      notSetAside(STALE, OLD());
      _purgeStaleSavedCopies();
      expect(plainLeft(STALE)).toEqual(TWO);
      expect(twoHeld(STALE)).toEqual(theirWords);
      // The class is still downloaded whole when next opened, which is when its set-aside runs.
      expect(_savedCopyUsable(STALE)).toBe(false);
    });

    it('before: a full device keeps both, and does not pick the class again once only they are left', () => {
      notSetAside(STALE, 1);
      expect(_evictOldestSavedCopy(FRESH)).toBe(true);
      expect(plainLeft(STALE)).toEqual(TWO);
      expect(twoHeld(STALE)).toEqual(theirWords);
      expect(_evictOldestSavedCopy(FRESH)).toBe(false);
      expect(twoHeld(STALE)).toEqual(theirWords);
    });

    it('each waits for its own mark: one set aside, the other not', () => {
      notSetAside(STALE, OLD());
      localStorage.setItem('gb-goal-dates-held-' + STALE, '{}');
      _purgeStaleSavedCopies();
      expect(plainLeft(STALE)).toEqual(['gb-core-self-']);
    });

    it('after: both purges may remove them, and what was set aside stays', () => {
      const THIRD = '33333333-3333-4333-8333-333333333333';
      fill(STALE, OLD());
      fill(THIRD, Date.now() - 1000);
      MARKS.forEach(start => localStorage.setItem(start + THIRD, '{}')); // set aside, with nothing the server lacked
      _purgeStaleSavedCopies();
      expect(plainLeft(STALE)).toEqual([]);
      MARKS.forEach(start => expect(localStorage.getItem(start + STALE), start).toBe(ONLY_HERE[start]));
      expect(_evictOldestSavedCopy(FRESH)).toBe(true);
      expect(plainLeft(THIRD)).toEqual([]);
      MARKS.forEach(start => expect(localStorage.getItem(start + THIRD), start).toBe('{}'));
    });
  });

  it('a class still being made (a local id) is never evicted: its copies are its only record', () => {
    fill('c1abc', 1);
    expect(_evictOldestSavedCopy(null)).toBe(false);
    expect(plainLeft('c1abc')).toEqual(Object.keys(PLAIN));
  });

  it('nothing is evicted while a refused save waits', () => {
    fill(STALE, 1);
    outbox({ deadLettered: 1 });
    expect(_evictOldestSavedCopy(FRESH)).toBe(false);
    expect(plainLeft(STALE)).toEqual(Object.keys(PLAIN));
  });

  it('nothing is purged while a save waits to be sent, or was refused', () => {
    fill(STALE, OLD());
    outbox({ queued: 1 });
    _purgeStaleSavedCopies();
    expect(plainLeft(STALE)).toEqual(Object.keys(PLAIN));
    outbox({ deadLettered: 1 });
    _purgeStaleSavedCopies();
    expect(plainLeft(STALE)).toEqual(Object.keys(PLAIN));
  });

  it('nothing goes while the outbox may hold saves this page cannot read, or has not loaded', () => {
    fill(STALE, OLD());
    outbox({ unread: true });
    _purgeStaleSavedCopies();
    expect(_evictOldestSavedCopy(FRESH)).toBe(false);
    outbox({ loaded: false });
    _purgeStaleSavedCopies();
    expect(_evictOldestSavedCopy(FRESH)).toBe(false);
    expect(plainLeft(STALE)).toEqual(Object.keys(PLAIN));
  });

  it('with no outbox on the page yet, nothing goes: it may hold saves', () => {
    fill(STALE, OLD());
    restore();
    const had = Object.prototype.hasOwnProperty.call(window, 'v2Queue');
    const real = window.v2Queue;
    delete window.v2Queue;
    restore = () => had && (window.v2Queue = real);
    expect(window.v2Queue).toBeUndefined();
    _purgeStaleSavedCopies();
    expect(_evictOldestSavedCopy(FRESH)).toBe(false);
    expect(plainLeft(STALE)).toEqual(Object.keys(PLAIN));
  });

  it('the 14-day purge waits for the outbox to load, then runs', () => {
    fill(STALE, OLD());
    let loaded = false;
    let waiting = null;
    restore();
    const real = window.v2Queue;
    window.v2Queue = {
      stats: () => ({ queued: 0, deadLettered: 0, unread: false, loaded }),
      whenLoaded: fn => (loaded ? fn() : (waiting = fn)),
    };
    restore = () => (window.v2Queue = real);
    _purgeStaleSavedCopies();
    expect(plainLeft(STALE)).toEqual(Object.keys(PLAIN));
    expect(typeof waiting).toBe('function');
    loaded = true;
    waiting();
    expect(plainLeft(STALE)).toEqual([]);
    expectKept(STALE);
  });

  it('deleting the class still removes what is only here', () => {
    fill(STALE, 1);
    _clearCourseLocalState(STALE);
    ['gb-bulletins-pending-', 'gb-bulletins-returned-', 'gb-quiz-unsent-', 'gb-category-draft-'].forEach(start =>
      expect(localStorage.getItem(start + STALE), start).toBeNull(),
    );
    expect(plainLeft(STALE)).toEqual([]);
  });
});
