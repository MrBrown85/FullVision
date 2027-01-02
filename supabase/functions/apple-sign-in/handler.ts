// apple-sign-in: keeps what Apple needs to be told when a teacher's account goes, and tells it.
//
// Two callers:
//   - A signed-in teacher's browser or app, just back from Apple: {refresh_token} from the site, {code} from the app, which
//     Apple trades for one. Whose it is comes only from Supabase Auth's answer about the sign-in, never from the body.
//   - The database's timer (fv.apple_call), each hour while there is something to give up: {route: 'end', secret}, with
//     PHOTO_SWEEP_SECRET. What Apple takes is crossed off, and the rest is asked again the next hour, for 30 days
//     (database/functions/apple.sql). By then the account is gone, and nothing here says whose it was.
//
// Logs say what came of it, and never a token, a code, a secret or a person.
// No Deno or database imports, so the tests run it under Node. index.ts wires the real ones.
import type { Report } from '../_shared/error-report.ts';
import { allowedOrigin, bearer } from '../teacher-cards/handler.ts';
import type { Apple } from './apple.ts';
import { APP, WEB } from './apple.ts';

const REGION = 'ca-central-1';
const MOST = 50;
/** Milliseconds a run may go on for: one that Apple keeps waiting leaves the rest to the next hour. */
const LONGEST = 40_000;
const MAX_BODY = 8000;
const MAX_TOKEN = 4096;

export type Due = { number: number; client: string; token: string };
export type Db = {
  keep: (teacher: string, client: string, token: string) => Promise<void>;
  batch: (most: number) => Promise<Due[]>;
  done: (numbers: number[]) => Promise<void>;
};
export type Options = {
  db: Db;
  region: string | undefined; // SB_REGION
  secret: string | null; // PHOTO_SWEEP_SECRET, or null: the timer is answered a server error
  apple: Apple | null; // null: no key, and every call is answered a server error
  whoIs: (token: string) => Promise<string | null>;
  log?: (entry: Record<string, unknown>) => void;
  report?: Report | null;
};

/** As long for a wrong one as for the right one. */
function isSame(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let differs = 0;
  for (let at = 0; at < a.length; at++) differs |= a.charCodeAt(at) ^ b.charCodeAt(at);
  return differs === 0;
}

const tokenIn = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_TOKEN ? value : null;

async function bodyOf(req: Request): Promise<Record<string, unknown> | null> {
  const said = await req.text();
  if (said.length > MAX_BODY) return null;
  try {
    const body: unknown = JSON.parse(said);
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function makeHandler(opts: Options) {
  const log = opts.log ?? (entry => console.log(JSON.stringify(entry)));

  /** What came of a call: its status and a word for it. */
  type Came = [status: number, outcome: string, more?: Record<string, number>];

  async function end(secret: unknown, apple: Apple): Promise<Came> {
    if (!opts.secret) return [500, 'server'];
    if (typeof secret !== 'string' || !isSame(secret, opts.secret)) return [403, 'forbidden'];
    const due = await opts.db.batch(MOST);
    const took: number[] = [];
    const until = Date.now() + LONGEST;
    for (const { number, client, token } of due) {
      if (Date.now() > until) break;
      if (await apple.end(client, token).catch(() => false)) took.push(number);
    }
    if (took.length) await opts.db.done(took);
    const left = due.length - took.length;
    // Apple was asked and didn't take them all: Sentry hears, and the next hour asks again.
    return [left ? 502 : 200, left ? 'error' : 'ended', { ended: took.length, left }];
  }

  async function keep(req: Request, body: Record<string, unknown>, apple: Apple): Promise<Came> {
    const signIn = bearer(req);
    const teacher = signIn && (await opts.whoIs(signIn));
    if (!teacher) return [401, 'unauthorized'];
    const [code, given] = [tokenIn(body.code), tokenIn(body.refresh_token)];
    if (Boolean(code) === Boolean(given)) return [400, 'bad_request'];
    const token = given ?? (await apple.trade(code!));
    if (!token) return [502, 'error'];
    await opts.db.keep(teacher, given ? WEB : APP, token);
    return [200, 'kept'];
  }

  return async function handle(req: Request): Promise<Response> {
    const origin = allowedOrigin(req.headers.get('origin'));
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
    if (origin) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type';
      headers.Vary = 'Origin';
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: origin ? 204 : 403, headers });

    let route: string | null = null;
    let came: Came;
    let error: unknown;
    try {
      if (opts.region !== REGION) came = [421, 'wrong_region'];
      else if (req.method !== 'POST') came = [405, 'method'];
      else {
        const body = await bodyOf(req);
        route = body?.route === 'end' ? 'end' : 'keep';
        if (!body) came = [400, 'bad_request'];
        else if (!opts.apple) came = [500, 'server'];
        else came = route === 'end' ? await end(body.secret, opts.apple) : await keep(req, body, opts.apple);
      }
    } catch (thrown) {
      error = thrown;
      came = [500, 'error'];
    }
    const [status, outcome, more] = came;
    log({ route, outcome, ...more, ...(error instanceof Error ? { kind: error.name } : {}) });
    opts.report?.({ route, outcome, error });
    return new Response(JSON.stringify({ ok: status === 200 }), { status, headers });
  };
}
