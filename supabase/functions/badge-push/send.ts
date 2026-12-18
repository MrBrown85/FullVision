// One encrypted Web Push to one phone, for badge-push (handler.ts).
//
// The library is web-push 3.6.7 (npm, MIT; index.ts imports npm:web-push@3.6.7 and the tests the same
// version from the repo's devDependencies). Only its generateRequestDetails is used: it encrypts the payload
// to the phone's own key and auth secret (RFC 8291, aes128gcm) and signs the VAPID header (RFC 8292) with the
// project's private key. The request itself is sent here with fetch, so its time limit and its answer are
// this file's: the library's own sender (node's https) is never called.
//
// The answer is one of three:
//   sent    the push service took it (2xx)
//   gone    the phone's subscription no longer exists (404, 410): the row is deleted
//   failed  anything else (a refusal, a time-out, a network error, a key the library could not use):
//           tried again later; 48 failures in a row and the row is deleted (the database's rule)
//
// Kept free of Deno imports so the tests run it under Node.

export type Phone = { endpoint: string; p256dh: string; auth: string };
export type Outcome = 'sent' | 'gone' | 'failed';
export type Vapid = { subject: string; publicKey: string; privateKey: string };
// body: a Node Buffer, which is always backed by a plain ArrayBuffer (never a SharedArrayBuffer), as fetch requires.
type Details = {
  method: string;
  headers: Record<string, string | number>;
  body: Uint8Array<ArrayBuffer> | null;
  endpoint: string;
};
export type WebPushLib = {
  generateRequestDetails: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: Record<string, unknown>,
  ) => Details;
};
type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: Uint8Array<ArrayBuffer> | null; signal: AbortSignal },
) => Promise<{ status: number; body?: { cancel?: () => Promise<void> } | null }>;

// A push is worth an hour: a phone that is off longer gets the next one instead.
export const TTL_SECONDS = 3600;
// Every push carries the same topic, so a push service holding one for a phone that is off keeps only the newest.
export const TOPIC = 'fv-count';
export const SEND_TIMEOUT_MS = 10_000;

export function makeSender(lib: WebPushLib, doFetch: Fetch, vapid: Vapid, timeoutMs = SEND_TIMEOUT_MS) {
  return async function send(phone: Phone, payload: string): Promise<Outcome> {
    let details: Details;
    try {
      details = lib.generateRequestDetails(
        { endpoint: phone.endpoint, keys: { p256dh: phone.p256dh, auth: phone.auth } },
        payload,
        {
          vapidDetails: vapid,
          TTL: TTL_SECONDS,
          urgency: 'normal',
          topic: TOPIC,
          contentEncoding: 'aes128gcm',
        },
      );
    } catch {
      return 'failed';
    }
    // fetch works out the length itself.
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(details.headers))
      if (k.toLowerCase() !== 'content-length') headers[k] = String(v);
    try {
      const res = await doFetch(details.endpoint, {
        method: 'POST',
        headers,
        body: details.body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      // The push service's answer body is not read: let it go.
      try {
        if (res.body && res.body.cancel) await res.body.cancel();
      } catch {
        // nothing to free
      }
      if (res.status >= 200 && res.status < 300) return 'sent';
      if (res.status === 404 || res.status === 410) return 'gone';
      return 'failed';
    } catch {
      return 'failed';
    }
  };
}
