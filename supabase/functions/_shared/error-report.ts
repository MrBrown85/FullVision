// Server errors to Sentry, from student-submit and teacher-cards.
//
// On Dec 10 2026 student-submit had refused every revision and typed hand-in
// for about ten days ("permission denied for function revision_start"),
// about 30 failures a day, and nobody knew until students told Colin. The
// functions' log lines go to Supabase's logs, which nobody watches. This
// sends one Sentry event when a request ends in the function's own fault,
// so the failure reaches Sentry's alerts the way a teacher's page error does.
//
// What is a fault: a request whose outcome is one of FAULTS. A database or
// code error ('error'), a secret the function was deployed without
// ('no_ip_key', 'no_card_key', 'server'), Supabase Auth unreachable
// ('auth_error'), a deploy outside ca-central-1 ('wrong_region'), or a page
// whose results would not work out ('results'). A
// student's ordinary refusal (a wrong code, not found, too many tries, a bad
// request) is not one and sends nothing.
//
// What one event holds, and nothing else (tests/edge-error-report.test.js):
//   - the function's name and the route, as tags and in the title;
//   - the outcome, and the error's class (PostgresError, TypeError, ...);
//   - for a database error only, its SQLSTATE and its message's first line,
//     scrubbed (scrubMessage): anything quoted that could be a value, a
//     "Key (...)=(...)" pair, a failing row, ids, emails, dates, numbers and
//     tokens are masked. "permission denied for function revision_start"
//     goes whole. Any other error's message is never read, since a message
//     can quote what a student sent;
//   - environment "production", the release when SENTRY_RELEASE is a
//     commit sha, a random event id and the time.
// Never a request body, a card's code or its tag, a password, a session
// token, an enrollment, student or teacher id, a name, an address or its
// hash, a header or a user agent: the reporter is never given the request,
// only the route's name and the thrown error, and it reads two fields of
// that error.
//
// Off unless SENTRY_DSN_EDGE holds a Sentry DSN (an https address on a
// sentry.io ingest host). Without one, or with anything else, it sends
// nothing, so local runs and the tests send nothing.
//
// At most one event per route per minute, and ten a minute in all, in each
// running copy of the function, so an outage is one alert, not thousands.
//
// Never delays or changes an answer: report() returns at once and never
// throws. The send runs on its own, handed to EdgeRuntime.waitUntil when the
// runtime has it so it is not cut off when the answer goes, gives up after 5
// seconds, and any failure in it is swallowed.
//
// Kept free of Deno imports so the tests run it under Node.

/** Outcomes that are the function's own fault, not a student's ordinary refusal. */
export const FAULTS: ReadonlySet<string> = new Set([
  'error',
  'no_ip_key',
  'no_card_key',
  'server',
  'auth_error',
  'wrong_region',
  'results',
]);

export const PER_ROUTE_MS = 60_000;
export const MAX_PER_MINUTE = 10;
const SEND_TIMEOUT_MS = 5_000;

export type Fault = { route: unknown; outcome: string; error?: unknown };
export type Report = (fault: Fault) => void;

export type ReporterOptions = {
  fn: 'student-submit' | 'teacher-cards' | 'apple-sign-in';
  dsn: string | null | undefined; // SENTRY_DSN_EDGE
  release?: string | null; // SENTRY_RELEASE: a commit sha, or nothing
  fetcher?: typeof fetch;
  now?: () => number;
  // EdgeRuntime.waitUntil in index.ts, so the send outlives the answer.
  defer?: ((work: Promise<void>) => void) | null;
};

type Dsn = { url: string; key: string };

/* A Sentry DSN, https://<key>@<org>.ingest[.<region>].sentry.io/<project>,
   as its envelope address and public key. Null for anything else, so a
   wrong value sends nothing and never sends somewhere else. */
export function parseDsn(dsn: string | null | undefined): Dsn | null {
  const m = /^https:\/\/([0-9a-f]{32})@([a-z0-9-]+(?:\.ingest(?:\.[a-z]{2})?)?\.sentry\.io)\/(\d{1,20})$/.exec(
    String(dsn || '').trim(),
  );
  if (!m) return null;
  return { key: m[1], url: 'https://' + m[2] + '/api/' + m[3] + '/envelope/' };
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const UUID_RE = /\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b/gi;
const JWT_RE = /\beyJ[\w-]*\.[\w-]+(?:\.[\w-]+)?/g;
const HEX_RE = /\b[0-9a-f]{16,}\b/gi;
// Card codes, eight characters from the card alphabet, with or without the dash.
const CARD_RE = /\b[A-HJKMNP-RT-Z2-46-9]{4}-?[A-HJKMNP-RT-Z2-46-9]{4}\b/g;
const DATE_RE = /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/g;
const TOKEN_RE = /\b(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{20,}\b/g;
// Four or more digits: a student number, a password. Five-character SQLSTATEs
// such as 42501 are a separate field and never in the message.
const NUMBER_RE = /\b\d{4,}\b/g;
const IP_RE = /\b\d{1,3}(?:\.\d{1,3}){3}\b|\b[0-9a-f]{1,4}(?::[0-9a-f]{0,4}){2,7}\b/gi;
const URL_RE = /\b(?:https?|wss?|postgres(?:ql)?):\/\/\S+/gi;
// A quoted word that reads like a name in the schema (a function, table,
// column or constraint) stays; anything else quoted could be a value.
const NAME_RE = /^[a-z_][a-z0-9_$.]*$/;

/* A database error's message, with every value it could quote masked.
   Postgres quotes the value that failed (invalid input syntax for type uuid:
   "abc", Key (code_hmac)=(...), Failing row contains (...)). Only the first
   line, at most 200 characters. */
export function scrubMessage(text: unknown): string {
  if (typeof text !== 'string') return '';
  let s = text.split(/\r?\n/)[0].slice(0, 400);
  s = s
    .replace(URL_RE, '[address]')
    .replace(/(Key \([^)]*\))=\(.*$/i, '$1=([value])')
    .replace(/(Failing row contains ).*$/i, '$1([value])')
    // Whatever is quoted straight after "value" or after a colon is the value itself.
    .replace(/(\bvalue:?\s*)(["'])[^"']*\2/gi, '$1$2[value]$2')
    .replace(/(:\s*)(["'])[^"']*\2/g, '$1$2[value]$2')
    .replace(/(["'])([^"']*)\1/g, (_m, q: string, inner: string) => q + (NAME_RE.test(inner) ? inner : '[value]') + q)
    .replace(EMAIL_RE, '[email]')
    .replace(JWT_RE, '[token]')
    .replace(UUID_RE, '[id]')
    .replace(IP_RE, '[address]')
    .replace(HEX_RE, '[token]')
    .replace(CARD_RE, '[code]')
    .replace(DATE_RE, '[date]')
    .replace(TOKEN_RE, '[token]')
    .replace(NUMBER_RE, '[number]');
  return s.length > 200 ? s.slice(0, 199) + '…' : s;
}

// A route's name as the functions spell them; anything else is "other", so a
// made-up route in a request body never reaches Sentry.
const routeName = (v: unknown): string =>
  typeof v === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(v) ? v : v == null ? 'none' : 'other';
const className = (e: unknown): string => {
  const name = e instanceof Error ? e.name : e == null ? '' : typeof e;
  return typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,59}$/.test(name) ? name : 'Error';
};
// postgres.js puts a database error's SQLSTATE in `code`.
const sqlState = (e: unknown): string | null => {
  const code = e && typeof e === 'object' ? (e as { code?: unknown }).code : null;
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : null;
};

/** The one event a fault sends, built only from the fields named above. */
export function buildEvent(
  fn: ReporterOptions['fn'],
  fault: Fault,
  release: string | null,
  at: number,
  eventId: string,
): Record<string, unknown> {
  const route = routeName(fault.route);
  const outcome = FAULTS.has(fault.outcome) ? fault.outcome : 'error';
  const kind = fault.error === undefined ? outcome : className(fault.error);
  const state = fault.error === undefined ? null : sqlState(fault.error);
  const message = state ? scrubMessage((fault.error as { message?: unknown }).message) : '';
  const tags: Record<string, string> = { function: fn, route, outcome, kind };
  if (state) tags.sqlstate = state;
  return {
    event_id: eventId,
    timestamp: at / 1000,
    platform: 'other',
    level: 'error',
    logger: 'edge-function',
    environment: 'production',
    ...(release ? { release } : {}),
    transaction: fn + ' ' + route,
    tags,
    exception: {
      values: [{ type: kind, value: message || fn + ' ' + route + ': ' + outcome }],
    },
    // One Sentry issue per function, route, outcome and error: a new kind of failure alerts again.
    fingerprint: [fn, route, outcome, kind, state || '-'],
  };
}

const randomId = (): string => crypto.randomUUID().replace(/-/g, '');

/* The reporter one function makes at start-up. Without a usable DSN it is a
   function that does nothing. */
export function makeReporter(opts: ReporterOptions): Report {
  const dsn = parseDsn(opts.dsn);
  if (!dsn) return () => {};
  const fetcher = opts.fetcher || fetch;
  const now = opts.now || Date.now;
  const release = typeof opts.release === 'string' && /^[0-9a-f]{7,40}$/.test(opts.release) ? opts.release : null;
  const lastByRoute = new Map<string, number>();
  let windowStart = 0;
  let inWindow = 0;

  const send = async (event: Record<string, unknown>): Promise<void> => {
    try {
      const head = JSON.stringify({ event_id: event.event_id, sent_at: new Date(now()).toISOString() });
      const body = head + '\n' + JSON.stringify({ type: 'event' }) + '\n' + JSON.stringify(event) + '\n';
      const res = await fetcher(dsn.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-sentry-envelope',
          'X-Sentry-Auth': 'Sentry sentry_version=7, sentry_client=fullvision-edge/1, sentry_key=' + dsn.key,
        },
        body,
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (res.body) await res.body.cancel();
    } catch {
      /* Reporting never fails a request: a send that fails is dropped. */
    }
  };

  return function report(fault: Fault): void {
    try {
      if (!fault || !FAULTS.has(fault.outcome)) return;
      const at = now();
      const route = routeName(fault.route);
      const last = lastByRoute.get(route);
      if (last !== undefined && at - last < PER_ROUTE_MS) return;
      if (at - windowStart >= 60_000) {
        windowStart = at;
        inWindow = 0;
      }
      if (inWindow >= MAX_PER_MINUTE) return;
      lastByRoute.set(route, at);
      inWindow += 1;
      const work = send(buildEvent(opts.fn, fault, release, at, randomId()));
      if (opts.defer) opts.defer(work);
    } catch {
      /* Reporting never fails a request. */
    }
  };
}
