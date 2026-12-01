// The App Icon Count from the student page (docs/plans/badge-push-plan.md,
// PR 2; migrations/2026113002_app_icon_push.sql).
//
//   {route: 'push-subscribe', session, endpoint, p256dh, auth}
//        -> student_submit.push_subscribe. Keeps this phone's push subscription for the device's live session:
//           when the student's number goes up, badge-push sends it a count, and nothing else.
//   {route: 'push-unsubscribe', session, endpoint}
//        -> student_submit.push_unsubscribe. Forgets it.
//
// Bound to the session, not to one card: the number is everything new across the cards signed in on this
// device. The session is checked by the database first (a token that is not a live session is signed_out);
// signing out deletes the session and its subscriptions with it. The address must be one of the push services
// browsers use (../_shared/push-endpoint.ts): any other is refused here as not_supported and the database is
// not asked. The reply is { ok: true } or a refusal by its code; nothing else is sent back.
//
// Kept free of Deno and database imports, as handler.ts is.
import { AUTH, P256DH, pushEndpointOk } from '../_shared/push-endpoint.ts';
import { bad, good, isObject, ok, session, type SendAnswer } from './send-routes.ts';

type Json = Record<string, unknown>;
type Param = string | null;

/** The routes this file serves. handler.ts sends a request here when its route is one of them. */
export const PUSH_ROUTES: Record<string, true> = {
  'push-subscribe': true,
  'push-unsubscribe': true,
};

// The caller's hashed address is last, as every student_submit function takes it.
export const SQL = {
  'push-subscribe': 'select student_submit.push_subscribe($1::text, $2::text, $3::text, $4::text, $5::text) as r',
  'push-unsubscribe': 'select student_submit.push_unsubscribe($1::text, $2::text, $3::text) as r',
};

const ERRORS: Record<string, readonly string[]> = {
  'push-subscribe': ['signed_out', 'not_supported', 'too_many'],
  'push-unsubscribe': ['signed_out'],
};

/* A refusal: its code if the route passes it on, any other not_found. A reply that is neither is thrown: the
   handler answers a server error. */
function refusal(r: unknown, errors: readonly string[]): Json {
  if (!isObject(r) || typeof r.error !== 'string') throw new TypeError('reply');
  return { ok: false, error: errors.includes(r.error) ? r.error : 'not_found' };
}

export function makePushRoutes(opts: { db: { call: (sql: string, params: Param[]) => Promise<unknown> } }) {
  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    if (!Object.hasOwn(PUSH_ROUTES, route)) return bad();
    const s = session(body);
    if (!s || typeof body.endpoint !== 'string' || body.endpoint.length === 0 || body.endpoint.length > 4096)
      return bad();
    let params: Param[];
    if (route === 'push-subscribe') {
      if (typeof body.p256dh !== 'string' || !P256DH.test(body.p256dh)) return bad();
      if (typeof body.auth !== 'string' || !AUTH.test(body.auth)) return bad();
      // A browser on a push service this server does not send to: said so, and the database is not asked.
      if (!pushEndpointOk(body.endpoint)) return ok({ ok: false, error: 'not_supported' });
      params = [s, body.endpoint, body.p256dh, body.auth];
    } else {
      params = [s, body.endpoint];
    }
    const answer = await opts.db.call(SQL[route as keyof typeof SQL], [...params, hash]);
    return ok(good(answer) ? { ok: true } : refusal(answer, ERRORS[route]));
  };
}
