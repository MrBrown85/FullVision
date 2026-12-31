/**
 * A take saved as it is recorded, through the student-submit edge function (supabase/functions/student-submit/
 * take-routes.ts; the database side is 2026120108_recording_takes.sql, git tag before-lean), with a stand-in database
 * and bucket.
 *
 * - The five routes, each one statement with the hashed address last; a request of the wrong shape refused before
 *   the database is asked.
 * - rec-take-links signs one upload link in student-takes for each name the database gave, only when every name is
 *   this student's take and the piece it says; no download is ever signed there, and nothing is read.
 * - rec-take-read signs 60-second download links in student-takes for the names the database gave, and only those.
 * - Answers are rebuilt field by field; refusals pass on by name (take_exists with its take), any other is not_found.
 * - The removal worker deletes a piece queued in student-takes, and nothing outside a piece's shape.
 * - A log line holds no id, path or link.
 */
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { SQL as SEND_SQL } from '../supabase/functions/student-submit/send-routes.ts';
import { SQL, TAKE_ROUTES, deviceHash, takeShape } from '../supabase/functions/student-submit/take-routes.ts';
import { sha256 } from './helpers/session-hash.js';
import { TAKE_PATH, takePathParts } from '../supabase/functions/_shared/storage-rest.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';

const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const COURSE = 'c0c0c0c0-0000-4000-8000-000000000001';
const PIECE = 'a1a1a1a1-0000-4000-8000-000000000001';
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const PARTNER = 'e1e1e1e1-0000-4000-8000-000000000002';
const TAKE = 'b0b0b0b0-0000-4000-8000-000000000001';
const OTHER = 'b0b0b0b0-0000-4000-8000-000000000002';
const path = (seq, who = ME, take = TAKE) => [COURSE, PIECE, who, take, String(seq)].join('/');
const A_TAKE = {
  take_id: TAKE,
  assessment_id: PIECE,
  mime: 'audio/webm',
  started_at: '2026-12-01T18:00:00+00:00',
  last_at: '2026-12-01T18:00:30.5+00:00',
  pieces: 3,
  ms: 30000,
  landed: 3,
  bytes: 120000,
  elsewhere: false,
};
const NOW = Date.parse('2026-12-01T18:01:00.000Z');
const DEVICE = 'd0d0d0d0-0000-4000-8000-000000000001';
const DEV = sha256(ME + ':' + DEVICE);

function setup(answer, opts = {}) {
  const calls = [];
  const logs = [];
  const storeCalls = [];
  const store = {
    signUpload: async (p, bucket) => (storeCalls.push(['signUpload', p, bucket]), 'https://up.example/' + p),
    signDownloads: async (paths, seconds, bucket) => (
      storeCalls.push(['signDownloads', paths, seconds, bucket]),
      Object.fromEntries(paths.map(p => [p, 'https://dl.example/' + p]))
    ),
    read: async (...a) => (storeCalls.push(['read', ...a]), 'missing'),
    remove: async (paths, bucket) => storeCalls.push(['remove', paths, bucket]),
  };
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    store,
    now: () => NOW,
    db: {
      call: async (sql, params) => {
        if (sql === SEND_SQL.removalBatch)
          return opts.removal
            ? opts.removal.shift() || { ok: true, items: [], left: 0 }
            : { ok: true, items: [], left: 0 };
        if (sql === SEND_SQL.removalDone) return { ok: true, gone: params[0].split(',').length };
        calls.push([sql, params]);
        if (!Object.values(SQL).includes(sql)) throw new Error('unknown statement');
        return answer(params, sql);
      },
    },
    log: e => logs.push(e),
  });
  const send = async body => {
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://fullvision.ca',
          'cf-connecting-ip': '203.0.113.7',
        },
        body: JSON.stringify({ session: PHONE, enrollment_id: ME, device: DEVICE, ...body }),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { calls, logs, storeCalls, send };
}

describe('the take routes', () => {
  it('are the five', () => {
    expect(Object.keys(TAKE_ROUTES).sort()).toEqual([
      'rec-take-drop',
      'rec-take-links',
      'rec-take-list',
      'rec-take-read',
      'rec-take-start',
    ]);
  });

  it("a piece's name is <class>/<piece>/<student>/<take>/<n>, n from 0 to 1,099 with no leading zero", () => {
    expect(takePathParts(path(0))).toEqual({ course: COURSE, assessment: PIECE, enrollment: ME, take: TAKE, seq: 0 });
    expect(takePathParts(path(1099)).seq).toBe(1099);
    for (const bad of ['1100', '07', '-1', 'x', '1.5', '']) expect(TAKE_PATH.test(path(bad))).toBe(false);
    expect(TAKE_PATH.test([COURSE, PIECE, ME, TAKE].join('/'))).toBe(false);
  });

  it('rec-take-start: one statement with the device’s take id; the take rebuilt field by field', async () => {
    const t = setup(() => ({ ok: true, replayed: false, take: { ...A_TAKE, extra: 'x' } }));
    const r = await t.send({ route: 'rec-take-start', assessment_id: PIECE, take_id: TAKE, mime: 'audio/webm' });
    expect(r.body).toEqual({ ok: true, replayed: false, take: A_TAKE });
    expect(t.calls).toEqual([[SQL.start, [PHONE, ME, PIECE, 'audio/webm', TAKE, null, DEV, expect.any(String)]]]);
    await t.send({
      route: 'rec-take-start',
      assessment_id: PIECE,
      take_id: TAKE,
      mime: 'audio/ogg',
      replace_take: OTHER,
    });
    expect(t.calls[1][1][5]).toBe(OTHER);
    expect(t.storeCalls).toEqual([]);
  });

  it('rec-take-start: the wrong shape is refused before the database', async () => {
    const t = setup(() => ({ ok: true, take: A_TAKE }));
    const base = { route: 'rec-take-start', assessment_id: PIECE, take_id: TAKE, mime: 'audio/webm' };
    for (const bad of [
      { take_id: 'take-1' },
      { assessment_id: null },
      { mime: 'application/octet-stream' },
      { mime: 'audio/webm;codecs=opus' },
      { replace_take: 'x' },
      { enrollment_id: 'x' },
      { session: '' },
      { device: undefined },
      { device: 'short' },
      { device: 'has a space in it' },
    ]) {
      expect((await t.send({ ...base, ...bad })).body.error).toBe('bad_request');
    }
    expect(t.calls).toEqual([]);
  });

  it('rec-take-start: refusals pass on by name, take_exists with the take it found; any other is not_found', async () => {
    for (const [said, want] of [
      [
        { ok: false, error: 'elsewhere' },
        { ok: false, error: 'elsewhere' },
      ],
      [
        { ok: false, error: 'take_exists', take_id: OTHER, started_at: A_TAKE.started_at, path: path(0) },
        { ok: false, error: 'take_exists', take_id: OTHER, started_at: A_TAKE.started_at },
      ],
      [
        { ok: false, error: 'work_closed', closed_on: '2026-11-30' },
        { ok: false, error: 'work_closed', closed_on: '2026-11-30' },
      ],
      [
        { ok: false, error: 'too_many', retry_after_s: 600 },
        { ok: false, error: 'too_many', retry_after_s: 600 },
      ],
      [
        { ok: false, error: 'card_locked' },
        { ok: false, error: 'card_locked' },
      ],
      [
        { ok: false, error: 'weird' },
        { ok: false, error: 'not_found' },
      ],
    ]) {
      const t = setup(() => said);
      const r = await t.send({ route: 'rec-take-start', assessment_id: PIECE, take_id: TAKE, mime: 'audio/webm' });
      expect(r.body).toEqual(want);
    }
  });

  const LINKS = {
    ok: true,
    bucket: 'student-takes',
    take: A_TAKE,
    paths: [0, 1, 2].map(seq => ({ seq, path: path(seq) })),
    landed: [
      [0, 40000],
      [1, 40000],
    ],
  };
  const linksBody = { route: 'rec-take-links', take_id: TAKE, from: 0, count: 3, ms: [[0, 10000]] };

  it('rec-take-links: one statement, then one upload link in student-takes for each name, and nothing read', async () => {
    const t = setup(() => LINKS);
    const r = await t.send(linksBody);
    expect(r.body).toEqual({
      ok: true,
      take: A_TAKE,
      links: [0, 1, 2].map(seq => ({ seq, url: 'https://up.example/' + path(seq) })),
      landed: LINKS.landed,
      expires_at: '2026-12-01T18:16:00.000Z',
    });
    expect(t.calls).toEqual([[SQL.links, [PHONE, ME, TAKE, '0', '3', '[[0,10000]]', DEV, expect.any(String)]]]);
    expect(t.storeCalls).toEqual([0, 1, 2].map(seq => ['signUpload', path(seq), 'student-takes']));
  });

  it('rec-take-links: 60 names sign 60 links, a few at a time, in order', async () => {
    const t = setup(() => ({ ...LINKS, paths: Array.from({ length: 60 }, (_, seq) => ({ seq, path: path(seq) })) }));
    const r = await t.send({ ...linksBody, count: 60 });
    expect(r.body.links.map(l => l.seq)).toEqual(Array.from({ length: 60 }, (_, i) => i));
    expect(t.storeCalls).toHaveLength(60);
  });

  it("rec-take-links: a name that is not this student's take, or not the piece it says, is a server error, and nothing is signed", async () => {
    for (const bad of [
      { seq: 0, path: path(0, PARTNER) },
      { seq: 0, path: path(0, ME, OTHER) },
      { seq: 1, path: path(0) },
      { seq: 0, path: path(0) + '.webm' },
    ]) {
      const t = setup(() => ({ ...LINKS, paths: [bad] }));
      expect((await t.send(linksBody)).status).toBe(500);
      expect(t.storeCalls).toEqual([]);
    }
    const t = setup(() => ({ ...LINKS, bucket: 'student-audio' }));
    expect((await t.send(linksBody)).status).toBe(500);
  });

  it('rec-take-links: the wrong shape is refused before the database', async () => {
    const t = setup(() => LINKS);
    for (const bad of [
      { from: -1 },
      { from: 1101 },
      { from: 1.5 },
      { count: 61 },
      { count: -1 },
      { take_id: 'x' },
      { ms: [[1100, 10]] },
      { ms: [[0, 0]] },
      { ms: [[0, 15001]] },
      { ms: [[0]] },
      { ms: { 0: 10 } },
      { ms: Array.from({ length: 121 }, (_, i) => [i, 1]) },
    ]) {
      expect((await t.send({ ...linksBody, ...bad })).body.error).toBe('bad_request');
    }
    expect(t.calls).toEqual([]);
  });

  it('rec-take-links: a report with count 0 signs nothing; gone and too_many pass on', async () => {
    const t = setup(() => ({ ...LINKS, paths: [] }));
    const r = await t.send({ ...linksBody, count: 0 });
    expect(r.body.links).toEqual([]);
    expect(t.storeCalls).toEqual([]);
    expect((await setup(() => ({ ok: false, error: 'gone' })).send(linksBody)).body).toEqual({
      ok: false,
      error: 'gone',
    });
    expect((await setup(() => ({ ok: false, error: 'too_many', retry_after_s: 600 })).send(linksBody)).body).toEqual({
      ok: false,
      error: 'too_many',
      retry_after_s: 600,
    });
  });

  it('rec-take-read: 60-second download links in student-takes for the names the database gave, by piece', async () => {
    const t = setup(() => ({
      ok: true,
      bucket: 'student-takes',
      take: A_TAKE,
      pieces: [0, 1, 3].map(seq => ({ seq, bytes: 40000, path: path(seq) })),
      more: true,
    }));
    const r = await t.send({ route: 'rec-take-read', take_id: TAKE, from: 0 });
    expect(r.body).toEqual({
      ok: true,
      take: A_TAKE,
      pieces: [0, 1, 3].map(seq => ({ seq, bytes: 40000, url: 'https://dl.example/' + path(seq) })),
      more: true,
    });
    expect(t.calls).toEqual([[SQL.read, [PHONE, ME, TAKE, '0', DEV, expect.any(String)]]]);
    expect(t.storeCalls).toEqual([['signDownloads', [0, 1, 3].map(seq => path(seq)), 60, 'student-takes']]);
  });

  it("rec-take-read: a partner's piece in the answer is a server error, and nothing is signed", async () => {
    const t = setup(() => ({
      ok: true,
      bucket: 'student-takes',
      take: A_TAKE,
      pieces: [{ seq: 0, bytes: 1, path: path(0, PARTNER) }],
    }));
    expect((await t.send({ route: 'rec-take-read', take_id: TAKE })).status).toBe(500);
    expect(t.storeCalls).toEqual([]);
  });

  it('rec-take-list and rec-take-drop: one statement each; the list rebuilt field by field', async () => {
    const t = setup((p, sql) =>
      sql === SQL.list ? { ok: true, takes: [{ ...A_TAKE, path: path(0) }] } : { ok: true, dropped: true },
    );
    const l = await t.send({ route: 'rec-take-list', assessment_id: PIECE });
    expect(l.body).toEqual({ ok: true, takes: [A_TAKE] });
    await t.send({ route: 'rec-take-list' });
    expect(t.calls[1]).toEqual([SQL.list, [PHONE, ME, null, DEV, expect.any(String)]]);
    expect((await t.send({ route: 'rec-take-drop', take_id: TAKE })).body).toEqual({ ok: true, dropped: true });
    expect(t.calls[2]).toEqual([SQL.drop, [PHONE, ME, TAKE, expect.any(String)]]);
    expect((await t.send({ route: 'rec-take-list', assessment_id: 'x' })).body.error).toBe('bad_request');
    expect((await t.send({ route: 'rec-take-drop' })).body.error).toBe('bad_request');
  });

  it('the device reaches the database only as a SHA-256 with the enrollment, and the drop needs none', async () => {
    expect(await deviceHash(DEVICE, ME)).toBe(DEV);
    expect(await deviceHash(DEVICE, PARTNER)).not.toBe(DEV);
    expect(await deviceHash('x', ME)).toBe(null);
    const t = setup(() => ({ ok: true, dropped: false }));
    await t.send({ route: 'rec-take-drop', take_id: TAKE, device: undefined });
    expect(t.calls).toEqual([[SQL.drop, [PHONE, ME, TAKE, expect.any(String)]]]);
    const l = setup(() => ({ ok: true, takes: [] }));
    await l.send({ route: 'rec-take-list' });
    expect(JSON.stringify(l.calls)).not.toContain(DEVICE);
  });

  it('a take answer keeps only its fields, each of its type', () => {
    expect(takeShape({ ...A_TAKE, pieces: -1, ms: 'x', mime: 'text/html', last_at: 'soon', elsewhere: 'yes' })).toEqual(
      {
        ...A_TAKE,
        pieces: 0,
        ms: 0,
        mime: null,
        last_at: null,
        elsewhere: false,
      },
    );
  });

  it('the removal worker deletes pieces queued in student-takes, and leaves a name of another shape', async () => {
    const t = setup(() => ({ ok: true, dropped: true }), {
      removal: [
        {
          ok: true,
          items: [
            { id: 1, bucket: 'student-takes', path: path(0) },
            { id: 2, bucket: 'student-takes', path: path(1100) },
            { id: 3, bucket: 'student-takes', path: [COURSE, PIECE, ME, TAKE].join('/') },
          ],
          left: 0,
        },
      ],
    });
    await t.send({ route: 'rec-take-drop', take_id: TAKE });
    expect(t.storeCalls).toEqual([['remove', [path(0)], 'student-takes']]);
    expect(t.logs.some(l => l.worker === 'ran' && l.skipped === 2)).toBe(true);
  });

  it('a log line names no id, path or link', async () => {
    const t = setup((p, sql) => (sql === SQL.links ? LINKS : { ok: false, error: 'gone' }));
    await t.send(linksBody);
    await t.send({ route: 'rec-take-read', take_id: TAKE });
    const said = JSON.stringify(t.logs);
    for (const s of [TAKE, ME, COURSE, PIECE, 'up.example', 'dl.example', PHONE, DEVICE, DEV])
      expect(said).not.toContain(s);
  });
});
