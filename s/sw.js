// @ts-check
// The student page's service worker (docs/plans/badge-push-plan.md, PR 1):
// the App Icon Count's pushes and the tap on their notification, nothing
// else. It keeps no saved copies and answers no requests, so the student
// page loads from the network exactly as before (it is not an offline
// page). Registered by s/index.html, in the installed home-screen app only,
// with the scope /s/, so it never touches the teacher's pages.
//
// The pushes here are a student's: "3 new". A tap opens the student page.
const PUSH_KIND = 'student';
const PUSH_START = '/s/';

// ── The App Icon Count: push (docs/plans/badge-push-plan.md) ──
// The same in sw.js and s/sw.js (tests/sw-push.test.js holds them so); only
// PUSH_KIND and PUSH_START above it differ.
//
// A push carries { count, kind } and nothing else: no name, class or title.
// Every push shows a notification, whatever it carries: iPhone ends a
// subscription after three pushes that show nothing, so no branch here may
// skip showNotification. Each has the same tag, so the phone holds one at a
// time, the newest. Then the icon takes the number, and 0 clears it.
/** @type {any} */
const pushScope = self;

/** @param {any} event */
function pushOf(event) {
  try {
    const data = event.data ? event.data.json() : null;
    const n = data ? data.count : null;
    const kind = data && (data.kind === 'teacher' || data.kind === 'student') ? data.kind : PUSH_KIND;
    // Only a whole number from 0 up is a count: null, words or a missing count are none.
    return { count: Number.isInteger(n) && n >= 0 ? n : null, kind };
  } catch {
    return { count: null, kind: PUSH_KIND };
  }
}

/** @param {{ count: number | null, kind: string }} push */
function pushBody(push) {
  if (push.count === null) return '';
  return push.kind === 'student' ? push.count + ' new' : push.count + ' to grade';
}

/** @param {{ count: number | null, kind: string }} push */
async function showPush(push) {
  const shown = pushScope.registration.showNotification('FullVision', {
    body: pushBody(push),
    tag: 'fv-count',
    icon: '/assets/icons/icon-192.png',
    badge: '/assets/icons/icon-192.png',
    data: { url: PUSH_START },
  });
  try {
    const nav = pushScope.navigator;
    if (push.count !== null && nav && typeof nav.setAppBadge === 'function') {
      await (push.count > 0 ? nav.setAppBadge(push.count) : nav.clearAppBadge());
    }
  } catch {
    // The icon keeps its number; the notification still shows.
  }
  await shown;
}

pushScope.addEventListener('push', (/** @type {any} */ event) => {
  event.waitUntil(showPush(pushOf(event)));
});

// A tap on the notification brings the app forward, or opens it at its start.
async function openFromPush() {
  const open = await pushScope.clients.matchAll({ type: 'window' });
  const app = open.find((/** @type {any} */ client) => typeof client.focus === 'function');
  if (app) return app.focus();
  return pushScope.clients.openWindow(PUSH_START);
}

pushScope.addEventListener('notificationclick', (/** @type {any} */ event) => {
  event.notification.close();
  event.waitUntil(openFromPush());
});
// ── End of the App Icon Count ──
