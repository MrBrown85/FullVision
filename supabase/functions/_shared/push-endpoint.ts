// The push services a browser's push subscription can point at
// (2026113002_app_icon_push.sql, git tag before-lean, public._push_endpoint_ok, holds
// the same list, and save_push_subscription refuses any other address).
// badge-push checks it again before every send, so the sender can only ever
// post to a push service, never to an address a caller chose.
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

export function pushEndpointOk(v: unknown): v is string {
  return typeof v === 'string' && v.length <= MAX_ENDPOINT && PUSH_ENDPOINT.test(v);
}
