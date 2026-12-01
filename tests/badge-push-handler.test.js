/**
 * badge-push's run (supabase/functions/badge-push/handler.ts) with a stand-in database and sender: only in
 * ca-central-1, only with the timer's secret, the payload the number and the kind and nothing else, an address
 * that is not a push service never posted to, every outcome reported back, batches while full, and logs with
 * no address, key or number. The rules for who is due are SQL (migrations/2026113002_app_icon_push.sql,
 * proved by migrations/local-test/badge_push.py).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BATCH, SQL, makeHandler, runSecret } from '../supabase/functions/badge-push/handler.ts';
import { PUSH_ENDPOINT, pushEndpointOk } from '../supabase/functions/_shared/push-endpoint.ts';

const SECRET = 'ab'.repeat(32);
const URL_ = 'https://x.supabase.co/functions/v1/badge-push?forceFunctionRegion=ca-central-1';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const phone = (n, extra = {}) => ({
  id: id(n),
  endpoint: `https://fcm.googleapis.com/fcm/send/phone-${n}`,
  p256dh: 'B' + 'x'.repeat(86),
  auth: 'a'.repeat(22),
  count: n,
  kind: n % 2 ? 'teacher' : 'student',
  ...extra,
});

function setup({ due = [[]], outcome = () => 'sent', region = 'ca-central-1', secret = SECRET, send = true } = {}) {
  const calls = [];
  const sent = [];
  const logs = [];
  let batch = 0;
  const handle = makeHandler({
    region,
    secret,
    db: {
      call: async (sql, params) => {
        calls.push([sql === SQL.due ? 'due' : sql === SQL.done ? 'done' : sql, params]);
        if (sql === SQL.due) return { ok: true, due: due[batch++] || [] };
        if (sql === SQL.done) return { ok: true };
        throw new Error('unknown statement');
      },
    },
    send: send
      ? async (p, payload) => {
          sent.push([p.endpoint, payload]);
          return outcome(p);
        }
      : null,
    log: e => logs.push(e),
  });
  const post = async (body, method = 'POST') => {
    const res = await handle(new Request(URL_, { method, body: method === 'POST' ? JSON.stringify(body) : undefined }));
    return { status: res.status, body: await res.json() };
  };
  return { post, calls, sent, logs };
}

describe('badge-push', () => {
  it('runs only in ca-central-1, and asks the database nothing elsewhere', async () => {
    for (const region of ['us-east-1', '', null]) {
      const t = setup({ region });
      expect(await t.post({ route: 'run', secret: SECRET })).toEqual({
        status: 421,
        body: { ok: false, error: 'wrong_region' },
      });
      expect(t.calls).toEqual([]);
    }
  });

  it('only the timer, with its secret, may run it', async () => {
    for (const [body, status, error] of [
      [{ route: 'run' }, 403, 'forbidden'],
      [{ route: 'run', secret: 'cd'.repeat(32) }, 403, 'forbidden'],
      [{ route: 'run', secret: SECRET.slice(1) }, 403, 'forbidden'],
      [{ route: 'sweep', secret: SECRET }, 400, 'bad_request'],
      [[], 400, 'bad_request'],
    ]) {
      const t = setup();
      expect(await t.post(body)).toEqual({ status, body: { ok: false, error } });
      expect(t.calls).toEqual([]);
    }
    const g = setup();
    expect((await g.post(null, 'GET')).status).toBe(405);
  });

  it('without its secret or its VAPID keys it is a server error, and says which in its log', async () => {
    const a = setup({ secret: runSecret('not hex') });
    expect(await a.post({ route: 'run', secret: SECRET })).toEqual({
      status: 500,
      body: { ok: false, error: 'server' },
    });
    expect(a.logs).toEqual([{ route: 'run', outcome: 'no_secret' }]);
    const b = setup({ send: false });
    expect((await b.post({ route: 'run', secret: SECRET })).status).toBe(500);
    expect(b.logs).toEqual([{ route: 'run', outcome: 'no_vapid_keys' }]);
    expect(a.calls).toEqual([]);
    expect(b.calls).toEqual([]);
  });

  it('runSecret keeps only 64 lower-case hex characters', () => {
    expect(runSecret(SECRET)).toBe(SECRET);
    expect(runSecret(SECRET.toUpperCase())).toBeNull();
    expect(runSecret(SECRET + 'a')).toBeNull();
    expect(runSecret(undefined)).toBeNull();
  });

  it('sends each due phone its number and kind, and nothing else, then reports each outcome', async () => {
    const t = setup({
      due: [[phone(1), phone(2), phone(3)]],
      outcome: p => (p.count === 2 ? 'gone' : p.count === 3 ? 'failed' : 'sent'),
    });
    expect(await t.post({ route: 'run', secret: SECRET })).toEqual({
      status: 200,
      body: { ok: true, sent: 1, gone: 1, failed: 1 },
    });
    expect(t.sent.map(([, p]) => JSON.parse(p))).toEqual([
      { count: 1, kind: 'teacher' },
      { count: 2, kind: 'student' },
      { count: 3, kind: 'teacher' },
    ]);
    expect(t.calls[0]).toEqual(['due', [BATCH]]);
    expect(t.calls[1][0]).toBe('done');
    expect(JSON.parse(t.calls[1][1][0])).toEqual([
      { id: id(1), count: 1, outcome: 'sent' },
      { id: id(2), count: 2, outcome: 'gone' },
      { id: id(3), count: 3, outcome: 'failed' },
    ]);
  });

  it('never posts to an address that is not a push service: the row goes', async () => {
    const t = setup({ due: [[phone(1, { endpoint: 'https://evil.example.com/x' }), phone(2)]] });
    await t.post({ route: 'run', secret: SECRET });
    expect(t.sent.map(([e]) => e)).toEqual([phone(2).endpoint]);
    expect(JSON.parse(t.calls[1][1][0])[0]).toEqual({ id: id(1), count: 1, outcome: 'gone' });
  });

  it('a row of the wrong shape is left claimed and not sent', async () => {
    const t = setup({
      due: [[phone(1, { kind: 'parent' }), phone(2, { id: 'x' }), phone(3, { count: -1 }), phone(4)]],
    });
    expect((await t.post({ route: 'run', secret: SECRET })).body).toEqual({ ok: true, sent: 1, gone: 0, failed: 0 });
    expect(JSON.parse(t.calls[1][1][0])).toEqual([{ id: id(4), count: 4, outcome: 'sent' }]);
  });

  it('asks again while a full batch came back', async () => {
    const full = Array.from({ length: BATCH }, (_, i) => phone(i + 1));
    const t = setup({ due: [full, [phone(BATCH + 1)]] });
    expect((await t.post({ route: 'run', secret: SECRET })).body.sent).toBe(BATCH + 1);
    expect(t.calls.map(c => c[0])).toEqual(['due', 'done', 'due', 'done']);
  });

  it('nothing due: one question, nothing sent, nothing reported', async () => {
    const t = setup();
    expect((await t.post({ route: 'run', secret: SECRET })).body).toEqual({ ok: true, sent: 0, gone: 0, failed: 0 });
    expect(t.calls.map(c => c[0])).toEqual(['due']);
  });

  it('a database error is a server error, logged by its class only', async () => {
    const t = setup();
    const handle = makeHandler({
      region: 'ca-central-1',
      secret: SECRET,
      db: {
        call: async () => {
          throw new TypeError('relation "push_subscription" ... https://fcm.googleapis.com/fcm/send/secret');
        },
      },
      send: async () => 'sent',
      log: e => t.logs.push(e),
    });
    const res = await handle(
      new Request(URL_, { method: 'POST', body: JSON.stringify({ route: 'run', secret: SECRET }) }),
    );
    expect(res.status).toBe(500);
    expect(JSON.stringify(t.logs)).not.toContain('fcm');
    expect(t.logs[0]).toMatchObject({ route: 'run', outcome: 'error', kind: 'TypeError' });
  });

  it('logs only how many: never an address, a key or a number', async () => {
    const t = setup({ due: [[phone(7), phone(8)]] });
    await t.post({ route: 'run', secret: SECRET });
    const text = JSON.stringify(t.logs);
    expect(text).not.toContain('fcm.googleapis.com');
    expect(text).not.toContain('xxxx');
    expect(text).not.toContain(SECRET);
    expect(t.logs).toEqual([{ route: 'run', outcome: 'ok', sent: 2, gone: 0, failed: 0, ms: expect.any(Number) }]);
  });
});

describe('the push services', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc:DEF_123',
    'https://fcm.googleapis.com/wp/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/gAAAA',
    'https://web.push.apple.com/QGuQyavXutnMH',
    'https://api.push.apple.com/3/device/abc',
    'https://wns2-by3p.notify.windows.com/w/?token=BQYAAA%3d',
  ])('%s is one', e => expect(pushEndpointOk(e)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://evil.example.com/fcm',
    'https://fcm.googleapis.com.evil.com/x',
    'https://x.notify.windows.com.evil/x',
    'https://127.0.0.1/x',
    'https://fcm.googleapis.com/',
    'https://fcm.googleapis.com/a b',
    'https://FCM.googleapis.com/x',
    'https://fcm.googleapis.com/' + 'a'.repeat(1100),
    '',
    null,
  ])('%s is not', e => expect(pushEndpointOk(e)).toBe(false));

  it('is the same list the database checks (public._push_endpoint_ok)', () => {
    const sql = readFileSync(new URL('../migrations/2026113002_app_icon_push.sql', import.meta.url), 'utf8');
    const m = /p_endpoint collate "C" ~ '([^']+)'/.exec(sql);
    expect(m).not.toBeNull();
    // The SQL pattern written as a JavaScript one: the same text, with / escaped.
    expect(PUSH_ENDPOINT.source).toBe(m[1].replace(/\//g, '\\/'));
    expect(sql).toContain('length(p_endpoint) <= 1024');
  });
});
