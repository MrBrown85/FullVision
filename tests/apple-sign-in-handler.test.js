// Who can see what, and saves: the server function that keeps what Apple needs to be told, and tells it
// (supabase/functions/apple-sign-in/handler.ts). Apple, Supabase's sign-in and the database are stand-ins; the database's side
// is database/tests/apple.test.mjs. What Apple is asked is its own page's: "Generate and validate tokens", "Revoke tokens" and
// "Creating a client secret" (developer.apple.com).
import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { makeApple } from '../supabase/functions/apple-sign-in/apple.ts';
import { makeHandler } from '../supabase/functions/apple-sign-in/handler.ts';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const KEY = privateKey.export({ type: 'pkcs8', format: 'pem' });
const TEACHER = '00000000-0000-4000-8000-000000000001';
const SIGNED_IN = 'a-teacher-token-of-twenty';
const SECRET = 'ab'.repeat(32);
const [WEB, APP] = ['ca.fullvision.web', 'ca.fullvision.teacher'];

function setup({ apple = () => [200, {}], due = [], region = 'ca-central-1', key = KEY } = {}) {
  const asked = [];
  const kept = [];
  const done = [];
  const logs = [];
  const fetcher = async (url, { body }) => {
    const form = Object.fromEntries(new URLSearchParams(body));
    asked.push({ url, ...form });
    const [status, said] = apple(form);
    return new Response(said === undefined ? null : JSON.stringify(said), { status });
  };
  const handle = makeHandler({
    region,
    secret: SECRET,
    apple: makeApple(fetcher, { key, keyId: 'KEY1234567', teamId: 'TEAM123456' }),
    whoIs: async token => (token === SIGNED_IN ? TEACHER : null),
    db: {
      keep: async (...put) => void kept.push(put),
      batch: async () => due,
      done: async numbers => void done.push(...numbers),
    },
    log: entry => logs.push(entry),
  });
  const send = async (body, token) => {
    const headers = token ? { authorization: `Bearer ${token}` } : {};
    const answer = await handle(
      new Request('https://x.test/', { method: 'POST', headers, body: JSON.stringify(body) }),
    );
    return answer.status;
  };
  return { asked, kept, done, logs, send };
}

/** What the secret says, once Apple's half of the key agrees it was signed with ours. */
function read(secret) {
  const [head, body, signature] = secret.split('.');
  const signed = Buffer.from(`${head}.${body}`);
  const given = Buffer.from(signature, 'base64url');
  expect(verify('sha256', signed, { key: publicKey, dsaEncoding: 'ieee-p1363' }, given)).toBe(true);
  return { ...JSON.parse(Buffer.from(head, 'base64url')), ...JSON.parse(Buffer.from(body, 'base64url')) };
}

describe('keeping it', () => {
  it('keeps what the website was given, for whoever is signed in and no one they name', async () => {
    const { send, kept, asked } = setup();
    expect(await send({ refresh_token: 'r.web', teacher_id: 'another' }, SIGNED_IN)).toBe(200);
    expect(kept).toEqual([[TEACHER, WEB, 'r.web']]);
    expect(asked).toEqual([]);
  });

  it('trades the app’s code for it, as the app', async () => {
    const { send, kept, asked } = setup({ apple: () => [200, { refresh_token: 'r.app', access_token: 'a' }] });
    expect(await send({ code: 'c.one' }, SIGNED_IN)).toBe(200);
    expect(kept).toEqual([[TEACHER, APP, 'r.app']]);
    const [{ url, client_secret, ...rest }] = asked;
    expect(url).toBe('https://appleid.apple.com/auth/token');
    expect(rest).toEqual({ client_id: APP, code: 'c.one', grant_type: 'authorization_code' });
    const said = read(client_secret);
    expect(said).toMatchObject({
      alg: 'ES256',
      kid: 'KEY1234567',
      iss: 'TEAM123456',
      sub: APP,
      aud: 'https://appleid.apple.com',
    });
    expect(said.exp).toBeGreaterThan(Date.now() / 1000);
    expect(said.exp - said.iat).toBeLessThanOrEqual(600);
  });

  it('keeps nothing for anyone not signed in, nor a code Apple turns down', async () => {
    const { send, kept } = setup({ apple: () => [400, { error: 'invalid_grant' }] });
    expect(await send({ refresh_token: 'r.web' })).toBe(401);
    expect(await send({ refresh_token: 'r.web' }, 'somebody-elses-old-token')).toBe(401);
    expect(await send({ code: 'c.old' }, SIGNED_IN)).toBe(502);
    expect(await send({ code: 'c', refresh_token: 'r' }, SIGNED_IN)).toBe(400);
    expect(await send({ refresh_token: 'x'.repeat(5000) }, SIGNED_IN)).toBe(400);
    expect(kept).toEqual([]);
  });
});

describe('giving it up', () => {
  const due = [
    { number: 1, client: WEB, token: 'r.1' },
    { number: 2, client: APP, token: 'r.2' },
    { number: 3, client: WEB, token: 'r.3' },
  ];

  it('tells Apple of each as the one it was given to, and crosses off only what Apple took', async () => {
    const { send, asked, done } = setup({ due, apple: ({ token }) => (token === 'r.1' ? [503] : [200]) });
    expect(await send({ route: 'end', secret: SECRET })).toBe(502);
    expect(done).toEqual([2, 3]);
    expect(asked.map(({ url, client_secret, ...rest }) => [url, read(client_secret).sub, rest])).toEqual(
      due.map(({ client, token }) => [
        'https://appleid.apple.com/auth/revoke',
        client,
        { client_id: client, token, token_type_hint: 'refresh_token' },
      ]),
    );
  });

  it('asks Apple nothing without the timer’s secret, outside Canada, or with no key', async () => {
    for (const [body, token] of [
      [{ route: 'end' }],
      [{ route: 'end', secret: 'cd'.repeat(32) }],
      [{ route: 'end' }, SIGNED_IN],
    ]) {
      const { send, asked, done } = setup({ due });
      expect(await send(body, token)).toBe(403);
      expect([asked, done]).toEqual([[], []]);
    }
    for (const [how, status] of [
      [{ region: 'us-east-1' }, 421],
      [{ key: '' }, 500],
    ]) {
      const { send, asked, done } = setup({ due, ...how });
      expect(await send({ route: 'end', secret: SECRET })).toBe(status);
      expect([asked, done]).toEqual([[], []]);
    }
  });

  it('never logs a token, a code, a secret or whose it is', async () => {
    const { send, logs } = setup({ due, apple: () => [400, { error: 'invalid_client' }] });
    await send({ route: 'end', secret: SECRET });
    await send({ code: 'c.one' }, SIGNED_IN);
    await send({ refresh_token: 'r.web' }, SIGNED_IN);
    expect(logs).toHaveLength(3);
    expect(JSON.stringify(logs)).not.toMatch(/r\.\d|r\.web|c\.one|abab|0000-4000|eyJ/);
  });
});
