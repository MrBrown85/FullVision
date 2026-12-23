// @ts-check
/* The teacher's App Icon Count (docs/plans/badge-push-plan.md): To Grade
   summed over the teacher's classes, on the home-screen icon, and the App
   Icon Count switch in the phone's Settings and the desktop's account menu.

   The number is GraderWork.classWorkCounts(cid).tograde (shared/grader.js)
   added up over every class that is not archived: the count the Dashboard,
   the gradebook's bar and the phone's Grade tab show, so the icon never
   says something the app does not. A class whose data has not loaded on
   this device yet (isClassLoaded, shared/data.js: the teacher's other
   classes load in the background after the first page draws) counts 0 until
   it has, and the number goes up when it lands. In Demo Mode every class is
   on the device.

   When it is worked out: soon() (once things settle) when a class finishes
   loading (shared/data.js initData), when the phone's Grade tab redraws its
   count (teacher-mobile/grade-photos.js syncTabBadge), after the teacher
   taps or types (a grade given, returned or cleared), and once a minute
   while the app is on screen (work sent in by students, or graded on
   another device); and at once when the app goes into the background, the
   moment the icon is what is seen. Only while the switch is on: otherwise
   nothing is counted. Counting reads what is on this device; it asks the
   server nothing.

   The switch is kept on this device under `fv-app-badge`, which sign-out
   wipes with the rest of the fv- keys (shared/supabase.js).

   Push (signed in only; Demo Mode has no server): turned on, this device
   subscribes on the site's worker (AppBadge.pushSubscription) and the
   server is told (save_push_subscription, through the outbox like every
   write: offline it waits, and a failure shows only on the sync dot).
   Turned off, it unsubscribes and the server forgets it
   (delete_push_subscription). Each time the app opens with the switch on
   and the permission given, a missing or changed subscription (the
   browser's pushsubscriptionchange, handled in sw.js) is made and told
   again; `fv-app-badge-sent` remembers the one the server last accepted.
   Sign-out takes the device off before the wipe (signingOut). */
export const AppBadgeTeacher = (function () {
  'use strict';

  var w = window;
  var KEY = 'fv-app-badge';
  var SENT_KEY = 'fv-app-badge-sent'; // the subscription the server last accepted: endpoint and keys
  var SOON_MS = 1500;
  var EVERY_MS = 60000;
  var timer = 0;

  function kept() {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function keep(on: boolean) {
    try {
      if (on) localStorage.setItem(KEY, '1');
      else localStorage.removeItem(KEY);
    } catch (e) {
      /* this page only */
    }
  }

  function on() {
    return !!w.AppBadge && w.AppBadge.canBadge() && w.AppBadge.isOn(kept());
  }

  function demo() {
    return typeof w.isDemoMode === 'function' && !!w.isDemoMode();
  }

  /* To Grade over every class on this device that is not archived and has
     loaded, or null while none has (the app is still starting: the number on
     the icon is left as it was rather than dropped to 0). */
  function toGrade() {
    var GW = w.GraderWork;
    if (!GW || typeof GW.classWorkCounts !== 'function') return null;
    var total = 0;
    var counted = 0;
    // COURSES is a `let` in shared/data.js: a global name, not a property of window.
    Object.keys((typeof COURSES !== 'undefined' && COURSES) || {}).forEach(function (cid) {
      if (typeof w.isCourseArchived === 'function' && w.isCourseArchived(cid)) return;
      if (typeof w.isClassLoaded === 'function' && !w.isClassLoaded(cid)) return;
      counted++;
      total += Number(GW.classWorkCounts(cid).tograde) || 0;
    });
    return counted ? total : null;
  }

  // The number on the icon, now. Switched off, the icon has none.
  function sync() {
    if (timer) clearTimeout(timer);
    timer = 0;
    if (!w.AppBadge) return;
    if (!on()) return w.AppBadge.clear();
    try {
      var n = toGrade();
      if (n != null) w.AppBadge.set(n);
    } catch (e) {
      /* the next change tries again */
    }
  }

  // Worked out once things settle: many changes in a row count once.
  function soon() {
    if (!on()) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(sync, SOON_MS);
  }

  /* ── The switch ─────────────────────────────────────────────── */

  /** The App Icon Count row, or '' where it cannot work. `where` is 'phone' (Settings) or 'desktop' (the account menu).
   * html-safe: fixed markup and AppBadge's own fixed lines, through esc.
   **/
  function row(where: string) {
    if (!w.AppBadge || !w.AppBadge.offered('teacher')) return '';
    var phone = where === 'phone';
    var cls = phone ? 'm-form-row m-set-row m-badge-row' : 'tb-badge-row';
    var said = w.AppBadge.line({ demo: demo(), computer: !phone });
    return (
      '<label class="' +
      cls +
      '"><span class="fv-badge-words"><span>App Icon Count</span></span><input type="checkbox" role="switch" data-app-badge="teacher"' +
      (on() ? ' checked' : '') +
      '></label><p class="fv-badge-line" data-app-badge-line role="status"' +
      (said ? '' : ' hidden') +
      '>' +
      w.esc(said) +
      '</p>'
    );
  }

  /** The row as it now stands: the switch, and the line under it.
   **/
  function redraw(input: HTMLInputElement) {
    input.checked = on();
    var row = input.closest('label');
    var said = (row && row.nextElementSibling) as HTMLElement | null;
    if (!row || !said || !said.hasAttribute('data-app-badge-line')) return;
    var words = w.AppBadge.line({ demo: demo(), computer: !row.classList.contains('m-badge-row') });
    said.textContent = words;
    said.hidden = !words;
  }

  /* ── Push: keeping the server told ─────────────────────────── */

  function remember(k: string, v: string | null) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch (e) {
      /* told again at the next open */
    }
  }
  function sent() {
    try {
      return localStorage.getItem(SENT_KEY);
    } catch (e) {
      return null;
    }
  }

  // Signed in, with the data layer's server calls: Demo Mode and local-only use push nothing.
  function live() {
    return !demo() && typeof w._rpcOrNoop === 'function' && typeof w.getSupabase === 'function' && !!w.getSupabase();
  }

  /* This device subscribed and the server told, when the switch is on and
     the subscription is missing, changed, or not yet accepted. Never rejects. */
  function connect() {
    if (!on() || !live()) return Promise.resolve();
    return w.AppBadge.pushSubscription(true)
      .then(function (sub: PushSubscription | null) {
        var s = w.AppBadge.subscriptionOf(sub);
        var mark = s ? s.endpoint + ' ' + s.p256dh + ' ' + s.auth : '';
        if (!s || sent() === mark) return;
        return _rpcOrNoop(
          'save_push_subscription',
          { p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth },
          { key: 'app-badge-push' },
        ).then(function (res: { data?: unknown; error?: unknown } | null | undefined) {
          var d = (res && res.data) as { ok?: boolean } | null | undefined;
          if (res && !res.error && d && d.ok === true) remember(SENT_KEY, mark);
        });
      })
      .catch(function () {});
  }

  /* This device off push: unsubscribed, and the server told to forget it
     (queued like any write; a phone it never hears about stops on its own,
     the push service answers 410 and the server deletes the row). */
  function disconnect() {
    return w.AppBadge.pushUnsubscribe()
      .then(function (sub: PushSubscription | null) {
        remember(SENT_KEY, null); // only now: until then sign-out has one to end
        var s = w.AppBadge.subscriptionOf(sub);
        if (!s || !live()) return;
        return _rpcOrNoop('delete_push_subscription', { p_endpoint: s.endpoint }, { key: 'app-badge-push' });
      })
      .catch(function () {});
  }

  /* Sign-out (shared/supabase.js), before it waits for the outbox: the icon
     cleared, and this device off push while the session can still say so. */
  function signingOut() {
    if (w.AppBadge) w.AppBadge.clear();
    // Never switched on here: there is no subscription to end, and asking for one can wait on the browser.
    if (demo() || !w.AppBadge || (!kept() && !sent())) return Promise.resolve();
    // Never holds sign-out up for long: a worker that does not answer is left to the push service's 410.
    var late = new Promise(function (done) {
      setTimeout(done, 3000);
    });
    return Promise.race([disconnect(), late]);
  }

  /** On asks the permission (on the tap), counts and subscribes; off clears and unsubscribes. `settled` is called once
   * the switch can be drawn again, before the server is told.
   **/
  function turn(isOn: boolean, settled: () => void) {
    if (!isOn) {
      keep(false);
      w.AppBadge.turnOff();
      settled();
      return disconnect();
    }
    // Asked now, inside the tap: iPhone asks only then.
    return w.AppBadge.turnOn().then(function (said: string) {
      keep(said === 'on');
      if (said === 'on') sync();
      settled();
      return said === 'on' ? connect() : undefined;
    }, settled);
  }

  /** The switch was flipped.
   **/
  function flipped(input: HTMLInputElement) {
    input.disabled = true;
    return turn(input.checked, function () {
      input.disabled = false;
      redraw(input);
    });
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('change', function (e) {
      var t = e.target as HTMLInputElement | null;
      if (t && t.getAttribute && t.getAttribute('data-app-badge') === 'teacher') flipped(t);
    });
    // The teacher's own changes: a grade given, returned or cleared.
    document.addEventListener('pointerup', soon, { passive: true });
    document.addEventListener('keyup', soon, { passive: true });
    // Into the background: the icon is what is seen next.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') sync();
      else soon();
    });
    setInterval(function () {
      if (document.visibilityState !== 'hidden') soon();
    }, EVERY_MS);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', sync);
    // Opened: switched off (or notifications turned off in the phone's Settings), no number is left behind.
    window.addEventListener('pageshow', function () {
      if (on()) {
        soon();
        connect();
      } else if (w.AppBadge) w.AppBadge.clear();
    });
  }

  return {
    soon: soon,
    sync: sync,
    toGrade: toGrade,
    row: row,
    on: on,
    turn: turn,
    flipped: flipped,
    connect: connect,
    signingOut: signingOut,
    KEY: KEY,
    SENT_KEY: SENT_KEY,
  };
})();

window.AppBadgeTeacher = AppBadgeTeacher; // bridge until the classic files that read it import it
