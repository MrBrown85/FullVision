// The push services a browser's push subscription can point at
// (migrations/2026113002_app_icon_push.sql, public._push_endpoint_ok, holds
// the same list). student-submit's push-subscribe refuses any other address,
// and badge-push checks it again before every send, so the sender can only
// ever post to a push service, never to an address a caller chose.
//
//   fcm.googleapis.com                  Chrome, Edge on Android, Samsung Internet, Opera
//   updates.push.services.mozilla.com   Firefox
//   web.push.apple.com                  Safari and home-screen apps on iPhone, iPad and Mac
//   api.push.apple.com                  Apple's older address
//   <name>.notify.windows.com           Edge on Windows (WNS)
//
// Kept free of Deno imports so the tests run it under Node.
export const PUSH_ENDPOINT =
  /^https:\/\/(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|api[.]push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)\/[!-~]+$/;
export const MAX_ENDPOINT = 1024;

// The phone's P-256 public key (65 bytes) and its auth secret (16 bytes), base64url without padding.
export const P256DH = /^[A-Za-z0-9_-]{87}$/;
export const AUTH = /^[A-Za-z0-9_-]{22}$/;

export function pushEndpointOk(v: unknown): v is string {
  return typeof v === 'string' && v.length <= MAX_ENDPOINT && PUSH_ENDPOINT.test(v);
}
