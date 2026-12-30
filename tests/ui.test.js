/**
 * ui: the tests that were tests/ui-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('date-only birth dates in Pacific time', () => {
  // new Date('YYYY-MM-DD') parses as UTC midnight, which is the previous
  // evening in Vancouver. Node honours a runtime TZ change. (The Dashboard's
  // Upcoming Birthdays, which also read these dates, was removed Nov 26 2026.)
  const origTZ = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/Vancouver';
  });
  afterAll(() => {
    if (origTZ === undefined) delete process.env.TZ;
    else process.env.TZ = origTZ;
  });

  it('formatDate shows the stored day, not the day before', () => {
    const opts = { month: 'short', day: 'numeric', year: 'numeric' };
    expect(formatDate('2012-11-04')).toBe(new Date(2012, 10, 4).toLocaleDateString('en-CA', opts));
    expect(formatDate('2012-11-04')).toMatch(/Nov\.? 4, 2012/);
  });

  it('parseLocalDate keeps the calendar day for date-only strings', () => {
    const d = parseLocalDate('2012-11-04');
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2012, 10, 4]);
  });
});

describe('the sync dot: what it says of the outbox', () => {
  let dot;
  let was;
  beforeEach(() => {
    was = { getElementById: document.getElementById, queue: window.v2Queue, problem: globalThis.getSaveProblem };
    dot = { className: '', title: '', setAttribute() {} };
    document.getElementById = id => (id === 'sync-indicator-dot' ? dot : null);
  });
  afterEach(() => {
    document.getElementById = was.getElementById;
    window.v2Queue = was.queue;
    globalThis.getSaveProblem = was.problem;
  });
  function shows(stats) {
    window.v2Queue = {
      stats: () => ({ queued: 0, deadLettered: 0, lastFlushAt: null, online: true, flushing: false, ...stats }),
      deadLetter: () => (stats.deadLettered ? [{ id: 'dead-1', endpoint: 'upsert_score' }] : []),
    };
    _updateSyncIndicator();
    return [dot.className, dot.title];
  }

  it('shows queued and failed sync state from the offline queue', () => {
    expect(shows({ queued: 2, deadLettered: 1, online: false })[0]).toBe('tb-sync-dot error');
  });

  it('turns the dot red while a write the server rejected remains', () => {
    expect(shows({ deadLettered: 1 })).toEqual(['tb-sync-dot error', "Some changes couldn't be saved"]);
  });

  it('turns the dot red with the reason while this device cannot save', () => {
    const full = "This device's storage is full, so recent changes may not be saved";
    globalThis.getSaveProblem = () => full;
    expect(shows({})).toEqual(['tb-sync-dot error', full]);
  });

  it('returns to the idle state when no sync work remains', () => {
    shows({ queued: 1 });
    expect(shows({})[0]).toBe('tb-sync-dot idle');
  });
});
