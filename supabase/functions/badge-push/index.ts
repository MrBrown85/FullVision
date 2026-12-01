// badge-push: the App Icon Count's sender (handler.ts says what it does).
//
// Deployed with verify_jwt off: its only caller is the database's timer (pg_net), which carries
// BADGE_PUSH_SECRET in the body instead of a sign-in. The timer calls it with ?forceFunctionRegion=ca-central-1
// so it runs beside gradebook-prod; handler.ts refuses anywhere else.
//
// Its secrets (Supabase function secrets, never in a file):
//   BADGE_PUSH_DB_URL         the pooler connection string of the login fv_badge_push (2026113002), which can
//                             run only fv_private.badge_push_due and badge_push_done. No fallback to the owner.
//   BADGE_PUSH_SECRET         64 lower-case hex characters, the same as the Vault secret fv_badge_push_secret.
//   BADGE_PUSH_VAPID_PUBLIC   the VAPID public key (base64url, 65 bytes): the same one the app subscribes with.
//   BADGE_PUSH_VAPID_PRIVATE  its private key (base64url, 32 bytes).
// Without the first two every run answers a server error; without the keys likewise. Each is read once at start.
//
// The Web Push library is web-push 3.6.7 (npm, MIT), pinned here and in package.json's devDependencies, where
// the tests use it. Only its generateRequestDetails is called (send.ts).
import webpush from 'npm:web-push@3.6.7';
import { dbLogin } from '../_shared/db-login.ts';
import { makeHandler, runSecret } from './handler.ts';
import { makeSender, type WebPushLib } from './send.ts';

const sql = dbLogin(Deno.env.get('BADGE_PUSH_DB_URL'));

const publicKey = Deno.env.get('BADGE_PUSH_VAPID_PUBLIC') || '';
const privateKey = Deno.env.get('BADGE_PUSH_VAPID_PRIVATE') || '';
const keysOk = /^[A-Za-z0-9_-]{87}$/.test(publicKey) && /^[A-Za-z0-9_-]{43}$/.test(privateKey);
// One line at start: whether the keys are there, never the keys.
console.log(JSON.stringify({ route: null, outcome: keysOk ? 'vapid_keys' : 'no_vapid_keys' }));

const handle = makeHandler({
  region: Deno.env.get('SB_REGION'),
  secret: runSecret(Deno.env.get('BADGE_PUSH_SECRET')),
  send: keysOk
    ? makeSender(webpush as unknown as WebPushLib, fetch, { subject: 'https://fullvision.ca', publicKey, privateKey })
    : null,
  db: {
    async call(text, params) {
      const [row] = await sql().unsafe(text, params);
      return row.r;
    },
  },
});

Deno.serve(handle);
