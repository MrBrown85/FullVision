/**
 * The App Icon Count from the student page (supabase/functions/student-submit/push-routes.ts):
 * push-subscribe and push-unsubscribe, through the whole handler with a stand-in database. The rules are in
 * SQL (migrations/2026113002_app_icon_push.sql, proved by migrations/local-test/badge_push.py). This checks
 * what the function adds: the session and the request's shape first, an address that is not a push service
 * refused without asking the database, the hashed address last, the reply cut to ok or a refusal's code.
 */
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { SQL } from '../supabase/functions/student-submit/push-routes.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';

const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const BY_SQL = Object.fromEntries(Object.entries(SQL).map(([k, v]) => [v, k]));
const ENDPOINT = 'https://web.push.apple.com/QGuQyavXutnMH';
const KEY = 'B' + 'x'.repeat(86);
const AUTH = 'a'.repeat(22);

function setup(answers = {}) {
  const calls = [];
  const logs = [];
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    db: {
      call: async (sql, params) => {
        const name = BY_SQL[sql];
        calls.push([name || sql, params]);
        if (!name) throw new Error('unknown statement');
        return answers[name] ? answers[name](params) : { ok: true, extra: 'not sent on' };
      },
    },
    log: e => logs.push(e),
  });
  const send = async body => {
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { send, calls, logs };
}

const SUB = { route: 'push-subscribe', session: PHONE, endpoint: ENDPOINT, p256dh: KEY, auth: AUTH };
const UNSUB = { route: 'push-unsubscribe', session: PHONE, endpoint: ENDPOINT };

describe('push-subscribe and push-unsubscribe', () => {
  it('subscribe: the session, the address and the keys, then the hashed address; the reply is ok and nothing more', async () => {
    const t = setup();
    expect(await t.send(SUB)).toEqual({ status: 200, body: { ok: true } });
    expect(t.calls).toHaveLength(1);
    const [name, params] = t.calls[0];
    expect(name).toBe('push-subscribe');
    expect(params.slice(0, 4)).toEqual([PHONE, ENDPOINT, KEY, AUTH]);
    expect(params[4]).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(t.calls)).not.toContain('203.0.113.7');
    expect(t.logs).toEqual([{ route: 'push-subscribe', outcome: 'ok', ms: expect.any(Number) }]);
  });

  it('unsubscribe: the session and the address, then the hashed address', async () => {
    const t = setup();
    expect(await t.send(UNSUB)).toEqual({ status: 200, body: { ok: true } });
    expect(t.calls[0][0]).toBe('push-unsubscribe');
    expect(t.calls[0][1].slice(0, 2)).toEqual([PHONE, ENDPOINT]);
  });

  it.each([
    ['no session', { session: undefined }],
    ['a session too long', { session: 'a'.repeat(129) }],
    ['no endpoint', { endpoint: undefined }],
    ['an endpoint not text', { endpoint: 5 }],
    ['a key too short', { p256dh: KEY.slice(1) }],
    ['a key with +', { p256dh: KEY.replace('x', '+') }],
    ['no auth', { auth: undefined }],
    ['an auth too long', { auth: AUTH + 'a' }],
  ])('subscribe with %s asks nothing', async (_why, over) => {
    const t = setup();
    expect(await t.send({ ...SUB, ...over })).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
    expect(t.calls).toEqual([]);
  });

  it('an address that is not a push service is not_supported, and the database is not asked', async () => {
    for (const endpoint of [
      'https://evil.example.com/x',
      'http://fcm.googleapis.com/x',
      'https://fcm.googleapis.com.evil/x',
    ]) {
      const t = setup();
      expect(await t.send({ ...SUB, endpoint })).toEqual({ status: 200, body: { ok: false, error: 'not_supported' } });
      expect(t.calls).toEqual([]);
    }
  });

  it("the database's refusals are passed on by their code; any other is not_found", async () => {
    for (const error of ['signed_out', 'not_supported', 'too_many']) {
      const t = setup({ 'push-subscribe': () => ({ ok: false, error, why: 'x' }) });
      expect((await t.send(SUB)).body).toEqual({ ok: false, error });
    }
    const u = setup({ 'push-unsubscribe': () => ({ ok: false, error: 'signed_out' }) });
    expect((await u.send(UNSUB)).body).toEqual({ ok: false, error: 'signed_out' });
    const v = setup({ 'push-subscribe': () => ({ ok: false, error: 'card_locked' }) });
    expect((await v.send(SUB)).body).toEqual({ ok: false, error: 'not_found' });
  });

  it('22023 from the database is a plain server error', async () => {
    const t = setup({
      'push-subscribe': () => {
        const e = new Error('invalid_parameter_value');
        e.code = '22023';
        throw e;
      },
    });
    expect(await t.send(SUB)).toEqual({ status: 500, body: { ok: false, error: 'server' } });
  });

  it('the endpoint and keys are never in a log line', async () => {
    const t = setup();
    await t.send(SUB);
    await t.send(UNSUB);
    const text = JSON.stringify(t.logs);
    expect(text).not.toContain('apple');
    expect(text).not.toContain('xxxx');
  });
});
