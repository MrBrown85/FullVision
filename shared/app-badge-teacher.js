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
   wipes with the rest of the fv- keys (shared/supabase.js). */
/** @type {any} */ (window).AppBadgeTeacher = (function () {
  'use strict';

  /** @type {any} */
  var w = window;
  var KEY = 'fv-app-badge';
  var SOON_MS = 1500;
  var EVERY_MS = 60000;
  var HINT = 'Shows how much is waiting to grade on your home-screen icon.';
  var timer = 0;

  function kept() {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  /** @param {boolean} on */
  function keep(on) {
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
   * @param {string} where */
  function row(where) {
    if (!w.AppBadge || !w.AppBadge.offered('teacher')) return '';
    var phone = where === 'phone';
    var cls = phone ? 'm-form-row m-set-row m-badge-row' : 'tb-badge-row';
    var said = w.AppBadge.line({ demo: demo(), computer: !phone });
    return (
      '<label class="' +
      cls +
      '"><span class="fv-badge-words"><span>App Icon Count</span><small>' +
      w.esc(HINT) +
      '</small></span><input type="checkbox" role="switch" data-app-badge="teacher"' +
      (on() ? ' checked' : '') +
      '></label><p class="fv-badge-line" data-app-badge-line role="status"' +
      (said ? '' : ' hidden') +
      '>' +
      w.esc(said) +
      '</p>'
    );
  }

  /** The row as it now stands: the switch, and the line under it.
   * @param {HTMLInputElement} input */
  function redraw(input) {
    input.checked = on();
    var row = input.closest('label');
    var said = /** @type {HTMLElement | null} */ (row && row.nextElementSibling);
    if (!row || !said || !said.hasAttribute('data-app-badge-line')) return;
    var words = w.AppBadge.line({ demo: demo(), computer: !row.classList.contains('m-badge-row') });
    said.textContent = words;
    said.hidden = !words;
  }

  /** The switch was flipped: on asks the permission (on the tap) and counts; off clears the icon.
   * @param {HTMLInputElement} input */
  function flipped(input) {
    input.disabled = true;
    var done = function () {
      input.disabled = false;
      redraw(input);
    };
    if (!input.checked) {
      keep(false);
      return w.AppBadge.turnOff('teacher').then(done, done);
    }
    // Asked now, inside the tap: iPhone asks only then.
    return w.AppBadge.turnOn('teacher').then(function (/** @type {string} */ said) {
      keep(said === 'on');
      if (said === 'on') sync();
      done();
    }, done);
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('change', function (e) {
      var t = /** @type {any} */ (e.target);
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
      if (on()) soon();
      else if (w.AppBadge) w.AppBadge.clear();
    });
  }

  return { soon: soon, sync: sync, toGrade: toGrade, row: row, flipped: flipped, KEY: KEY, HINT: HINT };
})();
