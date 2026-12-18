/**
 * What is only on this device, counted for Sentry once a day (shared/device-only-count.ts,
 * docs/plans/device-only-to-server-plan.md slice 1). Each count is seeded and read back from the one line a fake
 * Sentry gets; the load-time sends are counted through the real load code; no id, name or value reaches the line,
 * which comes through sentry-init.js's scrubbing whole; Demo Mode, a signed-out page and an offline one send
 * nothing; and the limit is one report a day by this device's clock, in UTC and in another zone.
 */
import { appSource } from './helpers/app-source.js';
import { sentryOptions } from './helpers/sentry-init-page.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deviceOnlyCounts,
  noteDeviceOnlyLayout,
  noteDeviceOnlyLoad,
  reportDeviceOnlyCounts,
  startDeviceOnlyCount,
  stopDeviceOnlyCount,
} from '../shared/device-only-count.ts';
import { settle } from './helpers/fake-supabase.js';

// The page's own minute-then-hourly look is stopped: each test looks when it says.
stopDeviceOnlyCount();

const CID = '3f2a9c1e-7b4d-4e8a-9f10-2c3d4e5f6a7b';
const CID2 = '3f2a9c1e-7b4d-4e8a-9f10-2c3d4e5f6a7c';
const SID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const LOCAL_SID = 'cmj2k9xq1'; // a student whose create has not landed
const AID = '9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b';
const TAG = '77777777-7777-4777-8777-777777777771';

let sentry, originalUseSupabase, originalDemo, originalOnLine, originalV2;

/** The report a fake Sentry got, read into its three parts, or null when nothing was sent. */
function sent(i = 0) {
  const call = sentry.captureMessage.mock.calls[i];
  if (!call) return null;
  const text = call[0];
  const m = /^Device-only count\. Held: (.*)\. Since last report: (.*)\. KB: (.*)\.$/.exec(text);
  expect(m, text).not.toBeNull();
  const read = part =>
    Object.fromEntries(
      part.split(', ').map(pair => {
        const at = pair.lastIndexOf(' ');
        return [pair.slice(0, at), Number(pair.slice(at + 1))];
      }),
    );
  return { text, held: read(m[1]), since: read(m[2]), kb: read(m[3]) };
}
const report = () => {
  expect(reportDeviceOnlyCounts()).toBe(true);
  return sent(sentry.captureMessage.mock.calls.length - 1);
};
const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const putCopy = (part, cid, value) => ClassCopies.set(part, cid, JSON.stringify(value));

beforeEach(() => {
  localStorage.clear();
  originalUseSupabase = _useSupabase;
  originalDemo = window.isDemoMode;
  originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');
  originalV2 = window.v2;
  _useSupabase = true;
  window.isDemoMode = () => false;
  // Sentry's SDK, loaded and started (sentry-init.js's stand-in has no client: see 'handed to Sentry' below).
  sentry = { captureMessage: vi.fn(), getClient: () => ({}) };
  window.Sentry = sentry;
});

afterEach(() => {
  _useSupabase = originalUseSupabase;
  window.isDemoMode = originalDemo;
  if (originalOnLine) Object.defineProperty(navigator, 'onLine', originalOnLine);
  else delete navigator.onLine;
  window.v2 = originalV2;
  delete window.Sentry;
  vi.useRealTimers();
  localStorage.clear();
});

describe('each count', () => {
  it('reports nothing held on an empty device, as zeros, grouped as one issue', () => {
    const r = report();
    expect(Object.values(r.held).every(n => n === 0)).toBe(true);
    expect(Object.values(r.since)).toEqual([0, 0, 0, 0]);
    expect(Object.keys(r.since)).toEqual(['A2 sent', 'B kept', 'K settings sent', 'K links sent']);
    expect(sentry.captureMessage.mock.calls[0][1]).toEqual({ level: 'info', fingerprint: ['device-only-count'] });
  });

  it('A: term ratings with the old dims, of a student not on the server, and IE with no date', () => {
    putCopy('term-ratings', CID, {
      [SID]: {
        'term-1': { narrative: 'Steady term.', dims: { engagement: 3 } },
        'term-2': { narrative: '', reportingBasis: 'ie', ieDeadline: null },
        'term-3': { narrative: '', reportingBasis: 'ie', ieDeadline: '2027-01-10' },
        'term-4': { narrative: '', dims: {} },
      },
      [LOCAL_SID]: { 'term-1': { narrative: 'New here.' } },
    });
    const r = report();
    expect([r.held.A1, r.held.A2, r.held.A3]).toEqual([1, 1, 1]);
  });

  it('C: goals, reflections, self-assessments and goal dates of a student not on the server', () => {
    putCopy('goals', CID, { [LOCAL_SID]: { sec1: 'Read more', sec2: '' }, [SID]: { sec1: 'Sent already' } });
    putCopy('reflections', CID, { [LOCAL_SID]: { sec1: { confidence: 3, text: 'I can' } } });
    putCopy('core-self', CID, {
      [LOCAL_SID]: { T1: { comm: { level: 3, text: 'x' }, think: { level: 2 } }, '': { social: { level: 4 } } },
      [SID]: { T1: { comm: { level: 1 } } },
    });
    putCopy('goal-dates', CID2, { [LOCAL_SID]: { sec1: '2026-12-01T10:00:00Z' } });
    const r = report();
    expect([r.held['C goals'], r.held['C reflections'], r.held['C self'], r.held['C dates']]).toEqual([1, 1, 3, 1]);
  });

  it('D: No School days and the pieces they moved', () => {
    put('gb-assign-cal-noschool-' + CID, {
      20261201: [
        { aid: AID, from: 20261201, to: 20261202 },
        { aid: 'x', from: 1, to: 2 },
      ],
      20261208: [],
    });
    put('gb-assign-cal-noschool-' + CID2, { 20261203: [{ aid: AID, from: 1, to: 2 }] });
    const r = report();
    expect([r.held['D days'], r.held['D moves']]).toEqual([3, 3]);
    expect(r.kb.D).toBe(1);
  });

  it('E: Suggested for Your Bank, the reports, the sentences offered and the answers', () => {
    put('gb-bank-suggest:' + CID + ':term-1', {
      by: {
        [SID]: { name: 'Maya Okafor', items: [{ text: 'Maya asks good questions.' }, { text: 'She is kind.' }] },
        [LOCAL_SID]: { name: 'Mo', items: [{ text: 'Mo reads daily.' }] },
      },
      decided: { k1: 'keep', k2: 'skip' },
      done: true,
    });
    put('gb-bank-suggest:' + CID + ':term-2', { by: {}, decided: {} });
    // Demo Mode's own key is not a signed-in teacher's.
    put('gb-bank-suggest-demo:sci8:term-1', { by: { st1: { name: 'x', items: [{ text: 'y' }] } }, decided: {} });
    const r = report();
    expect([r.held['E reports'], r.held['E offered'], r.held['E answers']]).toEqual([2, 3, 2]);
    expect(r.kb['E largest']).toBe(1);
  });

  it('F: Undo Last Marking, rows and columns, an empty list not counted', () => {
    put('gb_rowStatus_' + CID + '_' + SID, [{ aid: AID, was: null, now: 'missing' }]);
    put('gb_rowStatus_' + CID + '_' + LOCAL_SID, []);
    put('gb_bulkStatus_' + CID + '_' + AID, [{ sid: SID, status: 'excused' }]);
    const r = report();
    expect([r.held['F rows'], r.held['F columns']]).toEqual([1, 1]);
  });

  it('G: what Quiz Confirm wrote, quizzes and cells', () => {
    put('gb-quiz-written-' + CID, {
      [AID]: { [SID + '|points']: { score: 4, mod: 0 }, [SID + '|' + TAG]: { score: 3, mod: 1 } },
      other: {},
    });
    const r = report();
    expect([r.held['G quizzes'], r.held['G cells']]).toEqual([2, 2]);
  });

  it('H and I: category drafts, and backups with their sizes', () => {
    put('gb-category-draft-' + CID, { rows: [{ name: 'Tests', weight: 40 }] });
    put('gb-mig-bak-statuses-' + CID, { data: 'x'.repeat(5500), ts: 1 });
    put('gb-mig-bak-learningmap-' + CID2, { data: 'y'.repeat(100), ts: 1 });
    const r = report();
    expect([r.held['H drafts'], r.held['I backups']]).toEqual([1, 2]);
    expect([r.kb.I, r.kb['I largest']]).toEqual([6, 6]);
  });

  it('J: classes’ own starters, and those whose wording the teacher’s list lacks', () => {
    putCopy('obs-templates', 'teacher', [{ text: 'Shows effort' }]);
    putCopy('obs-templates', CID, [{ text: '  shows EFFORT ' }, { text: 'Asks questions' }]);
    putCopy('obs-templates', CID2, [{ text: 'asks questions' }, { text: 'Helps others' }]);
    putCopy('obs-templates', 'c9', []);
    const r = report();
    expect([r.held['J lists'], r.held['J starters']]).toEqual([2, 2]);
  });

  it('sizes every key by its kind', () => {
    putCopy('scores', CID, { [SID]: [{ assessmentId: AID, score: 3 }] });
    put('gb-category-draft-' + CID, { rows: [] });
    localStorage.setItem('gb-config', '{}');
    localStorage.setItem('someone-elses-key', 'z'.repeat(2500));
    const r = report();
    expect(r.kb.copies).toBe(1);
    expect(r.kb['only here']).toBe(1);
    expect(r.kb.view).toBe(1);
    expect(r.kb.unknown).toBe(3);
  });

  it('holds every number under six digits, so the scrubbing leaves it', () => {
    const many = {};
    for (let i = 0; i < 100001; i++) many[i] = [];
    put('gb-assign-cal-noschool-' + CID, many);
    expect(report().held['D days']).toBe(99999);
  });
});

describe('the load-time sends, counted where they fire', () => {
  it('A2: a term rating the server lacks, sent up at a load, each one', () => {
    const calls = [];
    window.v2 = { ...originalV2, saveTermRating: (...args) => calls.push(args) };
    saveTermRatings(CID, {
      [SID]: { 'term-1': { narrative: 'Only here.' }, 'term-2': { narrative: 'And here.' } },
    });
    _applyBundleTermRatings(CID, []);
    _applyBundleTermRatings(CID, [{ enrollment_id: SID, term: 1, narrative_html: 'x' }]);
    expect(calls).toHaveLength(3);
    expect(report().since['A2 sent']).toBe(3);
  });

  it('K: class settings sent up at a load, and a curriculum link at start-up', async () => {
    const sentRpc = [];
    const originalGetSupabase = getSupabase;
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        sentRpc.push([name, payload]);
        return Promise.resolve({ data: null, error: null });
      },
    });
    try {
      // A scale only this device has, saved before the server stored scales.
      putCopy('courseconfig', CID, { gradingScale: { A: 86 } });
      delete _cache.courseConfigs[CID];
      _applyBundleCourseConfig(CID, { grading_scale: null, category_weights: null }, { id: CID });
      _sendUpCurriculumTags([{ id: CID, curriculum_tags: null }], { [CID]: { curriculumTags: ['PHIL12'] } });
      _sendUpCurriculumTags([{ id: CID2, curriculum_tags: ['SS10'] }], { [CID2]: { curriculumTags: ['SS9'] } });
      await settle();
    } finally {
      globalThis.getSupabase = originalGetSupabase;
    }
    expect(sentRpc.map(c => c[0]).filter(n => n === 'update_course')).toHaveLength(2);
    const r = report();
    expect([r.since['K settings sent'], r.since['K links sent']]).toEqual([1, 1]);
  });

  it('B: a load that keeps a layout the server has none of, unless its save waits or the class is not on the server', () => {
    putCopy('report-config', CID, { blocks: ['header'], _preset: 'custom' });
    putCopy('report-config', CID2, { _preset: 'brief' });
    noteDeviceOnlyLayout(CID);
    noteDeviceOnlyLayout(CID2); // only a preset: no layout
    noteDeviceOnlyLayout('c' + Date.now().toString(36));
    const originalQueue = window.v2Queue;
    window.v2Queue = { queued: name => (name === 'save_report_config' ? [{ payload: { p_course_id: CID } }] : []) };
    try {
      noteDeviceOnlyLayout(CID);
    } finally {
      window.v2Queue = originalQueue;
    }
    expect(report().since['B kept']).toBe(1);
  });

  // Pin moved (the server move, step 1): that branch now also sends the layout once, so it calls
  // StudentRecordsSync.sendLayout, which asks noteDeviceOnlyLayout first (was: noteDeviceOnlyLayout itself).
  it('the class load asks about the layout only when the server sent none', () => {
    const src = appSource(new URL('../shared/data-class-bundle.ts', import.meta.url));
    expect(src).toMatch(
      /Object\.keys\(rc\.blocks_config\)\.length > 0\)[\s\S]{0,200}\} else if \(_writesEnabled\(\)\) StudentRecordsSync\.sendLayout\(cid\);/,
    );
    const sync = appSource(new URL('../shared/student-records-sync.ts', import.meta.url));
    expect(sync).toMatch(/sendLayout\(cid[^)]*\) \{[\s\S]{0,120}if \(!noteDeviceOnlyLayout\(cid\)/);
  });

  it('starts again from zero after each report, and ignores what it does not know', () => {
    noteDeviceOnlyLoad('K link');
    noteDeviceOnlyLoad('K link');
    noteDeviceOnlyLoad('not a send');
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0));
    expect(report().since['K links sent']).toBe(2);
    vi.setSystemTime(new Date(2026, 11, 16, 9, 0));
    expect(report().since['K links sent']).toBe(0);
  });
});

describe('no id, name or value reaches Sentry', () => {
  const PERSONAL = [
    CID,
    CID2,
    SID,
    AID,
    TAG,
    LOCAL_SID,
    'Maya',
    'Okafor',
    'asks good questions',
    'Read more',
    'Shows effort',
    'Helps others',
    'Tests',
    '2026',
    'sci8',
    'statuses',
    'learningmap',
  ];

  function seedEverything() {
    putCopy('term-ratings', CID, {
      [SID]: { 'term-1': { narrative: 'Maya Okafor asks good questions', dims: { engagement: 3 } } },
      [LOCAL_SID]: { 'term-2': { reportingBasis: 'ie', ieDeadline: null } },
    });
    putCopy('goals', CID, { [LOCAL_SID]: { sec1: 'Read more' } });
    putCopy('goal-dates', CID, { [LOCAL_SID]: { sec1: '2026-12-01' } });
    putCopy('obs-templates', CID, [{ text: 'Shows effort' }, { text: 'Helps others' }]);
    put('gb-assign-cal-noschool-' + CID, { 20261201: [{ aid: AID, from: 20261201, to: 20261202 }] });
    put('gb-bank-suggest:' + CID + ':term-1', {
      by: { [SID]: { name: 'Maya Okafor', items: [{ text: 'Maya asks good questions.' }] } },
      decided: { [SID + ':0']: 'keep' },
    });
    put('gb_rowStatus_' + CID + '_' + SID, [{ aid: AID, was: null, now: 'missing' }]);
    put('gb-quiz-written-' + CID, { [AID]: { [SID + '|' + TAG]: { score: 3, mod: 0 } } });
    put('gb-category-draft-' + CID, { rows: [{ name: 'Tests', weight: 40 }] });
    put('gb-mig-bak-statuses-' + CID, { data: 'Maya Okafor 2026-12-01', ts: Date.now() });
  }

  it('the line names kinds and numbers only', () => {
    seedEverything();
    noteDeviceOnlyLoad('A2');
    const { text } = report();
    PERSONAL.forEach(v => expect(text, v).not.toContain(v));
    // Every word is one of the report's own; every other token is a count.
    const words = new Set(
      'Device-only count Held held Since last report KB A1 A2 A3 C goals reflections self dates D days moves E reports offered answers F rows columns G quizzes cells H drafts I backups J lists starters sent B kept K settings links largest copies only here view unknown'.split(
        ' ',
      ),
    );
    text
      .split(/[ ,.:]+/)
      .filter(Boolean)
      .forEach(token => expect(words.has(token) || /^\d{1,5}$/.test(token), token).toBe(true));
  });

  it('comes through sentry-init.js’s scrubbing whole', () => {
    seedEverything();
    const { text } = report();
    const opts = sentryOptions(appSource(new URL('../shared/sentry-init.js', import.meta.url)));
    const event = opts.beforeSend({ message: text, fingerprint: ['device-only-count'], level: 'info' }, {});
    expect(event.message).toBe(text);
    expect(event.fingerprint).toEqual(['device-only-count']);
  });

  it('keeps on the device only a day and counts', () => {
    seedEverything();
    noteDeviceOnlyLoad('K settings');
    report();
    noteDeviceOnlyLoad('B');
    const note = localStorage.getItem('device-only-count');
    expect(JSON.parse(note)).toEqual({ day: expect.stringMatching(/^\d{4}-\d\d-\d\d$/), since: { B: 1 } });
  });
});

describe('who reports', () => {
  it('Demo Mode counts nothing and sends nothing', () => {
    window.isDemoMode = () => true;
    noteDeviceOnlyLoad('A2');
    putCopy('report-config', CID, { blocks: ['header'] });
    noteDeviceOnlyLayout(CID);
    expect(reportDeviceOnlyCounts()).toBe(false);
    expect(sentry.captureMessage).not.toHaveBeenCalled();
    expect(localStorage.getItem('device-only-count')).toBeNull();
  });

  it('a page not signed in sends nothing', () => {
    _useSupabase = false;
    expect(reportDeviceOnlyCounts()).toBe(false);
    expect(sentry.captureMessage).not.toHaveBeenCalled();
  });

  it('offline it waits, and the day is not used up', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    expect(reportDeviceOnlyCounts()).toBe(false);
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    expect(reportDeviceOnlyCounts()).toBe(true);
  });

  it('a page with no Sentry (localhost) sends nothing', () => {
    delete window.Sentry;
    expect(reportDeviceOnlyCounts()).toBe(false);
    expect(localStorage.getItem('device-only-count')).toBeNull();
  });

  it('a Sentry that throws breaks nothing', () => {
    sentry.captureMessage = () => {
      throw new Error('blocked');
    };
    expect(reportDeviceOnlyCounts()).toBe(false);
  });
});

describe('handed to Sentry: the day is used only once the SDK has the line', () => {
  // sentry-init.js's stand-in: it holds a call until the SDK file arrives, then the SDK adds itself to the object;
  // a file that never arrives (a content blocker) leaves its calls dropped. Each test is a page of its own.
  const standIn = () => ({ captureMessage: vi.fn(), captureException: () => {} });
  const page = async () => {
    // A query on a .ts import is not read as TypeScript, so a fresh copy comes from emptying the module cache.
    vi.resetModules();
    const fresh = await import('../shared/device-only-count.ts');
    fresh.stopDeviceOnlyCount();
    return fresh;
  };
  const note = () => JSON.parse(localStorage.getItem('device-only-count') || '{}');

  it('waits for the SDK, then marks the day and takes off only the tallies the line carried', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0));
    const fresh = await page();
    sentry = window.Sentry = standIn();
    noteDeviceOnlyLoad('K link');
    noteDeviceOnlyLoad('K link');
    expect(fresh.reportDeviceOnlyCounts()).toBe(true);
    expect(sent().since['K links sent']).toBe(2);
    expect(note()).toEqual({ since: { 'K link': 2 } });
    noteDeviceOnlyLoad('K link'); // while the SDK loads
    expect(fresh.reportDeviceOnlyCounts()).toBe(false); // one line at a time
    vi.advanceTimersByTime(60 * 1000);
    expect(note().day).toBeUndefined();
    Object.assign(sentry, { getClient: () => ({}) }); // the SDK arrives and starts
    vi.advanceTimersByTime(5000);
    expect(note()).toEqual({ day: '2026-12-15', since: { 'K link': 1 } });
    expect(sentry.captureMessage).toHaveBeenCalledTimes(1);
  });

  it('an SDK that never loads leaves the day unused and the tallies kept, for the next page', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0));
    const blocked = await page();
    sentry = window.Sentry = standIn();
    noteDeviceOnlyLoad('A2');
    noteDeviceOnlyLoad('A2');
    expect(blocked.reportDeviceOnlyCounts()).toBe(true);
    vi.advanceTimersByTime(3 * 60 * 60 * 1000);
    expect(note()).toEqual({ since: { A2: 2 } });

    vi.setSystemTime(new Date(2026, 11, 15, 10, 0));
    const next = await page();
    sentry = window.Sentry = { captureMessage: vi.fn(), getClient: () => ({}) };
    expect(next.reportDeviceOnlyCounts()).toBe(true);
    expect(sent().since['A2 sent']).toBe(2);
    expect(note()).toEqual({ day: '2026-12-15', since: {} });
  });
});

describe('once a day, by this device’s clock', () => {
  const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();

  it('once on a day, again on the next, whatever the hour', () => {
    expect(reportDeviceOnlyCounts(at(15, 0, 1))).toBe(true);
    expect(reportDeviceOnlyCounts(at(15, 12))).toBe(false);
    expect(reportDeviceOnlyCounts(at(15, 23, 59))).toBe(false);
    expect(reportDeviceOnlyCounts(at(16, 0, 1))).toBe(true);
    expect(reportDeviceOnlyCounts(at(16, 23))).toBe(false);
    expect(sentry.captureMessage).toHaveBeenCalledTimes(2);
  });

  it('a reload does not report again the same day', async () => {
    expect(reportDeviceOnlyCounts(at(15, 9))).toBe(true);
    vi.resetModules();
    const fresh = await import('../shared/device-only-count.ts');
    fresh.stopDeviceOnlyCount();
    expect(fresh.reportDeviceOnlyCounts(at(15, 10))).toBe(false);
  });

  describe.each(['UTC', 'America/Vancouver', 'Pacific/Honolulu', 'Asia/Kolkata'])('in %s', zone => {
    let originalTz;
    beforeEach(() => {
      originalTz = process.env.TZ;
      process.env.TZ = zone;
    });
    afterEach(() => {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    });

    it('the day turns at local midnight, not UTC’s', () => {
      const before = new Date(2026, 11, 15, 23, 50).getTime();
      const after = new Date(2026, 11, 16, 0, 10).getTime();
      expect(reportDeviceOnlyCounts(before)).toBe(true);
      expect(reportDeviceOnlyCounts(after)).toBe(true);
      // Across UTC's midnight but not the device's: one day here, unless the device is on UTC.
      localStorage.clear();
      const utcBefore = Date.UTC(2026, 11, 16, 23, 50);
      const utcAfter = Date.UTC(2026, 11, 17, 0, 10);
      const sameHere = new Date(utcBefore).getDate() === new Date(utcAfter).getDate();
      expect(reportDeviceOnlyCounts(utcBefore)).toBe(true);
      expect(reportDeviceOnlyCounts(utcAfter)).toBe(!sameHere);
      expect(sameHere).toBe(zone !== 'UTC');
    });
  });

  it('the page looks a minute after it opens, then hourly, and reports once a day', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 15, 8, 0));
    const stop = startDeviceOnlyCount();
    try {
      vi.advanceTimersByTime(59 * 1000);
      expect(sentry.captureMessage).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(sentry.captureMessage).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(15 * 60 * 60 * 1000); // to 23:01, hourly looks
      expect(sentry.captureMessage).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(60 * 60 * 1000); // past midnight
      expect(sentry.captureMessage).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(10 * 60 * 60 * 1000);
      expect(sentry.captureMessage).toHaveBeenCalledTimes(2);
    } finally {
      stop();
    }
  });
});
