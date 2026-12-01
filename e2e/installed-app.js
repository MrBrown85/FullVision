/* The installed home-screen app, for the App Icon Count's browser tests
   (docs/plans/badge-push-plan.md): what a page sees there and nowhere else.
   Playwright opens pages in a browser tab, where display-mode is "browser",
   so this init script makes matchMedia say standalone, starts the
   notifications permission at `permission`, answers the question with
   `answer` once asked, and records what the page
   puts on the icon in window.__icon. Where the browser has no Notification
   or PushManager (Playwright's WebKit), stand-ins are put in their place. */
export function installedApp({ answer = 'granted', standalone = true, permission: start = 'default' } = {}) {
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
