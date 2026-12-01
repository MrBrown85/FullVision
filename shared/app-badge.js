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

   A teacher's number changes while the app is closed through push, which
   needs the server (the plan's PR 2). Until then the switch asks the
   permission and the open app sets the number. subscribePush and
   unsubscribePush are where PR 3 subscribes the teacher's device and takes
   it off again. A student's number is never pushed (Colin, Nov 30: a
   student's sign-in ends at midnight, and push is not tied to the card):
   it is set each time they open their page, and their switch only asks the
   permission the icon's number needs. */
/** @type {any} */ (window).AppBadge = (function () {
  'use strict';

  /** @returns {any} the browser's navigator, read each time */
  function nav() {
    return typeof navigator !== 'undefined' ? navigator : {};
  }

  // What the switch says when the phone has notifications off for FullVision.
  var DENIED = "Notifications are off for FullVision in your phone's Settings.";
  // The same on a computer, where the browser holds the setting.
  var DENIED_COMPUTER = "Notifications are off for FullVision in your browser's settings.";
  // Demo Mode has no server, so nothing can reach the icon while the app is closed.
  var DEMO = 'Updates while FullVision is closed need a signed-in account.';

  /** @type {number | null} the number this page last put on the icon */
  var shown = null;

  function canBadge() {
    return typeof nav().setAppBadge === 'function' && typeof nav().clearAppBadge === 'function';
  }

  /** @returns {string} 'granted', 'denied', 'default', or '' where there are no notifications */
  function permission() {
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
  /** @param {string} app */
  function offered(app) {
    if (typeof window === 'undefined' || !('Notification' in window) || !canBadge()) return false;
    if (app === 'teacher' && (!('PushManager' in window) || !nav().serviceWorker)) return false;
    return standalone();
  }

  /** On: the person turned it on (`kept`, the app's own record) and notifications are allowed.
   * @param {boolean} kept */
  function isOn(kept) {
    return !!kept && permission() === 'granted';
  }

  /** @param {any} p */
  function quietly(p) {
    if (p && typeof p.catch === 'function') {
      p.catch(function () {
        shown = null;
      });
    }
  }

  /** The number on the icon; 0 clears it. Nothing where it cannot show.
   * @param {number} n */
  function set(n) {
    if (!canBadge() || permission() !== 'granted') return;
    var count = Math.max(0, Math.floor(Number(n) || 0));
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

  /* PR 3 (docs/plans/badge-push-plan.md): subscribe the teacher's device
     to the server's pushes, and take it off again. Until then nothing is
     sent anywhere. Never called for a student. */
  function subscribePush() {
    return Promise.resolve();
  }
  function unsubscribePush() {
    return Promise.resolve();
  }

  /** The tap that turns it on: asks for the permission, then (a teacher's) subscribes.
   * A promise of 'on', 'denied' (the person or the phone said no) or 'off' (closed without an answer).
   * @param {string} app */
  function turnOn(app) {
    var ask;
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
        var now = String(answer || permission());
        if (now === 'denied') return 'denied';
        if (now !== 'granted') return 'off';
        return (app === 'teacher' ? api.subscribePush() : Promise.resolve()).then(
          function () {
            return 'on';
          },
          function () {
            return 'on';
          },
        );
      });
  }

  /** The tap that turns it off: the number goes, and a teacher's device is taken off the server's list (PR 3).
   * @param {string} app */
  function turnOff(app) {
    clear();
    if (app !== 'teacher') return Promise.resolve();
    return api.unsubscribePush().catch(function () {});
  }

  /** The line under the switch, or '': why it is off when notifications are, or Demo Mode's limit.
   * @param {{ demo?: boolean, computer?: boolean }} o */
  function line(o) {
    if (permission() === 'denied') return o && o.computer ? DENIED_COMPUTER : DENIED;
    return o && o.demo ? DEMO : '';
  }

  var api = {
    offered: offered,
    canBadge: canBadge,
    permission: permission,
    isOn: isOn,
    set: set,
    clear: clear,
    turnOn: turnOn,
    turnOff: turnOff,
    line: line,
    subscribePush: subscribePush,
    unsubscribePush: unsubscribePush,
    DENIED: DENIED,
    DEMO: DEMO,
  };
  return api;
})();
