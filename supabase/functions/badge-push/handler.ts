// badge-push: sends the App Icon Count (docs/plans/badge-push-plan.md, PR 2;
// migrations/2026113002_app_icon_push.sql).
//
// Only the database's timer calls it: pg_cron runs fv_private.badge_push_call() every 2 minutes, which works
// out every phone's number and, when one has gone up, posts {route: 'run', secret} here through pg_net. The
// secret is BADGE_PUSH_SECRET, the same value as the Vault secret fv_badge_push_secret; anything else is
// refused. Then, in one run:
//   1. fv_private.badge_push_due(200): the phones due, each with its push service address, its own key and
//      auth secret, its number and whether it is a teacher's or a student's. Each is claimed for 2 minutes.
//   2. For each: the address checked again against the push services (../_shared/push-endpoint.ts), then one
//      push, encrypted to that phone (send.ts). The payload is {count, kind: 'teacher'} and nothing else: no
//      name, no class, no title. The phone's service worker shows "4 to grade" and sets the icon. Push is for
//      teachers only (Colin, Nov 30).
//   3. fv_private.badge_push_done(results): sent, gone (the row is deleted) or failed (tried again later).
// More batches while a full one came back, up to 40 seconds a run.
//
// Student data (the counts come from it) is handled in Canada or not at all: like student-submit, this answers 421 anywhere but
// ca-central-1 and asks the database nothing. It reaches the database over its own login, fv_badge_push
// (BADGE_PUSH_DB_URL), which can run only badge_push_due and badge_push_done. Its log line says how many were
// sent, gone and failed, and never an address, a key or a number.
//
// Kept free of Deno and database imports so the tests run it under Node. index.ts wires the real ones.
import { pushEndpointOk } from '../_shared/push-endpoint.ts';
import type { Outcome, Phone } from './send.ts';

export const REGION = 'ca-central-1';
export const BATCH = 200;
export const RUN_MS = 40_000;
const AT_ONCE = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const SQL = {
  due: 'select fv_private.badge_push_due($1::int) as r',
  done: 'select fv_private.badge_push_done($1::text::jsonb) as r',
};

export type Options = {
  region: string | undefined; // SB_REGION
  secret: string | null; // BADGE_PUSH_SECRET: 64 lower-case hex characters, or null (every run answers a server error)
  db: { call: (sql: string, params: (string | number)[]) => Promise<unknown> };
  send: ((phone: Phone, payload: string) => Promise<Outcome>) | null; // null: no VAPID keys (a server error)
  log?: (entry: Record<string, unknown>) => void;
  now?: () => number;
};

/* BADGE_PUSH_SECRET as the function holds it: exactly 64 lower-case hex characters, or none. */
export function runSecret(value: unknown): string | null {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value) ? value : null;
}

// The same length always, so the time it takes says nothing about the secret.
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

type Due = { id: string; endpoint: string; p256dh: string; auth: string; count: number; kind: 'teacher' };

/* One due phone as the database gives it, or null when anything about it is wrong. */
function dueOf(v: unknown): Due | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const x = v as Record<string, unknown>;
  if (typeof x.id !== 'string' || !UUID.test(x.id)) return null;
  if (typeof x.endpoint !== 'string' || typeof x.p256dh !== 'string' || typeof x.auth !== 'string') return null;
  if (typeof x.count !== 'number' || !Number.isSafeInteger(x.count) || x.count < 0) return null;
  if (x.kind !== 'teacher') return null;
  return { id: x.id, endpoint: x.endpoint, p256dh: x.p256dh, auth: x.auth, count: x.count, kind: x.kind };
}

/* Each item in turn, a few at once. */
async function inBatches<T, U>(items: T[], each: (item: T) => Promise<U>): Promise<U[]> {
  const out: U[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await each(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, worker));
  return out;
}

export function makeHandler(opts: Options) {
  const log = opts.log || (entry => console.log(JSON.stringify(entry)));
  const now = opts.now || Date.now;

  return async function handle(req: Request): Promise<Response> {
    const started = now();
    // Student data is handled in Canada or not at all.
    if (opts.region !== REGION) {
      log({ route: null, outcome: 'wrong_region', region: opts.region || null });
      return reply(421, { ok: false, error: 'wrong_region' });
    }
    if (req.method !== 'POST') return reply(405, { ok: false, error: 'method' });
    let body: Record<string, unknown>;
    try {
      const text = await req.text();
      if (text.length > 1000) return reply(413, { ok: false, error: 'too_large' });
      body = JSON.parse(text);
    } catch {
      return reply(400, { ok: false, error: 'bad_request' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body) || body.route !== 'run') {
      return reply(400, { ok: false, error: 'bad_request' });
    }
    if (!opts.secret) {
      log({ route: 'run', outcome: 'no_secret' });
      return reply(500, { ok: false, error: 'server' });
    }
    if (typeof body.secret !== 'string' || !sameSecret(body.secret, opts.secret)) {
      log({ route: 'run', outcome: 'forbidden' });
      return reply(403, { ok: false, error: 'forbidden' });
    }
    if (!opts.send) {
      log({ route: 'run', outcome: 'no_vapid_keys' });
      return reply(500, { ok: false, error: 'server' });
    }
    const send = opts.send;
    const counts = { sent: 0, gone: 0, failed: 0 };
    try {
      for (;;) {
        const r = (await opts.db.call(SQL.due, [BATCH])) as { ok?: unknown; due?: unknown } | null;
        if (!r || r.ok !== true || !Array.isArray(r.due)) throw new TypeError('due');
        const raw = r.due;
        const results = await inBatches(raw, async item => {
          const due = dueOf(item);
          // A row the database should never give: left claimed, so it is taken again later and seen waiting.
          if (!due) return null;
          // An address that is not a push service is never posted to, and the row goes.
          if (!pushEndpointOk(due.endpoint)) return { id: due.id, count: due.count, outcome: 'gone' as Outcome };
          const outcome = await send(due, JSON.stringify({ count: due.count, kind: due.kind }));
          return { id: due.id, count: due.count, outcome };
        });
        const kept = results.filter((x): x is { id: string; count: number; outcome: Outcome } => x !== null);
        for (const x of kept) counts[x.outcome]++;
        if (kept.length) await opts.db.call(SQL.done, [JSON.stringify(kept)]);
        if (raw.length < BATCH || now() - started > RUN_MS) break;
      }
    } catch (e) {
      // The error's class only: a database message can quote a value.
      log({
        route: 'run',
        outcome: 'error',
        kind: e instanceof Error ? e.name : typeof e,
        ...counts,
        ms: now() - started,
      });
      return reply(500, { ok: false, error: 'server' });
    }
    log({ route: 'run', outcome: 'ok', ...counts, ms: now() - started });
    return reply(200, { ok: true, ...counts });
  };
}
