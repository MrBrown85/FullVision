/**
 * Seven saves carry an idempotency key (slice 2 of
 * docs/plans/device-only-to-server-plan.md; the server's side is
 * migrations/2026121501_idempotency_keys_seven.sql).
 *
 * save_term_rating, save_report_config, update_course, upsert_goal,
 * upsert_core_self_assessment, upsert_reflection and save_term_attendance are
 * in FV_IDEMPOTENT_RPCS, so each save sends p_idempotency_key: the outbox
 * entry's id. A save sent again after its answer was lost carries the same
 * key, so the server writes it once; two saves of the same thing carry two
 * keys, so the second is never taken for the first.
 *
 * The server here is tests/helpers/fake-supabase.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';
import { syntheticClass } from './eval-fixture.js';

// Production loads the outbox next to shared/data.js; so does this test.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.js')), {
  filename: 'shared/offline-queue.js',
});

const CID = 'e0000000-0000-4000-8000-000000000001';
const ENR = 'e0000000-0000-4000-8000-000000000100';
const SEC = 'e0000000-0000-4000-8000-000000000400';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SEVEN = [
  'save_term_rating',
  'save_report_config',
  'update_course',
  'upsert_goal',
  'upsert_core_self_assessment',
  'upsert_reflection',
  'save_term_attendance',
];

/* Each save, as the app makes it. `n` makes two saves of the same thing differ. */
const SAVES = {
  save_term_rating: n => window.v2.saveTermRating(ENR, 1, { narrativeHtml: '<p>Comment ' + n + '</p>' }),
  save_report_config: n => window.v2.saveReportConfig(CID, { header: { enabled: n % 2 === 0 } }, null),
  update_course: n => saveCourseConfig(CID, Object.assign({}, getCourseConfig(CID), { decayWeight: 0.1 + 0.01 * n })),
  upsert_goal: n => window.v2.saveGoal(ENR, SEC, 'Goal ' + n),
  upsert_core_self_assessment: n => window.v2.saveCoreSelfAssessment(ENR, 'CT', 'T1', 3, 'I can ' + n, null),
  upsert_reflection: n => window.v2.saveReflection(ENR, SEC, 'Reflection ' + n, 3),
  save_term_attendance: n => window.v2.saveTermAttendance(ENR, 1, n, 0),
};

let fake;
let original;
let version;

const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
const callsTo = name => fake.calls.filter(c => c.name === name).map(c => c.params);
async function sendAll() {
  setOnline(true);
  await window.v2Queue.flush();
  await settle();
}

beforeEach(async () => {
  original = { getSupabase: globalThis.getSupabase, useSupabase: _useSupabase, teacher: _teacherId };
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-a';
  globalThis.__FV_CLASS_BUNDLE = true;
  localStorage.clear();
  version = 1;
  fake = makeFakeSupabase();
  fake.on('get_class_bundle', p =>
    p.p_if_version === version
      ? { data: { not_modified: true, version }, error: null }
      : { data: Object.assign(syntheticClass(), { version }), error: null },
  );
  fake.on('list_course_grade_returns', () => ({ data: {}, error: null }));
  globalThis.getSupabase = () => fake;
  setOnline(true);
  window.v2Queue.clear();
  saveCourses({ [CID]: { id: CID, name: 'History 12' } });
  saveConfig({ activeCourse: CID });
  await initData(CID);
  await settle();
  fake.calls.length = 0;
});

afterEach(() => {
  window.v2Queue.clear();
  globalThis.getSupabase = original.getSupabase;
  _useSupabase = original.useSupabase;
  _teacherId = original.teacher;
  globalThis.__FV_CLASS_BUNDLE = false;
  setOnline(true);
  localStorage.clear();
});

describe('the seven are listed as taking a key', () => {
  it.each(SEVEN)('%s is in FV_IDEMPOTENT_RPCS', name => {
    expect(FV_IDEMPOTENT_RPCS[name]).toBe(true);
  });
});

describe('each save sends a key', () => {
  it.each(SEVEN)('%s: one uuid key, the outbox entry’s id', async name => {
    setOnline(false);
    SAVES[name](1);
    await settle();
    const queued = window.v2Queue.queued(name);
    expect(queued).toHaveLength(1);
    await sendAll();
    const sent = callsTo(name);
    expect(sent).toHaveLength(1);
    expect(sent[0].p_idempotency_key).toMatch(UUID);
    expect(sent[0].p_idempotency_key).toBe(queued[0].id);
  });

  it.each(SEVEN)(
    '%s: two saves of the same thing carry two keys, so the second is not taken for the first',
    async name => {
      SAVES[name](1);
      await settle();
      await sendAll();
      SAVES[name](2);
      await settle();
      await sendAll();
      const keys = callsTo(name).map(p => p.p_idempotency_key);
      expect(keys).toHaveLength(2);
      keys.forEach(k => expect(k).toMatch(UUID));
      expect(keys[0]).not.toBe(keys[1]);
    },
  );
});

describe('a save sent again carries the same key', () => {
  it.each(SEVEN)('%s: the answer lost once, the retry sends the same key and the same words', async name => {
    fake.failNext(name, 1);
    SAVES[name](1);
    await settle();
    await sendAll();
    await sendAll();
    const sent = callsTo(name);
    expect(sent.length).toBeGreaterThanOrEqual(2);
    const keys = new Set(sent.map(p => p.p_idempotency_key));
    expect(keys.size).toBe(1);
    expect([...keys][0]).toMatch(UUID);
    // Pin moved (2026121601): six of the seven also say how long ago the change was made, worked out at each
    // attempt, so the retry's age is the first's or more. The words are the same (was: the whole payload equal).
    const { p_idempotency_key: _k0, p_made_ms_ago: age0, ...first } = sent[0];
    const { p_idempotency_key: _k1, p_made_ms_ago: age1, ...last } = sent[sent.length - 1];
    expect(last).toEqual(first);
    if (age0 === undefined) expect(age1).toBeUndefined();
    else expect(age1).toBeGreaterThanOrEqual(age0);
    expect(fake.committedCount(name)).toBe(1);
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });
  });

  it.each(SEVEN)('%s: queued offline, it goes with the key it was queued with', async name => {
    setOnline(false);
    SAVES[name](1);
    await settle();
    const id = window.v2Queue.queued(name)[0].id;
    await sendAll();
    expect(callsTo(name)[0].p_idempotency_key).toBe(id);
  });
});

describe('Return Grades asked straight from the server', () => {
  it('the update_course that starts holding grades carries a key', async () => {
    fake.on('update_course', () => ({ data: null, error: null }));
    await saveReturnSettings(CID, { return_grades: 'on_return' });
    await settle();
    const sent = callsTo('update_course');
    expect(sent.length).toBeGreaterThanOrEqual(1);
    expect(sent[0].p_idempotency_key).toMatch(UUID);
  });

  it('asked again after a token refresh, the same key', async () => {
    let n = 0;
    fake.on('update_course', () =>
      ++n === 1 ? { data: null, error: { message: 'JWT expired' } } : { data: null, error: null },
    );
    const was = globalThis.refreshSupabaseSession;
    globalThis.refreshSupabaseSession = () => Promise.resolve({ session: { access_token: 't' } });
    try {
      await saveReturnSettings(CID, { return_grades: 'on_return' });
      await settle();
    } finally {
      globalThis.refreshSupabaseSession = was;
    }
    const keys = callsTo('update_course').map(p => p.p_idempotency_key);
    expect(keys.length).toBe(2);
    expect(keys[0]).toMatch(UUID);
    expect(keys[1]).toBe(keys[0]);
  });
});

describe('Demo Mode sends nothing', () => {
  it.each(SEVEN)('%s', async name => {
    globalThis.isDemoMode = () => true;
    try {
      SAVES[name](1);
      await settle();
      await sendAll();
    } finally {
      delete globalThis.isDemoMode;
    }
    expect(callsTo(name)).toEqual([]);
  });
});
