// @ts-check
/* The App Icon Count (docs/plans/badge-push-plan.md; DECISIONS, "The App
   Icon Count"): the number on FullVision's home-screen icon, and the switch
   that turns it on.

   The teacher's number is To Grade over their classes
   (shared/app-badge-teacher.js); a student's is everything new for them
   (s/icon-count.js). This file is the part both share: putting the number
   on the icon, and the switch's states.

   The icon carries a number only after the person turned the switch on and
   allowed notifications: iPhone ties the icon's number to that permission
   and asks only after a tap, in the installed home-screen app. Nothing here
   asks on its own. Where the browser has no badge, or notifications are not
   allowed, set() does nothing; nothing here throws.

   A teacher's number also changes while the app is closed, through push:
   pushSubscription and pushUnsubscribe here are the browser's part (a
   subscription on the site's worker, sw.js, to the server's key below);
   shared/app-badge-teacher.js keeps the server told
   (save_push_subscription, delete_push_subscription), and the server's
   badge-push sends. A student's number is never pushed (Colin, Nov 30:
   push is for teachers, and it is not tied to the card):
   it is set each time they open their page, and their switch only asks the
   permission the icon's number needs. */
export const AppBadge = (function () {
  'use strict';

  /** The navigator, with the badge calls some browsers have. */
  type BadgeNavigator = Navigator & {
    standalone?: boolean;
    setAppBadge?(n: number): Promise<void>;
    clearAppBadge?(): Promise<void>;
  };

  /** @returns the browser's navigator, read each time */
  function nav(): BadgeNavigator {
    return typeof navigator !== 'undefined' ? navigator : ({} as BadgeNavigator);
  }

  // What the switch says when the phone has notifications off for FullVision.
  const DENIED = "Notifications are off for FullVision in your phone's Settings.";
  // The same on a computer, where the browser holds the setting.
  const DENIED_COMPUTER = "Notifications are off for FullVision in your browser's settings.";
  // Demo Mode has no server, so nothing can reach the icon while the app is closed.
  const DEMO = 'Updates while FullVision is closed need a signed-in account.';
  /* The server's public VAPID key (badge-push signs every push with its
     private half, a function secret). Public by design: a subscription
     made with it takes pushes only from that sender. */
  const VAPID_PUBLIC_KEY = 'BBHgWzqUfZMoJMFL9lKg9bTVrspS8SncyWIodzJzBJvnknKnbVhJIuAea3t6HtX-W8Bwrd1aTGNBu2DzRoAEgOI';
  const WORKER_WAIT_MS = 10000; // how long to wait for the site's worker to be running

  let shown: number | null = null;

  function canBadge() {
    return typeof nav().setAppBadge === 'function' && typeof nav().clearAppBadge === 'function';
  }

  /** @returns 'granted', 'denied', 'default', or '' where there are no notifications */
  function permission(): string {
    try {
      return typeof Notification !== 'undefined' ? String(Notification.permission) : '';
    } catch (e) {
      return '';
    }
  }

  function standalone() {
    if (nav().standalone === true) return true;
    try {
      return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
    } catch (e) {
      return false;
    }
  }

  /* The switch is drawn only where it can work: the installed home-screen
     app, in a browser with notifications and the icon's number, and for
     the teacher's (`app` 'teacher', which PR 3 subscribes) push too. */
  function offered(app: string) {
    if (typeof window === 'undefined' || !('Notification' in window) || !canBadge()) return false;
    if (app === 'teacher' && (!('PushManager' in window) || !nav().serviceWorker)) return false;
    return standalone();
  }

  /** On: the person turned it on (`kept`, the app's own record) and notifications are allowed.
   **/
  function isOn(kept: boolean) {
    return !!kept && permission() === 'granted';
  }

  function quietly(p: Promise<void> | undefined) {
    if (p && typeof p.catch === 'function') {
      p.catch(function () {
        shown = null;
      });
    }
  }

  /** The number on the icon; 0 clears it. Nothing where it cannot show.
   **/
  function set(n: number) {
    if (!canBadge() || permission() !== 'granted') return;
    const count = Math.max(0, Math.floor(Number(n) || 0));
    if (count === shown) return;
    shown = count;
    try {
      quietly(count ? nav().setAppBadge(count) : nav().clearAppBadge());
    } catch (e) {
      shown = null;
    }
  }

  // No number on the icon (the switch turned off, signed out).
  function clear() {
    if (!canBadge() || shown === 0) return;
    shown = 0;
    try {
      quietly(nav().clearAppBadge());
    } catch (e) {
      shown = null;
    }
  }

  /* ── Push: the browser's part ───────────────────────────────── */

  /** The base64url key as the bytes pushManager.subscribe takes.
   **/
  function keyBytes(text: string) {
    const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  // The site's worker (sw.js) once it is running, or null: none here, or not within WORKER_WAIT_MS.
  function worker(): Promise<ServiceWorkerRegistration | null> {
    const sw = nav().serviceWorker;
    if (!sw || !sw.ready || !('PushManager' in window)) return Promise.resolve(null);
    const late = new Promise<null>(function (done) {
      setTimeout(function () {
        done(null);
      }, WORKER_WAIT_MS);
    });
    return Promise.race([sw.ready, late]).then(
      function (reg): ServiceWorkerRegistration | null {
        return reg && reg.pushManager ? reg : null;
      },
      function () {
        return null;
      },
    );
  }

  /** This device's push subscription, or null. `make`: subscribe when there is none (the permission given).
   * One made with another key is replaced. Never rejects.
   **/
  function pushSubscription(make: boolean) {
    return worker()
      .then(function (reg) {
        if (!reg) return null;
        return reg.pushManager.getSubscription().then(function (sub) {
          if (sub && !otherKey(sub)) return sub;
          if (!make) return sub || null;
          const gone = sub ? sub.unsubscribe() : Promise.resolve();
          return gone.then(function () {
            return reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: keyBytes(VAPID_PUBLIC_KEY),
            });
          });
        });
      })
      .catch(function () {
        return null;
      });
  }

  /** A subscription made with a key that is not the server's (an old one).
   **/
  function otherKey(sub: PushSubscription | null) {
    const k = sub && sub.options && sub.options.applicationServerKey;
    if (!k) return false;
    const have = new Uint8Array(k);
    const want = keyBytes(VAPID_PUBLIC_KEY);
    if (have.length !== want.length) return true;
    for (let i = 0; i < want.length; i++) if (have[i] !== want[i]) return true;
    return false;
  }

  // Takes this device off push. A promise of the subscription it had (to tell the server), or null. Never rejects.
  function pushUnsubscribe() {
    return pushSubscription(false).then(function (sub) {
      if (!sub) return null;
      return Promise.resolve(sub.unsubscribe()).then(
        function () {
          return sub;
        },
        function () {
          return sub;
        },
      );
    });
  }

  /** What the server keeps of a subscription: { endpoint, p256dh, auth }, or null.
   **/
  function subscriptionOf(sub: PushSubscription | null) {
    const j = sub && typeof sub.toJSON === 'function' ? sub.toJSON() : null;
    const keys = (j && j.keys) || {};
    if (!j || typeof j.endpoint !== 'string' || !keys.p256dh || !keys.auth) return null;
    return { endpoint: j.endpoint, p256dh: String(keys.p256dh), auth: String(keys.auth) };
  }

  /** The tap that turns it on: asks for the permission (shared/app-badge-teacher.js then subscribes a teacher's).
   * A promise of 'on', 'denied' (the person or the phone said no) or 'off' (closed without an answer). */
  function turnOn() {
    let ask;
    try {
      ask = permission() ? Notification.requestPermission() : null;
    } catch (e) {
      ask = null;
    }
    return Promise.resolve(ask)
      .catch(function () {
        return permission();
      })
      .then(function (answer) {
        const now = String(answer || permission());
        if (now === 'denied') return 'denied';
        return now === 'granted' ? 'on' : 'off';
      });
  }

  // The tap that turns it off: the number goes (shared/app-badge-teacher.js takes a teacher's device off push).
  function turnOff() {
    clear();
    return Promise.resolve();
  }

  /** The line under the switch, or '': why it is off when notifications are, or Demo Mode's limit.
   **/
  function line(o: { demo?: boolean; computer?: boolean }) {
    if (permission() === 'denied') return o && o.computer ? DENIED_COMPUTER : DENIED;
    return o && o.demo ? DEMO : '';
  }

  const api = {
    offered: offered,
    canBadge: canBadge,
    permission: permission,
    isOn: isOn,
    set: set,
    clear: clear,
    turnOn: turnOn,
    turnOff: turnOff,
    line: line,
    pushSubscription: pushSubscription,
    pushUnsubscribe: pushUnsubscribe,
    subscriptionOf: subscriptionOf,
    VAPID_PUBLIC_KEY: VAPID_PUBLIC_KEY,
    DENIED: DENIED,
    DEMO: DEMO,
  };
  return api;
})();

window.AppBadge = AppBadge; // bridge until the classic files that read it import it
