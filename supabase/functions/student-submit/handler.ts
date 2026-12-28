// The student-submit request handler (docs/STUDENT-VOICE-PLAN.md, PR 6).
//
// A student's phone posts here; nothing else does. The student card's routes
// are in card-routes.ts: card, verify (with the card's code), add-card, page, seen and done; and the routes
// a student sends work through, in send-routes.ts: work, send-start,
// replace, send-finish, unsend, file-links, the teacher's sweep, and the
// database timer's scheduled-sweep; and a teacher's handout's pages, in
// handout-routes.ts: handout-links; and a class's bulletins, in
// bulletin-routes.ts: bulletins, bulletin-seen, bulletin-react and
// bulletin-files; and a quiz, in quiz-routes.ts: quiz, quiz-save, quiz-send,
// quiz-list (which pieces are quizzes) and quiz-result (the returned view); and Write Your Work, in
// writing-routes.ts: writing, writing-save and writing-send; and recordings, in recording-routes.ts: rec-list,
// rec, the rec-part routes, rec-links, rec-send, rec-unsend, rec-link and rec-feedback; and a take saved as it is
// recorded, in take-routes.ts: rec-take-start, rec-take-links, rec-take-list, rec-take-read and rec-take-drop.
// The SQL functions (migrations/2026110904_student_sessions_page.sql for a
// card, and the ones after) hold every rule; this file only checks the
// request's shape, refuses to run outside ca-central-1, turns the caller's IP
// into a keyed hash, turns a card's code into its tag (the database cannot
// read it), and answers with what the database said. Slips and phone reports
// are gone (migrations/2026112414): their routes answer bad_request.
//
// The route is named in the body, or at the end of the address
// (/student-submit/page), which docs/api/student-app.json needs to describe
// each one. `version` answers with the grade math's fingerprint and asks the
// database nothing.
//
// Kept free of Deno and database imports so the tests run it under Node
// with stand-in database calls. index.ts wires the real ones.
import type { CardKey } from '../_shared/card-key.ts';
import type { Report } from '../_shared/error-report.ts';
import { CARD_ROUTES, cardParams, cardReply, type Param } from './card-routes.ts';
import type { Store } from '../_shared/storage-rest.ts';
import { SEND_ROUTES, makeRemoval, makeSendRoutes } from './send-routes.ts';
// Batch C's routes (Mark Up, Reflect, Revisions, group work): feedback-routes.ts and revision-routes.ts.
import { FEEDBACK_ROUTES, makeFeedbackRoutes } from './feedback-routes.ts';
import { REVISION_ROUTES, makeRevisionRoutes } from './revision-routes.ts';
// Batch E's: questionnaires from a card (forms-routes.ts).
import { FORM_ROUTES, makeFormRoutes } from './forms-routes.ts';
// Handouts and Links: a teacher's handout's pages, signed (handout-routes.ts).
import { HANDOUT_ROUTES, makeHandoutRoutes } from './handout-routes.ts';
// Work Together: groups students make with a code (team-routes.ts).
import { TEAM_ROUTES, makeTeamRoutes } from './team-routes.ts';
// Bulletins: the class's one-way feed, Seen and reactions, a bulletin's pages signed (bulletin-routes.ts).
import { BULLETIN_ROUTES, makeBulletinRoutes } from './bulletin-routes.ts';
// Quizzes: list the quizzes, open one, save each answer, send the try, the returned view (quiz-routes.ts).
import { QUIZ_ROUTES, makeQuizRoutes } from './quiz-routes.ts';
// Write Your Work: the draft, its saves and a send with writing (writing-routes.ts).
import { MAX_REQUEST as MAX_WRITING_REQUEST, WRITING_ROUTES, makeWritingRoutes } from './writing-routes.ts';
import { ORIGINAL_ROUTES, makeOriginalRoutes } from './original-routes.ts';
import { KEPT_ROUTES, makeKeptRoutes } from './kept-routes.ts';
// Recordings: parts, Send and Unsend, a link, the teacher's comments (recording-routes.ts).
import { RECORDING_ROUTES, makeRecordingRoutes } from './recording-routes.ts';
// A take saved as it is recorded: its pieces' links, the list, a recovery's read, a drop (take-routes.ts).
import { TAKE_ROUTES, makeTakeRoutes } from './take-routes.ts';
// `shape: 2`: the student's results, worked out here (results.ts).
import { feedbackResults, hasBefore, pageResults, type StudentMath } from './results.ts';

export type Db = {
  // One statement (card-routes.ts and the other route files) with its parameters. Gives back the function's reply.
  call: (sql: string, params: Param[]) => Promise<unknown>;
};

// What the student typed to show the card is theirs; any one may match.
export type Identity = { birthday: string | null; studentNumber: string | null; password: string | null };

export type Options = {
  db: Db;
  region: string | undefined; // SB_REGION
  // STUDENT_SUBMIT_IP_KEY, the HMAC key for address hashes. Null or empty: every route answers a server
  // error and asks the database nothing, since each one counts against a per-address limit.
  ipKey: string | null;
  // STUDENT_CARD_KEY as readCardKey gives it: null or absent when it is missing or malformed. card, a card's
  // verify and add-card need it: without it they answer a server error. Every other route carries on without it.
  cardKey?: CardKey | null;
  // The student-photos bucket with the service key, for send-routes.ts. Without it those routes answer a
  // server error and ask the database nothing; every other route carries on.
  store?: Store | null;
  // Today's, once the page is on the new database: the removal worker clears both (send-routes.ts).
  before?: { db: Db; store: Store | null } | null;
  // Who a teacher's sign-in token belongs to (Supabase Auth), for sweep.
  whoIs?: ((token: string) => Promise<string | null>) | null;
  now?: () => number;
  // Makes a new session's token for verify and add-card; the database is given only its hash. Tests fix it.
  sessionToken?: () => string;
  // Runs the removal worker after the answer (EdgeRuntime.waitUntil in index.ts); absent, before it.
  defer?: ((work: Promise<void>) => void) | null;
  // PHOTO_SWEEP_SECRET, for scheduled-sweep (the database's timer). Null or absent: that route answers a server error.
  sweepSecret?: string | null;
  log?: (entry: Record<string, unknown>) => void;
  // Sends the function's own faults to Sentry (../_shared/error-report.ts). Given the route's name, the
  // outcome and the thrown error only, never the request. Absent: nothing is reported.
  report?: Report | null;
  // The packed grade math (_shared/student-math.gen.js), for `shape: 2`. Absent: `shape` is not read.
  math?: StudentMath | null;
};

export const REGION = 'ca-central-1';
const MAX_BODY = 120_000;

const ORIGINS = [
  /^https:\/\/(www\.)?fullvision\.ca$/,
  /^https:\/\/deploy-preview-\d+--fullvision\.netlify\.app$/,
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
];

export function allowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  return ORIGINS.some(re => re.test(origin)) ? origin : null;
}

function cors(origin: string | null): Record<string, string> {
  const ok = allowedOrigin(origin);
  if (!ok) return {};
  return {
    'Access-Control-Allow-Origin': ok,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, x-region',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

function reply(status: number, body: unknown, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...cors(origin),
    },
  });
}

function ipv4(s: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every(n => n <= 255) ? parts : null;
}

// An IPv6 address as its eight 16-bit groups, or null when it is not one.
function ipv6(s: string): number[] | null {
  let tail: number[] | null = null;
  if (s.includes('.')) {
    // The last 32 bits written as an IPv4 address, as in ::ffff:203.0.113.7.
    const at = s.lastIndexOf(':');
    const v4 = ipv4(s.slice(at + 1));
    if (at < 0 || !v4) return null;
    tail = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]];
    s = s.slice(0, at + 1) + '0:0';
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const groups = (h: string) => (h === '' ? [] : h.split(':'));
  const head = groups(halves[0]);
  const rest = halves.length === 2 ? groups(halves[1]) : [];
  const given = head.length + rest.length;
  if (halves.length === 2 ? given > 7 : given !== 8) return null;
  if (![...head, ...rest].every(g => /^[0-9a-f]{1,4}$/.test(g))) return null;
  const hex = (g: string) => parseInt(g, 16);
  const all = [...head.map(hex), ...Array(8 - given).fill(0), ...rest.map(hex)];
  return tail ? [...all.slice(0, 6), ...tail] : all;
}

/* What an address counts as for the rate limits.
   - An IPv4 address counts whole, as it always has.
   - An IPv6 address counts as its /64, the first four groups. A home or a
     school network is handed a whole /64 or more, and any device on it can
     pick a new address within it at will, so counting each full address let
     one connection have as many "addresses" as it wanted.
   - An IPv4 address written as IPv6 (::ffff:203.0.113.7) counts as that IPv4
     address, so one connection has one key however it is written.
   Brackets, a port and a zone id (fe80::1%en0) are dropped first. Anything
   that is not an address counts as 'unknown', the one key a missing address
   has always had, so made-up text is one bucket and not a new one each time. */
export function addressKey(address: string | null | undefined): string {
  let s = String(address || '')
    .trim()
    .toLowerCase();
  if (!s || s.length > 100) return 'unknown';
  const bracketed = /^\[([^\]]*)\](?::\d{1,5})?$/.exec(s);
  if (bracketed) s = bracketed[1];
  else if (/^[\d.]+:\d{1,5}$/.test(s)) s = s.slice(0, s.indexOf(':'));
  const zone = s.indexOf('%');
  if (zone >= 0) s = s.slice(0, zone);

  const v4 = ipv4(s);
  if (v4) return v4.join('.');
  const v6 = ipv6(s);
  if (!v6) return 'unknown';
  if (v6.slice(0, 5).every(g => g === 0) && v6[5] === 0xffff) {
    return [v6[6] >> 8, v6[6] & 255, v6[7] >> 8, v6[7] & 255].join('.');
  }
  return (
    v6
      .slice(0, 4)
      .map(g => g.toString(16))
      .join(':') + '::/64'
  );
}

/* The caller's address as a keyed hash: the same phone on the same network
   hashes the same way for the rate limits, and the address itself is never
   stored or logged. The address comes from cf-connecting-ip, which Supabase's
   Cloudflare edge sets to the connecting address and overwrites when a caller
   sends one. The first X-Forwarded-For entry is whatever the caller sent, so
   a made-up one per request got around the per-address limit (Nov 3 bug
   sweep). Without cf-connecting-ip, as when served locally, the last entry is
   the one the nearest proxy added. What is hashed is addressKey's answer: an
   IPv4 address whole, an IPv6 address by its /64. */
export async function ipHash(req: Request, key: string): Promise<string> {
  const fwd = (req.headers.get('x-forwarded-for') || '').split(',');
  const ip = addressKey(req.headers.get('cf-connecting-ip') || fwd[fwd.length - 1]);
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(ip)));
  return Array.from(sig, b => b.toString(16).padStart(2, '0')).join('');
}

/* SHA-256 of a text, as 64 lower-case hex characters. */
export async function sha256Hex(text: string): Promise<string> {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(sum, b => b.toString(16).padStart(2, '0')).join('');
}

/* A new session's token, made here so the database never has it: 32 random
   bytes as 64 hex characters. */
export function randomSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/* The verify body's identity fields: each a short string or absent, and at
   least one given. Null when the shape is wrong. */
export function identity(body: Record<string, unknown>): Identity | null {
  const field = (v: unknown, max: number): string | null | undefined => {
    if (v == null || v === '') return null;
    return typeof v === 'string' && v.length <= max ? v : undefined;
  };
  const birthday = field(body.birthday, 10);
  const studentNumber = field(body.student_number, 32);
  const password = field(body.password, 16);
  if (birthday === undefined || studentNumber === undefined || password === undefined) return null;
  if (birthday !== null && !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return null;
  if (birthday === null && studentNumber === null && password === null) return null;
  return { birthday, studentNumber, password };
}

/* The route an address names: what follows /student-submit/, or null. */
function addressed(url: string): string | null {
  const m = /\/student-submit\/([a-z-]{1,40})\/?$/.exec(new URL(url).pathname);
  return m ? m[1] : null;
}

export function makeHandler(opts: Options) {
  const log = opts.log || (entry => console.log(JSON.stringify(entry)));
  /* A log line, and for the function's own faults one report to Sentry. The reporter decides what is a
     fault (FAULTS in error-report.ts) and never throws; the try is for a stand-in that might. */
  const report = (route: unknown, outcome: unknown, error?: unknown): void => {
    if (!opts.report || typeof outcome !== 'string') return;
    try {
      opts.report(error === undefined ? { route, outcome } : { route, outcome, error });
    } catch {
      /* Reporting never fails a request. */
    }
  };
  // One removal worker for every route that can queue a file, so one runs at a time.
  const removal = makeRemoval({
    db: opts.db,
    store: opts.store || null,
    before: opts.before || null,
    log,
    now: opts.now || Date.now,
    defer: opts.defer || null,
  });
  const feedbackRoute = makeFeedbackRoutes({ db: opts.db });
  const formRoute = makeFormRoutes({ db: opts.db });
  const handoutRoute = makeHandoutRoutes({ db: opts.db, store: opts.store || null });
  const bulletinRoute = makeBulletinRoutes({ db: opts.db, store: opts.store || null });
  const quizRoute = makeQuizRoutes({ db: opts.db, store: opts.store || null });
  const teamRoute = makeTeamRoutes({ db: opts.db });
  const writingRoute = makeWritingRoutes({ db: opts.db, store: opts.store || null, log, removal });
  const originalRoute = makeOriginalRoutes({
    db: opts.db,
    store: opts.store || null,
    log,
    removal,
    whoIs: opts.whoIs || null,
  });
  // 2026120106: Send Just the File (kept-routes.ts).
  const keptRoute = makeKeptRoutes({ db: opts.db, store: opts.store || null, log, removal });
  const recordingRoute = makeRecordingRoutes({ db: opts.db, store: opts.store || null, log, removal });
  const takeRoute = makeTakeRoutes({ db: opts.db, store: opts.store || null, log, removal, now: opts.now || Date.now });
  const revisionRoute = makeRevisionRoutes({ db: opts.db, store: opts.store || null, log, removal });
  const sendRoute = makeSendRoutes({
    removal,
    db: opts.db,
    store: opts.store || null,
    whoIs: opts.whoIs || null,
    log,
    now: opts.now || Date.now,
    defer: opts.defer || null,
    sweepSecret: opts.sweepSecret || null,
  });

  /* `results` beside a good `page` or `feedback` reply, when the request asked for `shape: 2`. The reply itself is
     never changed and never lost: results that would not work out are null, and the fault is reported. Before and
     After needs the student's page too, so it is read here, only when a returned revision is in the reply. */
  async function withResults(
    route: unknown,
    body: Record<string, unknown>,
    result: Record<string, unknown>,
    hash: string,
  ): Promise<Record<string, unknown>> {
    if (!opts.math || body.shape !== 2 || result.ok !== true) return result;
    if (route !== 'page' && route !== 'feedback') return result;
    let results: Record<string, unknown> | null = null;
    try {
      if (route === 'page') {
        results = pageResults(opts.math, result);
      } else if (hasBefore(result)) {
        const params = await cardParams(CARD_ROUTES.page, body, null, null);
        if (!Array.isArray(params)) throw new TypeError('page');
        const page = cardReply(CARD_ROUTES.page, await opts.db.call(CARD_ROUTES.page.sql, [...params, hash]));
        if (page.ok !== true) throw new TypeError('page');
        results = feedbackResults(opts.math, result, page);
      } else {
        results = { math: opts.math.FINGERPRINT, before: {} };
      }
    } catch (e) {
      log({ route, outcome: 'results', kind: e instanceof Error ? e.name : typeof e });
      report(route, 'results', e);
    }
    return { ...result, shape: 2, results };
  }

  return async function handle(req: Request): Promise<Response> {
    const origin = req.headers.get('origin');
    const started = Date.now();

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: allowedOrigin(origin) ? 204 : 403, headers: cors(origin) });
    }
    // Student data is handled in Canada or not at all.
    if (opts.region !== REGION) {
      log({ route: null, outcome: 'wrong_region', region: opts.region || null });
      report(null, 'wrong_region');
      return reply(421, { ok: false, error: 'wrong_region' }, origin);
    }
    if (req.method !== 'POST') return reply(405, { ok: false, error: 'method' }, origin);

    // writing-save carries a draft of up to 600,000 bytes; every other route is held to MAX_BODY once read.
    const length = Number(req.headers.get('content-length') || 0);
    if (length > MAX_WRITING_REQUEST) return reply(413, { ok: false, error: 'too_large' }, origin);
    let body: Record<string, unknown>;
    let size = 0;
    try {
      const text = await req.text();
      size = text.length;
      if (size > MAX_WRITING_REQUEST) return reply(413, { ok: false, error: 'too_large' }, origin);
      body = JSON.parse(text);
    } catch {
      return reply(400, { ok: false, error: 'bad_request' }, origin);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return reply(400, { ok: false, error: 'bad_request' }, origin);
    }
    if ((size > MAX_BODY || length > MAX_BODY) && body.route !== 'writing-save') {
      return reply(413, { ok: false, error: 'too_large' }, origin);
    }

    const named = addressed(req.url);
    if (named !== null) {
      if (body.route !== undefined && body.route !== named) {
        return reply(400, { ok: false, error: 'bad_request' }, origin);
      }
      body.route = named;
    }
    if (body.route === 'version') return reply(200, { ok: true, math: opts.math?.FINGERPRINT ?? null }, origin);

    // The device's session token goes no further than here (2026112401): every route reads `session` as its
    // SHA-256, which is what the database keeps, so a token is never in a statement. A value of the wrong
    // shape is left for the route to refuse.
    if (typeof body.session === 'string' && body.session.length > 0 && body.session.length <= 128) {
      body.session = await sha256Hex(body.session);
    }
    const route = body.route;
    const card = typeof route === 'string' && Object.hasOwn(CARD_ROUTES, route) ? CARD_ROUTES[route] : null;
    const send =
      typeof route !== 'string'
        ? null
        : Object.hasOwn(SEND_ROUTES, route)
          ? sendRoute
          : Object.hasOwn(FEEDBACK_ROUTES, route)
            ? feedbackRoute
            : Object.hasOwn(REVISION_ROUTES, route)
              ? revisionRoute
              : Object.hasOwn(FORM_ROUTES, route)
                ? formRoute
                : Object.hasOwn(HANDOUT_ROUTES, route)
                  ? handoutRoute
                  : Object.hasOwn(BULLETIN_ROUTES, route)
                    ? bulletinRoute
                    : Object.hasOwn(QUIZ_ROUTES, route)
                      ? quizRoute
                      : Object.hasOwn(WRITING_ROUTES, route)
                        ? writingRoute
                        : Object.hasOwn(ORIGINAL_ROUTES, route)
                          ? originalRoute
                          : Object.hasOwn(RECORDING_ROUTES, route)
                            ? recordingRoute
                            : Object.hasOwn(TEAM_ROUTES, route)
                              ? teamRoute
                              : Object.hasOwn(KEPT_ROUTES, route)
                                ? keptRoute
                                : Object.hasOwn(TAKE_ROUTES, route)
                                  ? takeRoute
                                  : null;
    if (!opts.ipKey) {
      log({ route, outcome: 'no_ip_key', ms: Date.now() - started });
      report(route, 'no_ip_key');
      return reply(500, { ok: false, error: 'server' }, origin);
    }
    const ipKey = opts.ipKey;
    let result: Record<string, unknown>;
    try {
      const hash = await ipHash(req, ipKey);
      if (send) {
        const out = await send(route as string, body, hash);
        if (out.status !== 200) {
          if (out.status !== 400) {
            log({ route, outcome: out.body.error, ms: Date.now() - started });
            report(route, out.body.error);
          }
          return reply(out.status, out.body, origin);
        }
        result = out.body;
      } else if (card) {
        const params = await cardParams(card, body, identity(body), opts.cardKey || null);
        if (params === 'bad_request') return reply(400, { ok: false, error: 'bad_request' }, origin);
        if (params === 'no_key') {
          log({ route, outcome: 'no_card_key', ms: Date.now() - started });
          report(route, 'no_card_key');
          return reply(500, { ok: false, error: 'server' }, origin);
        }
        // Not a card's code: answered here as an unknown card is, and the database is not asked.
        if (params === 'not_a_card') {
          result = { ok: false, error: 'not_found' };
        } else if (card.newSession) {
          // verify and add-card: the database is given the new session's hash, and the phone its token.
          const token = (opts.sessionToken || randomSessionToken)();
          result = cardReply(card, await opts.db.call(card.sql, [...params, hash, await sha256Hex(token)]), token);
        } else {
          result = cardReply(card, await opts.db.call(card.sql, [...params, hash]));
        }
      } else {
        return reply(400, { ok: false, error: 'bad_request' }, origin);
      }
      result = await withResults(route, body, result, hash);
    } catch (e) {
      // The error's class only: a database message can quote a value.
      log({ route, outcome: 'error', kind: e instanceof Error ? e.name : typeof e, ms: Date.now() - started });
      report(route, 'error', e);
      return reply(500, { ok: false, error: 'server' }, origin);
    }

    // Route, outcome and time. Never the code, its tag, the key, a token,
    // session token, birthday, student number, password, answers or name.
    log({
      route,
      outcome: result && result.ok ? 'ok' : (result && result.error) || 'unknown',
      ms: Date.now() - started,
    });
    return reply(200, result, origin);
  };
}
