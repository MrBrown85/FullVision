/**
 * Server errors to Sentry from the edge functions
 * (supabase/functions/_shared/error-report.ts), and the hooks in
 * student-submit's and teacher-cards' handlers.
 *
 * On Dec 10 2026 student-submit had refused every revision and typed
 * hand-in for about ten days and nobody knew. This checks that such a
 * failure sends one event, that a student's ordinary refusal sends none,
 * that an event carries the function, the route, the error's class, its
 * SQLSTATE and its scrubbed message and nothing from the request, that an
 * outage is rate-limited, that no DSN means nothing is sent, and that
 * reporting never changes or delays an answer.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FAULTS,
  MAX_PER_MINUTE,
  PER_ROUTE_MS,
  makeReporter,
  parseDsn,
  scrubMessage,
} from '../supabase/functions/_shared/error-report.ts';
import { ipHash, makeHandler as studentHandler } from '../supabase/functions/student-submit/handler.ts';
import { makeHandler as cardsHandler } from '../supabase/functions/teacher-cards/handler.ts';
import { readCardKey } from '../supabase/functions/_shared/card-key.ts';
import { FAKE_KEY } from './helpers/card-key-fake.js';

const DSN = 'https://0123456789abcdef0123456789abcdef@o4511109636685824.ingest.de.sentry.io/4511300618747984';
const ENVELOPE = 'https://o4511109636685824.ingest.de.sentry.io/api/4511300618747984/envelope/';
const SHA = '86a779540c1f0e2d3b4a5968778695a4b3c2d1e0';
const KEY = await readCardKey(FAKE_KEY);

/* A Postgres error as postgres.js throws it: name, SQLSTATE, message, and the
   statement and its parameters alongside, which must never be read. */
function pgError(code, message, extra) {
  const e = new Error(message);
  e.name = 'PostgresError';
  return Object.assign(e, { code, severity: 'ERROR' }, extra);
}

/* A reporter with a stand-in fetch and clock. Each send's address, headers
   and parsed envelope are kept; deferred work is kept so a test can wait. */
function reporter(over = {}) {
  const sent = [];
  const deferred = [];
  let clock = Date.UTC(2026, 11, 10, 18, 0, 0);
  const report = makeReporter({
    fn: 'student-submit',
    dsn: DSN,
    release: SHA,
    now: () => clock,
    defer: work => deferred.push(work),
    fetcher: async (url, init) => {
      const [head, item, event] = String(init.body).trim().split('\n').map(JSON.parse);
      sent.push({ url, init, head, item, event, raw: String(init.body) });
      return new Response('{}', { status: 200 });
    },
    ...over,
  });
  const settle = () => Promise.all(deferred);
  return { report, sent, deferred, settle, tick: ms => (clock += ms) };
}

describe('the DSN', () => {
  it('takes a Sentry ingest DSN and sends to its envelope address', () => {
    expect(parseDsn(DSN)).toEqual({ key: '0123456789abcdef0123456789abcdef', url: ENVELOPE });
    expect(parseDsn('https://0123456789abcdef0123456789abcdef@o1.ingest.sentry.io/42')).toEqual({
      key: '0123456789abcdef0123456789abcdef',
      url: 'https://o1.ingest.sentry.io/api/42/envelope/',
    });
  });

  it('refuses anything else, so a wrong value sends nothing and never somewhere else', () => {
    for (const dsn of [
      undefined,
      null,
      '',
      'yes',
      DSN.replace('https:', 'http:'),
      'https://0123456789abcdef0123456789abcdef@evil.example.com/1',
      'https://0123456789abcdef0123456789abcdef@sentry.io.evil.com/1',
      'https://0123456789abcdef0123456789abcdef@o1.ingest.de.sentry.io/1?x=1',
      'https://short@o1.ingest.de.sentry.io/1',
    ]) {
      expect(parseDsn(dsn), String(dsn)).toBeNull();
    }
  });
});

describe('makeReporter', () => {
  it('does nothing without a DSN', async () => {
    for (const dsn of [undefined, null, '', 'not a dsn']) {
      let called = 0;
      const deferred = [];
      const report = makeReporter({
        fn: 'student-submit',
        dsn,
        fetcher: async () => {
          called += 1;
          return new Response('');
        },
        defer: w => deferred.push(w),
      });
      for (const outcome of FAULTS) report({ route: 'revise-start', outcome, error: pgError('42501', 'x') });
      expect(called).toBe(0);
      expect(deferred).toHaveLength(0);
    }
  });

  it('sends one event for a database error: exactly these fields', async () => {
    const t = reporter();
    t.report({
      route: 'revise-start',
      outcome: 'error',
      error: pgError('42501', 'permission denied for function revision_start'),
    });
    await t.settle();
    expect(t.sent).toHaveLength(1);
    const [{ url, init, head, item, event }] = t.sent;
    expect(url).toBe(ENVELOPE);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth':
        'Sentry sentry_version=7, sentry_client=fullvision-edge/1, sentry_key=0123456789abcdef0123456789abcdef',
    });
    expect(Object.keys(head).sort()).toEqual(['event_id', 'sent_at']);
    expect(head.event_id).toBe(event.event_id);
    expect(item).toEqual({ type: 'event' });
    expect(event).toEqual({
      event_id: expect.stringMatching(/^[0-9a-f]{32}$/),
      timestamp: Date.UTC(2026, 11, 10, 18, 0, 0) / 1000,
      platform: 'other',
      level: 'error',
      logger: 'edge-function',
      environment: 'production',
      release: SHA,
      transaction: 'student-submit revise-start',
      tags: {
        function: 'student-submit',
        route: 'revise-start',
        outcome: 'error',
        kind: 'PostgresError',
        sqlstate: '42501',
      },
      exception: { values: [{ type: 'PostgresError', value: 'permission denied for function revision_start' }] },
      fingerprint: ['student-submit', 'revise-start', 'error', 'PostgresError', '42501'],
    });
  });

  it('sends nothing for a success or a student’s ordinary refusal', async () => {
    const t = reporter();
    for (const outcome of [
      'ok',
      'replayed',
      'not_found',
      'bad_request',
      'wrong_code',
      'rate_limited',
      'too_many',
      'locked',
      'unauthorized',
      'not_a_teacher',
      'too_large',
      'closed',
      'unknown',
      undefined,
    ]) {
      t.report({ route: 'verify', outcome });
    }
    t.report(undefined);
    t.report(null);
    await t.settle();
    expect(t.sent).toHaveLength(0);
  });

  it('counts a missing secret, Auth unreachable and the wrong region as faults, with no message', async () => {
    const t = reporter();
    t.report({ route: 'card', outcome: 'no_card_key' });
    t.report({ route: 'send-start', outcome: 'server' });
    t.report({ route: 'page', outcome: 'no_ip_key' });
    t.report({ route: 'issue', outcome: 'auth_error', error: new Error('auth') });
    t.report({ route: null, outcome: 'wrong_region' });
    await t.settle();
    expect(t.sent.map(s => [s.event.tags, s.event.exception.values[0].value])).toEqual([
      [
        { function: 'student-submit', route: 'card', outcome: 'no_card_key', kind: 'no_card_key' },
        'student-submit card: no_card_key',
      ],
      [
        { function: 'student-submit', route: 'send-start', outcome: 'server', kind: 'server' },
        'student-submit send-start: server',
      ],
      [
        { function: 'student-submit', route: 'page', outcome: 'no_ip_key', kind: 'no_ip_key' },
        'student-submit page: no_ip_key',
      ],
      [
        { function: 'student-submit', route: 'issue', outcome: 'auth_error', kind: 'Error' },
        'student-submit issue: auth_error',
      ],
      [
        { function: 'student-submit', route: 'none', outcome: 'wrong_region', kind: 'wrong_region' },
        'student-submit none: wrong_region',
      ],
    ]);
  });

  it('never reads the message of an error that is not the database’s: it can quote what a student sent', async () => {
    const t = reporter();
    const e = new SyntaxError('Unexpected token \'M\', "Maya Okafor, 2012-04-17" is not valid JSON');
    t.report({ route: 'writing-save', outcome: 'error', error: e });
    // A code that is not a SQLSTATE (a connection error) is not read as one, and its message, which names a host, goes too.
    t.report({
      route: 'page',
      outcome: 'error',
      error: Object.assign(new Error('write CONNECTION_CLOSED db.example.supabase.co:6543'), {
        code: 'CONNECTION_CLOSED',
      }),
    });
    await t.settle();
    expect(t.sent[0].event.exception.values).toEqual([
      { type: 'SyntaxError', value: 'student-submit writing-save: error' },
    ]);
    expect(t.sent[1].event.exception.values).toEqual([{ type: 'Error', value: 'student-submit page: error' }]);
    expect(t.sent[1].event.tags).not.toHaveProperty('sqlstate');
    // An event's id is 32 random hex digits, which now and then hold "2012" or "6543" by chance: it is left out.
    const said = t.sent.map(s => s.raw.replace(/"event_id":"[0-9a-f]{32}"/g, '')).join('');
    expect(said).not.toMatch(/Maya|Okafor|2012|supabase\.co|6543/);
  });

  it('keeps a made-up route or error class out of the event', async () => {
    const t = reporter();
    const odd = pgError('XX000', 'internal error');
    odd.name = 'Maya Okafor <maya@example.com>';
    t.report({ route: 'Maya Okafor P3R8-WDK4', outcome: 'error', error: odd });
    await t.settle();
    expect(t.sent[0].event.tags).toMatchObject({ route: 'other', kind: 'Error' });
    expect(t.sent[0].raw).not.toMatch(/Maya|Okafor|P3R8|example/);
  });

  it('sends a release only when SENTRY_RELEASE is a commit sha', async () => {
    for (const [release, want] of [
      [SHA, SHA],
      ['86a7795', '86a7795'],
      [undefined, undefined],
      ['', undefined],
      ['v1.2 Maya', undefined],
    ]) {
      const t = reporter({ release });
      t.report({ route: 'page', outcome: 'error', error: pgError('42501', 'x') });
      await t.settle();
      expect(t.sent[0].event.release, String(release)).toBe(want);
    }
  });

  it('sends at most one event per route per minute, and ten a minute in all', async () => {
    const t = reporter();
    const fail = route => t.report({ route, outcome: 'error', error: pgError('42501', 'permission denied') });
    for (let i = 0; i < 30; i++) fail('revise-start');
    fail('writing-send');
    expect(t.deferred).toHaveLength(2);
    t.tick(PER_ROUTE_MS - 1);
    fail('revise-start');
    expect(t.deferred).toHaveLength(2);
    t.tick(1);
    fail('revise-start');
    expect(t.deferred).toHaveLength(3);
    // Many routes failing at once: ten in the minute, then nothing until the next.
    t.tick(PER_ROUTE_MS);
    for (let i = 0; i < 25; i++) fail('route-' + i);
    expect(t.deferred).toHaveLength(3 + MAX_PER_MINUTE);
    t.tick(60_000);
    fail('route-24');
    expect(t.deferred).toHaveLength(4 + MAX_PER_MINUTE);
    await t.settle();
    expect(t.sent).toHaveLength(4 + MAX_PER_MINUTE);
  });

  it('returns at once and never throws, whatever the send does', async () => {
    const never = new Promise(() => {});
    const never_ = () => never;
    for (const fetcher of [
      () => {
        throw new Error('sync');
      },
      async () => {
        throw new TypeError('network');
      },
      async () => new Response('nope', { status: 500 }),
      never_,
    ]) {
      const deferred = [];
      const report = makeReporter({ fn: 'teacher-cards', dsn: DSN, fetcher, defer: w => deferred.push(w) });
      expect(report({ route: 'issue', outcome: 'error', error: pgError('42501', 'x') })).toBeUndefined();
      expect(deferred).toHaveLength(1);
      // The deferred work never rejects; the one that never answers is left to the 5-second timeout.
      const settled = await Promise.race([deferred[0].then(() => 'done'), new Promise(r => setTimeout(r, 50, 'open'))]);
      expect(settled).toBe(fetcher === never_ ? 'open' : 'done');
    }
    // A stand-in clock that throws is swallowed too.
    const report = makeReporter({
      fn: 'student-submit',
      dsn: DSN,
      now: () => {
        throw new Error('clock');
      },
    });
    expect(() => report({ route: 'page', outcome: 'error' })).not.toThrow();
  });
});

describe('scrubMessage: a database message keeps its words and loses its values', () => {
  it.each([
    ['permission denied for function revision_start', 'permission denied for function revision_start'],
    [
      'function student_submit.revision_start(text, uuid, uuid, jsonb, text, uuid, text) does not exist',
      'function student_submit.revision_start(text, uuid, uuid, jsonb, text, uuid, text) does not exist',
    ],
    [
      'duplicate key value violates unique constraint "cards_code_hmac_key"',
      'duplicate key value violates unique constraint "cards_code_hmac_key"',
    ],
    ['relation "student_submit.sessions" does not exist', 'relation "student_submit.sessions" does not exist'],
    ['invalid input syntax for type uuid: "Maya Okafor"', 'invalid input syntax for type uuid: "[value]"'],
    ['invalid input syntax for type date: "2012-04-17"', 'invalid input syntax for type date: "[value]"'],
    ['invalid input value for enum fv_kind: "maya"', 'invalid input value for enum fv_kind: "[value]"'],
    ['value "maya" is out of range for type integer', 'value "[value]" is out of range for type integer'],
    ['Key (enrollment_id)=(4f3c2a10-0000-4000-8000-00000000c0c3) already exists.', 'Key (enrollment_id)=([value])'],
    [
      'new row for relation "reflections" violates check constraint "x" Failing row contains (Maya, 2012-04-17).',
      'new row for relation "reflections" violates check constraint "x" Failing row contains ([value])',
    ],
    ['not found: 4f3c2a10-0000-4000-8000-00000000c0c3', 'not found: [id]'],
    ['no card for maya@example.com', 'no card for [email]'],
    ['bad code P3R8-WDK4 or P3R8WDK4', 'bad code [code] or [code]'],
    ['student 1234567 password 4821', 'student [number] password [number]'],
    ['session ' + 'a1'.repeat(32) + ' expired', 'session [token] expired'],
    ['token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln', 'token [token]'],
    ['from 203.0.113.7 and 2001:db8::1', 'from [address] and [address]'],
    ['could not reach https://x.supabase.co/rest?id=eq.4f3c', 'could not reach [address]'],
    ["unexpected 'Maya Okafor' in note", "unexpected '[value]' in note"],
    ['first line\nDETAIL: Key (name)=(Maya)', 'first line'],
  ])('%s', (input, want) => {
    expect(scrubMessage(input)).toBe(want);
  });

  it('is at most 200 characters, and empty for anything but text', () => {
    expect(scrubMessage('x'.repeat(1000)).length).toBe(200);
    expect(scrubMessage(undefined)).toBe('');
    expect(scrubMessage({ toString: () => 'Maya' })).toBe('');
  });
});

/* ---------- The hooks in the handlers ---------- */

const CECE = '4f3c2a10-0000-4000-8000-00000000c0c3';
const LAB = '5a5a5a5a-0000-4000-8000-0000000000a1';
const REQ = '0f0f0f0f-0000-4000-8000-0000000000c1';
const PHONE = 'c'.repeat(64);
const PHONE_HASH = createHash('sha256').update(PHONE).digest('hex');
const IP = '203.0.113.7';
const AGENT = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1';
const NOTE = 'Maya Okafor fixed question 3';

// What a request carries that must never reach Sentry.
const SECRETS = [
  PHONE,
  PHONE_HASH,
  CECE,
  LAB,
  REQ,
  'Maya',
  'Okafor',
  'fixed question',
  IP,
  '203.0.113',
  AGENT,
  'iPhone',
  'P3R8',
  '2012-04-17',
  '4821',
  'cookie-value',
  'fullvision.ca',
];

function studentRequest(body) {
  return new Request('https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://fullvision.ca',
      'cf-connecting-ip': IP,
      'x-forwarded-for': IP + ', 10.0.0.1',
      'user-agent': AGENT,
      cookie: 'sb=cookie-value',
    },
    body: JSON.stringify(body),
  });
}

const REVISE = {
  route: 'revise-start',
  session: PHONE,
  enrollment_id: CECE,
  assessment_id: LAB,
  request_id: REQ,
  pages: [{ width: 900, height: 1200, bytes: 120_000, thumb_bytes: 9_000 }],
  note: NOTE,
  // Fields no route reads, sent anyway.
  code: 'P3R8-WDK4',
  birthday: '2012-04-17',
  password: '4821',
};

function student(db, over = {}) {
  const t = reporter();
  const logs = [];
  const handle = studentHandler({
    region: 'ca-central-1',
    ipKey: 'test-ip-key',
    cardKey: KEY,
    store: { signUpload: async () => 'https://storage/x', remove: async () => {} },
    db,
    log: e => logs.push(e),
    report: t.report,
    ...over,
  });
  return { handle, logs, ...t };
}

describe('student-submit reports its own faults', () => {
  it('a revision the database refuses with a permission error: one event, and none of the request in it', async () => {
    // The failure of Dec 10 2026, with the statement's parameters on the error as postgres.js puts them.
    const failing = {
      async call(text, params) {
        throw pgError('42501', 'permission denied for function revision_start', {
          query: text,
          parameters: params,
          detail: 'Key (enrollment_id)=(' + CECE + ') Maya Okafor',
          where: 'PL/pgSQL function student_submit.revision_start line 4',
        });
      },
    };
    const t = student(failing);
    const res = await t.handle(studentRequest(REVISE));
    // The answer is what it always was.
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, error: 'server' });
    await t.settle();
    expect(t.sent).toHaveLength(1);
    const { event } = t.sent[0];
    const raw = t.sent[0].raw.replaceAll(event.event_id, '');
    expect(event.tags).toEqual({
      function: 'student-submit',
      route: 'revise-start',
      outcome: 'error',
      kind: 'PostgresError',
      sqlstate: '42501',
    });
    expect(event.exception.values).toEqual([
      { type: 'PostgresError', value: 'permission denied for function revision_start' },
    ]);
    // Nothing the request carried, nor the address's keyed hash, nor anything on the error but its code and message.
    const hash = await ipHash(studentRequest(REVISE), 'test-ip-key');
    for (const secret of [...SECRETS, hash, 'Key (', 'PL/pgSQL', 'select']) {
      expect(raw, secret).not.toContain(secret);
    }
    expect(Object.keys(event).sort()).toEqual(
      [
        'environment',
        'event_id',
        'exception',
        'fingerprint',
        'level',
        'logger',
        'platform',
        'release',
        'tags',
        'timestamp',
        'transaction',
      ].sort(),
    );
  });

  it('a success and an ordinary refusal send nothing', async () => {
    const t = student({
      async call() {
        return { ok: false, error: 'not_found' };
      },
    });
    expect((await t.handle(studentRequest({ route: 'card', code: 'P3R8-WDK4' }))).status).toBe(200);
    expect((await t.handle(studentRequest(REVISE))).status).toBe(200);
    expect((await t.handle(studentRequest({ route: 'nope' }))).status).toBe(400);
    await t.settle();
    expect(t.sent).toHaveLength(0);
  });

  it('a missing secret is a fault: no address key, no card key, no Storage', async () => {
    const db = {
      async call() {
        return { ok: true };
      },
    };
    const noIp = student(db, { ipKey: null });
    await noIp.handle(studentRequest({ route: 'page', session: PHONE, enrollment_id: CECE }));
    const noCard = student(db, { cardKey: null });
    await noCard.handle(studentRequest({ route: 'card', code: 'P3R8-WDK4' }));
    const noStore = student(db, { store: null });
    await noStore.handle(studentRequest(REVISE));
    const wrongRegion = student(db, { region: 'us-east-1' });
    await wrongRegion.handle(studentRequest(REVISE));
    await Promise.all([noIp.settle(), noCard.settle(), noStore.settle(), wrongRegion.settle()]);
    expect([noIp, noCard, noStore, wrongRegion].map(t => t.sent.map(s => s.event.tags.outcome))).toEqual([
      ['no_ip_key'],
      ['no_card_key'],
      ['server'],
      ['wrong_region'],
    ]);
  });

  it('a reporter that throws changes no answer', async () => {
    const failing = {
      async call() {
        throw pgError('42501', 'permission denied for function revision_start');
      },
    };
    const plain = studentHandler({ region: 'ca-central-1', ipKey: 'k', store: {}, db: failing, log: () => {} });
    const throwing = studentHandler({
      region: 'ca-central-1',
      ipKey: 'k',
      store: {},
      db: failing,
      log: () => {},
      report: () => {
        throw new Error('reporter broke');
      },
    });
    const a = await plain(studentRequest(REVISE));
    const b = await throwing(studentRequest(REVISE));
    expect([b.status, await b.json()]).toEqual([a.status, await a.json()]);
  });

  it('still logs the line it always did', async () => {
    const t = student({
      async call() {
        throw pgError('42501', 'permission denied for function revision_start');
      },
    });
    await t.handle(studentRequest(REVISE));
    expect(t.logs).toEqual([
      { route: 'revise-start', outcome: 'error', kind: 'PostgresError', ms: expect.any(Number) },
    ]);
  });
});

/* ---------- teacher-cards ---------- */

const TEACHER = '11111111-0000-4000-8000-000000000001';
const COURSE = '22222222-0000-4000-8000-000000000002';
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.' + 'dGVhY2hlcg'.repeat(4) + '.c2lnbmF0dXJlLW9uZQ';

function cardsRequest() {
  return new Request('https://x.supabase.co/functions/v1/teacher-cards?forceFunctionRegion=ca-central-1', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://fullvision.ca',
      authorization: 'Bearer ' + TOKEN,
      'cf-connecting-ip': IP,
      'user-agent': AGENT,
    },
    body: JSON.stringify({ course_id: COURSE, request_id: REQ, items: [{ enrollment_id: CECE, replaces: null }] }),
  });
}

function cards(issue, over = {}) {
  const t = reporter({ fn: 'teacher-cards' });
  const handle = cardsHandler({
    region: 'ca-central-1',
    cardKey: KEY,
    whoIs: async () => TEACHER,
    db: { issue },
    log: () => {},
    report: t.report,
    ...over,
  });
  return { handle, ...t };
}

describe('teacher-cards reports its own faults', () => {
  it('a database error: one event, with no token, teacher, class, student, code or tag in it', async () => {
    let given = null;
    const t = cards(async (...args) => {
      given = JSON.stringify(args);
      throw pgError('42501', 'permission denied for function issue_cards', { parameters: args });
    });
    const res = await t.handle(cardsRequest());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, error: 'server' });
    await t.settle();
    expect(t.sent).toHaveLength(1);
    const { event } = t.sent[0];
    const raw = t.sent[0].raw.replaceAll(event.event_id, '');
    expect(event.tags).toEqual({
      function: 'teacher-cards',
      route: 'issue',
      outcome: 'error',
      kind: 'PostgresError',
      sqlstate: '42501',
    });
    expect(event.exception.values[0].value).toBe('permission denied for function issue_cards');
    const tags = JSON.parse(given)[2].flatMap(it => it.candidates.flatMap(c => [c.code_hmac, c.pw_hmac]));
    for (const secret of [TOKEN, TEACHER, COURSE, CECE, REQ, IP, AGENT, ...tags]) {
      expect(raw, secret).not.toContain(secret);
    }
  });

  it('a teacher who is not one, or a class not theirs, sends nothing', async () => {
    for (const code of ['PT401', 'P0002']) {
      const t = cards(async () => {
        throw pgError(code, 'refused');
      });
      await t.handle(cardsRequest());
      await t.settle();
      expect(t.sent, code).toHaveLength(0);
    }
    const t = cards(async () => ({ replayed: false, results: [] }), { whoIs: async () => null });
    expect((await t.handle(cardsRequest())).status).toBe(401);
    await t.settle();
    expect(t.sent).toHaveLength(0);
  });

  it('Auth unreachable and a missing card key are faults', async () => {
    const down = cards(async () => ({}), {
      whoIs: async () => {
        throw new Error('auth');
      },
    });
    await down.handle(cardsRequest());
    const noKey = cards(async () => ({}), { cardKey: null });
    await noKey.handle(cardsRequest());
    await Promise.all([down.settle(), noKey.settle()]);
    expect(down.sent.map(s => s.event.tags.outcome)).toEqual(['auth_error']);
    expect(noKey.sent.map(s => s.event.tags.outcome)).toEqual(['no_card_key']);
  });
});

describe('index.ts: where the DSN comes from', () => {
  for (const fn of ['student-submit', 'teacher-cards']) {
    it(fn + ' reads SENTRY_DSN_EDGE once, into makeReporter, and hands the reporter to the handler', () => {
      const code = readFileSync(new URL(`../supabase/functions/${fn}/index.ts`, import.meta.url), 'utf8').replace(
        /^\s*\/\/.*$/gm,
        '',
      );
      expect(code.match(/SENTRY_DSN_EDGE/g)).toHaveLength(1);
      expect(code).toContain(`fn: '${fn}',\n  dsn: Deno.env.get('SENTRY_DSN_EDGE'),`);
      expect(code).toMatch(/makeHandler\(\{[^}]*\breport,/);
      expect(code).toMatch(/defer: waitUntil \?/);
    });
  }
});
