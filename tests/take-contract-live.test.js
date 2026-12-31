/**
 * TakeSync's contract (tests/helpers/take-contract.js) run against the live half (s/take-sync-live.ts) through the
 * real queue (s/take-sync-queue.ts) and the real student-submit handler (supabase/functions/student-submit/handler.ts,
 * take-routes.ts), whose database and Storage answer as 2026120108_recording_takes.sql (git tag before-lean) and the bucket
 * student-takes do (tests/helpers/fake-take-database.js). The same suite the Demo half passes
 * (tests/take-contract.test.js), so a screen written against Demo Mode works live; then what only the live half does.
 *
 * The contract names its pieces and students 'work-1' and 'stu-1'; the page's askClass is stood in for here, giving
 * each student a session and turning those names into the UUIDs the routes take (and back in the answers).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';
import { fakeTakeWorld } from './helpers/fake-take-database.js';
import { STUDENT, describeTakeContract } from './helpers/take-contract.js';

const load = file => runInThisContext(appSource(file), { filename: file });
['s/take-sync-device.ts', 's/take-sync-queue.ts', 's/take-sync.ts', 's/take-sync-live.ts'].forEach(load);
const live = window.TakeSyncLive;
const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const dev = () => window.TakeSyncDevice;

let world;
let asked;
let inflight = 0;
// Taken before any test fakes the timers: the handler's hashing (Web Crypto) finishes on the real event loop.
const realImmediate = globalThis.setImmediate;
const tick = () => new Promise(r => realImmediate(r));

/* Lets `ms` of fake time pass in steps, and after each step lets every call to the handler finish on
   the real event loop, so a retry the queue sets for later meets the answers the calls before it got. */
async function advance(ms) {
  let left = ms;
  do {
    // A second at a time near now; over long spans (the 24-hour rule) half a minute, the queue's longest wait.
    const step = Math.min(ms - left < 120000 ? 1000 : 30000, left);
    await vi.advanceTimersByTimeAsync(step);
    left -= step;
    for (let i = 0; i < 200000 && (inflight > 0 || i < 3); i++) {
      await tick();
      await vi.advanceTimersByTimeAsync(0);
    }
  } while (left > 0);
}

/* The page's askClass as the live half sees it: the device's session added, through the real handler. */
function page() {
  world = fakeTakeWorld();
  asked = [];
  const handle = makeHandler({ region: 'ca-central-1', ipKey: 'k', store: world.store, db: world.db, log: () => {} });
  const { uuid, name } = world.ids;
  const named = t => (t && t.assessment_id ? { ...t, assessment_id: name(t.assessment_id) || t.assessment_id } : t);
  window.StudentPage = {
    askClass: async (route, body, student) => {
      inflight++;
      try {
        return await askOnce(route, body, student);
      } finally {
        inflight--;
      }
    },
  };
  async function askOnce(route, body, student) {
    asked.push({ route, body, student });
    if (!world.sim.online()) return { ok: false, error: 'network' };
    const b = { ...body, route, session: ('tok-' + student).padEnd(64, '.'), enrollment_id: uuid(student) };
    if (typeof b.assessment_id === 'string') b.assessment_id = uuid(b.assessment_id);
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://fullvision.ca',
          'cf-connecting-ip': '203.0.113.7',
        },
        body: JSON.stringify(b),
      }),
    );
    const r = await res.json();
    if (r.take) r.take = named(r.take);
    if (r.takes) r.takes = r.takes.map(named);
    return r;
  }
  vi.stubGlobal('fetch', (url, init) => world.fetch(url, init));
}

function liveHarness() {
  page();
  const store = dev().memoryStore();
  let devices = 0;
  const mk = (student, st, deviceId) => window.TakeSyncMake({ demo: false, store: st, student, deviceId });
  const sync = mk(STUDENT, store, 'device-one-0001');
  return {
    sync,
    reopen: student => mk(student || STUDENT, store, 'device-one-0001'),
    other: student => mk(student || STUDENT, dev().memoryStore(), 'device-other-' + ++devices),
    otherDevice: () => mk(STUDENT, dev().memoryStore(), 'device-other-' + ++devices),
    network: on => world.sim.network(on),
    expireLinks: () => world.sim.expireLinks(),
    server: world.server,
    deviceKeys: () => sync.device.keys(),
    advance,
  };
}

afterEach(() => vi.unstubAllGlobals());

describeTakeContract('Live half', liveHarness);

describe('what only the live half does', () => {
  let h;
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-01T18:00:00.000Z') });
    h = liveHarness();
  });
  afterEach(() => vi.useRealTimers());
  const piece = (n, fill) => new Blob([new Uint8Array(n).fill(fill)]);

  it('asks only its five routes, each for the student who recorded the take', async () => {
    const take = h.sync.begin('work-1', { mime: 'audio/webm' });
    h.sync.push(take, 0, piece(4, 1), 10000);
    await h.advance(0);
    await h.sync.recover('work-1');
    h.sync.dropped(take);
    await h.advance(0);
    expect(new Set(asked.map(a => a.route))).toEqual(
      new Set(['rec-take-start', 'rec-take-links', 'rec-take-list', 'rec-take-read', 'rec-take-drop']),
    );
    expect(asked.every(a => a.student === STUDENT)).toBe(true);
    // Every call but the drop names this device, so the server can tell it from another.
    expect(asked.filter(a => a.route !== 'rec-take-drop').every(a => a.body.device === h.sync.deviceId)).toBe(true);
    expect(Object.keys(live.ROUTES).sort()).toEqual([
      'rec-take-drop',
      'rec-take-links',
      'rec-take-list',
      'rec-take-read',
      'rec-take-start',
    ]);
  });

  it('the take on the server has the device’s id; a piece’s length rides with the next links call, never its own', async () => {
    const take = h.sync.begin('work-1', { mime: 'audio/webm' });
    h.sync.push(take, 0, piece(4, 1), 9500);
    await h.advance(0);
    expect(asked[0].body).toMatchObject({ take_id: take.id, mime: 'audio/webm' });
    expect(asked.filter(a => a.route === 'rec-take-links' && a.body.count === 0)).toEqual([]);
    expect((await h.sync.unfinished('work-1')).ms).toBe(10000); // not told yet: the interval
    await live.links(take, 1, 60);
    expect(asked.filter(a => a.route === 'rec-take-links').pop().body.ms).toEqual([[0, 9500]]);
    expect((await h.sync.unfinished('work-1')).ms).toBe(9500);
  });

  it('a length over 15 seconds is told as 15', async () => {
    const take = h.sync.begin('work-1', { mime: 'audio/webm' });
    h.sync.push(take, 0, piece(4, 1), 40000);
    await h.advance(0);
    await live.links(take, 1, 60);
    expect((await h.sync.unfinished('work-1')).ms).toBe(15000);
  });

  it('a piece is uploaded as opaque bytes, never overwriting, and with keepalive only as the page closes', async () => {
    const sent = [];
    vi.stubGlobal('fetch', (url, init) => (sent.push(init), world.fetch(url, init)));
    const take = h.sync.begin('work-1', { mime: 'audio/webm' });
    h.sync.push(take, 0, piece(4, 1), 1000);
    await h.advance(0);
    expect(sent[0]).toMatchObject({ method: 'PUT', keepalive: false, credentials: 'omit' });
    expect(sent[0].headers).toEqual({ 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' });
  });

  it('a take started again after a sign-in is the same take; a newer take started elsewhere wins', async () => {
    const take = h.sync.begin('work-1', { mime: 'audio/webm' });
    h.network(false);
    h.sync.push(take, 0, piece(4, 1), 1000);
    await h.advance(0);
    h.network(true);
    await h.advance(60000);
    expect(h.server.pieces('work-1', STUDENT)).toEqual([0]);
    expect(await live.start(take)).toEqual({ takeId: take.id });
    expect(h.server.takes(STUDENT)).toBe(1);
  });

  it('a non-UUID take id is turned into the same UUID every time', () => {
    const a = live.liveId('take-lx1-abc');
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(live.liveId('take-lx1-abc')).toBe(a);
    expect(live.liveId('take-lx1-abd')).not.toBe(a);
  });

  it('a recovery fetches each piece of the run once, 200 at a time', async () => {
    const take = h.sync.begin('work-1', { mime: 'audio/webm' });
    for (let s = 0; s < 205; s++) h.sync.push(take, s, piece(1, s % 250), 1000);
    await h.advance(0);
    asked.length = 0;
    const rec = await h.other().recover('work-1');
    // Pieces 0 to 179 were told with the links calls at 60, 120 and 180; the last 25 count as 10 seconds each.
    expect(rec.ms).toBe(180 * 1000 + 25 * 10000);
    expect(rec.blob.size).toBe(205);
    expect(asked.filter(a => a.route === 'rec-take-read').map(a => a.body.from)).toEqual([0, 200]);
  });

  it('signed out answers session_ended, and a call for another student is refused by the page', async () => {
    window.StudentPage.askClass = async () => ({ ok: false, error: 'signed_out' });
    await expect(h.sync.unfinished('work-1')).rejects.toThrow('session_ended');
    window.StudentPage.askClass = async () => ({ ok: false, error: 'other_student' });
    await expect(live.list('work-1', 'stu-9')).rejects.toThrow('session_ended');
  });
});
