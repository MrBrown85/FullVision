// apple-sign-in, with the real database, Supabase Auth and Apple (handler.ts says what it does).
//
// Deployed with verify_jwt off: one of its two callers is the database's timer, which has a secret in place of a sign-in. The
// other's sign-in the handler checks itself. Both call it with ?forceFunctionRegion=ca-central-1.
//
// Its secrets (Supabase function secrets, never in a file):
//   APPLE_SIGN_IN_KEY      the text of the .p8 key made for Sign in with Apple
//   APPLE_SIGN_IN_KEY_ID   that key's id
//   APPLE_TEAM_ID          the Apple developer team's id
// and two that are there already: TEACHER_CARDS_DB_URL, the login fv_teacher_cards, and PHOTO_SWEEP_SECRET, the timer's.
import { dbLogin } from '../_shared/db-login.ts';
import { makeReporter } from '../_shared/error-report.ts';
import { authUser } from '../_shared/teacher-auth.ts';
import { makeApple } from './apple.ts';
import { makeHandler } from './handler.ts';

const sql = dbLogin(Deno.env.get('TEACHER_CARDS_DB_URL'));

/** 64 lower-case hex characters, or none. */
const timerSecret = /^[0-9a-f]{64}$/.exec(Deno.env.get('PHOTO_SWEEP_SECRET') ?? '')?.[0] ?? null;

const edge = (globalThis as { EdgeRuntime?: { waitUntil?: (work: Promise<unknown>) => void } }).EdgeRuntime;
const report = makeReporter({
  fn: 'apple-sign-in',
  dsn: Deno.env.get('SENTRY_DSN_EDGE'),
  release: Deno.env.get('SENTRY_RELEASE'),
  defer: edge?.waitUntil ? work => edge.waitUntil!(work) : null,
});

const handle = makeHandler({
  region: Deno.env.get('SB_REGION'),
  secret: timerSecret,
  apple: makeApple(fetch, {
    key: Deno.env.get('APPLE_SIGN_IN_KEY'),
    keyId: Deno.env.get('APPLE_SIGN_IN_KEY_ID')?.trim(),
    teamId: Deno.env.get('APPLE_TEAM_ID')?.trim(),
  }),
  whoIs: authUser(fetch, Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!),
  report,
  db: {
    async keep(teacher, client, token) {
      await sql()`select student_new.apple_keep(${teacher}::uuid, ${client}::text, ${token}::text)`;
    },
    async batch(most) {
      const [row] = await sql()`select student_new.apple_batch(${most}::int) as r`;
      return row.r;
    },
    async done(numbers) {
      await sql()`select student_new.apple_done(${numbers}::bigint[])`;
    },
  },
});

Deno.serve(handle);
