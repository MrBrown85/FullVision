/**
 * The first send of what a device already holds (the server move, step 1, Rule F).
 *
 * A report layout the server never got: a class download that answers with no layout, to a device that has one no
 * save is carrying, sends it, once for the class on this device. A term rating the server has no row for is sent
 * by the load as before, now with the date it was last changed, so it cannot beat a newer change. Both need a full
 * download, so the saved copy's schema is 7: a copy an earlier build saved is downloaded whole once.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { CID, ENR, forgetMemory, setOnline, signIn } from './helpers/signed-in-class.js';

const MARK = 'fv-sent-up:' + CID + ':report-config';
const LAYOUT = { header: { enabled: true }, comments: { enabled: false }, _preset: 'brief' };

let s;
beforeEach(() => {
  s = signIn();
  s.server.bundle.report_config = { blocks_config: {}, preset: null };
});
afterEach(() => {
  vi.useRealTimers();
  s.signOut();
});

const mine = layout => ClassCopies.set('report-config', CID, JSON.stringify(layout));
async function load() {
  await initData(CID);
  await settle();
  await s.sendAll();
}
/* The page opened again, with the class changed on the server so it is downloaded whole. */
async function loadWhole() {
  s.server.version += 1;
  forgetMemory();
  await load();
}

describe('a report layout only this device has', () => {
  it('is sent when the server’s is empty, with its preset, and this device keeps showing it', async () => {
    mine(LAYOUT);
    await load();
    const sent = s.callsTo('save_report_config');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      p_course_id: CID,
      p_blocks_config: { header: { enabled: true }, comments: { enabled: false } },
      p_preset: 'brief',
    });
    expect(sent[0].p_idempotency_key).toBeTruthy();
    expect(sent[0].p_made_ms_ago).toBeGreaterThanOrEqual(0);
    expect(localStorage.getItem(MARK)).toBe('1');
    expect(getReportConfig(CID)).toEqual(LAYOUT);
  });

  it('is sent once: a later download that still has none sends nothing more', async () => {
    mine(LAYOUT);
    await load();
    await loadWhole();
    await loadWhole();
    expect(s.callsTo('save_report_config')).toHaveLength(1);
    expect(getReportConfig(CID)).toEqual(LAYOUT);
  });

  it('is not sent when the server has a layout: the server’s is shown', async () => {
    mine(LAYOUT);
    s.server.bundle.report_config = { blocks_config: { header: { enabled: false } }, preset: 'full' };
    await load();
    expect(s.callsTo('save_report_config')).toEqual([]);
    expect(localStorage.getItem(MARK)).toBeNull();
    expect(getReportConfig(CID)).toEqual({ header: { enabled: false }, _preset: 'full' });
  });

  it('is not sent when this device has none, or one with no block', async () => {
    await load();
    mine({ _preset: 'brief' });
    await loadWhole();
    expect(s.callsTo('save_report_config')).toEqual([]);
    expect(localStorage.getItem(MARK)).toBeNull();
  });

  it('is not sent while its own save waits: that save carries it', async () => {
    await load();
    setOnline(false);
    saveReportConfig(CID, LAYOUT);
    await settle();
    expect(window.v2Queue.queued('save_report_config')).toHaveLength(1);
    StudentRecordsSync.sendLayout(CID);
    await settle();
    expect(window.v2Queue.queued('save_report_config')).toHaveLength(1);
    expect(localStorage.getItem(MARK)).toBeNull();
  });

  it('a save the outbox refused (it is full) leaves no note, so the next load sends it', async () => {
    mine(LAYOUT);
    const push = window.v2Queue.push;
    window.v2Queue.push = () =>
      Object.assign(Promise.resolve({ data: null, error: { message: 'queue_full' } }), { refused: 'queue_full' });
    try {
      await load();
    } finally {
      window.v2Queue.push = push;
    }
    expect(s.callsTo('save_report_config')).toEqual([]);
    expect(localStorage.getItem(MARK)).toBeNull();
    expect(getReportConfig(CID)).toEqual(LAYOUT);

    await loadWhole();
    expect(s.callsTo('save_report_config')).toHaveLength(1);
    expect(localStorage.getItem(MARK)).toBe('1');
  });

  it('Demo Mode sends nothing and notes nothing', async () => {
    mine(LAYOUT);
    const demo = window.isDemoMode;
    window.isDemoMode = () => true;
    try {
      StudentRecordsSync.sendLayout(CID);
      await settle();
    } finally {
      window.isDemoMode = demo;
    }
    expect(window.v2Queue.stats().queued).toBe(0);
    expect(s.fake.calls).toEqual([]);
    expect(localStorage.getItem(MARK)).toBeNull();
  });
});

describe('a term rating the server has no row for', () => {
  it('is sent by the load with the date it was last changed', async () => {
    const T0 = new Date('2026-12-16T17:00:00Z').getTime();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
    const modified = new Date(T0 - 10 * 86_400_000).toISOString();
    ClassCopies.set(
      'term-ratings',
      CID,
      JSON.stringify({ [ENR]: { 'term-1': { narrative: '<p>Typed ten days ago</p>', created: modified, modified } } }),
    );
    await load();
    const sent = s.callsTo('save_term_rating');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ p_enrollment_id: ENR, p_term: 1 });
    expect(sent[0].p_payload.narrative_html).toBe('<p>Typed ten days ago</p>');
    expect(sent[0].p_made_ms_ago).toBe(10 * 86_400_000);
  });
});

describe('the saved copy’s schema is 7', () => {
  const fetches = () => s.callsTo('get_class_bundle').map(p => p.p_if_version);

  it('a copy an earlier build saved (schema 6) is downloaded whole once, which reaches the first send', async () => {
    await load();
    expect(_classMeta(CID).schema).toBe(7);
    // As the build before this one left it: the same class, its copy marked 6, and a layout never sent.
    _saveClassMeta(CID, { schema: 6 });
    mine(LAYOUT);
    forgetMemory();
    s.fake.calls.length = 0;

    await load();
    // Not "has version 1 changed?", which the server would answer "not modified", skipping the send.
    expect(fetches()).toEqual([null]);
    expect(s.callsTo('save_report_config')).toHaveLength(1);
    expect(_classMeta(CID).schema).toBe(7);

    // Opened again: the copy is used and only checked.
    forgetMemory();
    s.fake.calls.length = 0;
    await load();
    expect(fetches()).toEqual([1]);
    expect(s.callsTo('save_report_config')).toEqual([]);
  });
});
