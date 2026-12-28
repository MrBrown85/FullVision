// teacher-cards: where a signed-in teacher's browser has student cards made
// (the card-codes design, section 2). handler.ts holds every rule; this file
// only wires the real database, the real Supabase Auth and the key.
//
// The database cannot read a card's code. This function draws each code,
// hands the database its tag (made with STUDENT_CARD_KEY, which the
// database never has), and returns the code once to the browser that
// asked. It keeps nothing.
//
// Deployed with verify_jwt on, so Supabase's gateway turns away a request
// with no valid sign-in before this runs. The check that counts is the
// handler's own: it asks Supabase Auth who the token belongs to, and the
// teacher's id comes only from that answer. If the gateway's check ever
// refuses the app's real tokens, this can be deployed with it off and the
// handler's check is complete by itself.
//
// The browser calls it with ?forceFunctionRegion=ca-central-1 so it runs
// beside gradebook-prod; handler.ts refuses anywhere else. It reaches the
// database over its own login, fv_teacher_cards (TEACHER_CARDS_DB_URL,
// ../_shared/db-login.ts), which can run only issue_cards, so the
// student_submit schema never has to be exposed through the API.
import { loadCardKey } from '../_shared/card-key.ts';
import { dbLogin } from '../_shared/db-login.ts';
import { makeReporter } from '../_shared/error-report.ts';
import { dataOf } from '../_shared/which-data.ts';
import { authUser, makeHandler } from './handler.ts';

const sql = dbLogin(Deno.env.get('TEACHER_CARDS_DB_URL'));
const { db } = dataOf(
  Deno.env.get('FV_DATA'),
  {
    async call(text: string, params: unknown[]) {
      const [row] = await sql().unsafe(text, params);
      return row.r;
    },
  },
  null,
);
// The items as JSON text: a jsonb parameter would be made into JSON again.
const ISSUE = 'select student_submit.issue_cards($1::uuid, $2::uuid, $3::text::jsonb, $4::text, $5::uuid) as r';

// The card key: exactly 64 hex characters, or no key. No fallback, and
// nothing derived from another secret. Each time the function starts, one
// line says which, with the key's id and never the key. The secret's text
// is read and let go inside loadCardKey; nothing here holds it.
const cardKey = await loadCardKey('teacher-cards', () => Deno.env.get('STUDENT_CARD_KEY'));

// Server errors to Sentry (../_shared/error-report.ts): the route, the error's class, and for a database
// error its SQLSTATE and scrubbed message. Off without SENTRY_DSN_EDGE. SENTRY_RELEASE, a commit sha, is
// optional. The send is handed to EdgeRuntime.waitUntil so it outlives the answer.
const edge = (globalThis as { EdgeRuntime?: { waitUntil?: (work: Promise<unknown>) => void } }).EdgeRuntime;
const waitUntil = edge && typeof edge.waitUntil === 'function' ? edge.waitUntil.bind(edge) : null;
const report = makeReporter({
  fn: 'teacher-cards',
  dsn: Deno.env.get('SENTRY_DSN_EDGE'),
  release: Deno.env.get('SENTRY_RELEASE'),
  defer: waitUntil ? (work: Promise<void>) => waitUntil(work) : null,
});

const handle = makeHandler({
  region: Deno.env.get('SB_REGION'),
  cardKey,
  report,
  whoIs: authUser(fetch, Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!),
  db: {
    // One statement. The items are tags and ids; no code is among them.
    issue: (teacherId, courseId, items, keyId, requestId) =>
      db.call(ISSUE, [teacherId, courseId, JSON.stringify(items), keyId, requestId]),
  },
});

Deno.serve(handle);
