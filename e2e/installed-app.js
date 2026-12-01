/* The installed home-screen app, for the App Icon Count's browser tests
   (docs/plans/badge-push-plan.md): what a page sees there and nowhere else.
   Playwright opens pages in a browser tab, where display-mode is "browser",
   so this init script makes matchMedia say standalone, starts the
   notifications permission at `permission`, answers the question with
   `answer` once asked, and records what the page
   puts on the icon in window.__icon. Where the browser has no Notification
   or PushManager (Playwright's WebKit), stand-ins are put in their place.
   With `push`, the site's worker's pushManager is a stand-in too (a
   headless browser has no push service): window.__push records each
   subscribe and unsubscribe, and window.__pushSeen (a binding a spec may
   expose, which outlives a page) hears each unsubscribe. */
export function installedApp({
  answer = 'granted',
  standalone = true,
  permission: start = 'default',
  push = false,
} = {}) {
  const w = window;
  w.__icon = [];
  w.__asked = 0;
  if (standalone) {
    const real = w.matchMedia.bind(w);
    w.matchMedia = q =>
      q === '(display-mode: standalone)'
        ? {
            matches: true,
            media: q,
            onchange: null,
            addEventListener() {},
            removeEventListener() {},
            addListener() {},
            removeListener() {},
            dispatchEvent: () => false,
          }
        : real(q);
  }
  let permission = start;
  if (!w.Notification) w.Notification = function Notification() {};
  Object.defineProperty(w.Notification, 'permission', { configurable: true, get: () => permission });
  w.Notification.requestPermission = () => {
    w.__asked++;
    permission = answer;
    return Promise.resolve(permission);
  };
  if (!w.PushManager) w.PushManager = function PushManager() {};
  if (push && navigator.serviceWorker) {
    w.__push = { made: [], unsubscribed: [], current: null };
    const pushManager = {
      getSubscription: () => Promise.resolve(w.__push.current),
      subscribe: opts => {
        const endpoint = 'https://fcm.googleapis.com/fcm/send/e2e-' + (w.__push.made.length + 1);
        w.__push.made.push({
          userVisibleOnly: opts.userVisibleOnly,
          key: Array.from(new Uint8Array(opts.applicationServerKey)),
        });
        w.__push.current = {
          endpoint,
          options: { applicationServerKey: opts.applicationServerKey },
          toJSON: () => ({ endpoint, keys: { p256dh: 'P'.repeat(87), auth: 'A'.repeat(22) } }),
          unsubscribe: () => {
            w.__push.unsubscribed.push(endpoint);
            if (w.__pushSeen) w.__pushSeen('unsubscribe ' + endpoint);
            w.__push.current = null;
            return Promise.resolve(true);
          },
        };
        return Promise.resolve(w.__push.current);
      },
    };
    Object.defineProperty(navigator.serviceWorker, 'ready', {
      configurable: true,
      get: () => Promise.resolve({ pushManager }),
    });
  }
  navigator.setAppBadge = n => {
    w.__icon.push(n);
    return Promise.resolve();
  };
  navigator.clearAppBadge = () => {
    w.__icon.push('clear');
    return Promise.resolve();
  };
}

// The last thing put on the icon: a number, 'clear', or undefined.
export const lastOnIcon = page => page.evaluate(() => window.__icon[window.__icon.length - 1]);

// Every font a wide one, as GitHub's runners and school laptops have (docs/testing.md).
export const WIDE_FONT =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
