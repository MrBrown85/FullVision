// @ts-check
/* shared/entry-guard.js: what a page shows when its files cannot all run.

   A page that loads its files through one entry module (teacher-mobile/entry.js, written by
   scripts/modules/entry.mjs) runs none of them if one fails to download: the browser fetches the whole import graph
   before it runs any of it. Before the entry, one missing file left the rest running; now the hopping logo would hop
   for good. This file runs while the page is read, right before the entry's tag, and watches three ways it fails:

     - a file does not download (offline before the app was saved, a dropped connection, a server error): the
       browser fires `error` at the entry's tag (a listener here, since the content policy refuses an onerror
       attribute);
     - a file throws as it runs: the entry stops there and never reaches its last line, which marks <html>
       data-fv-entry-ran; DOMContentLoaded comes after the entry either way, so the guard looks then;
     - the files have not all arrived after TIMEOUT_MS.

   Then the loading screen ([data-fv-loading], or one of its own) stops hopping and says FullVision could not open,
   with Try Again (a reload), and one report goes to Sentry. If the files arrive after the timeout after all, the
   screen goes back to the logo and the app opens as usual.

   A classic script, not a module: it must run when the entry cannot. No app file reads it; it reads nothing of
   theirs. Styles: shared/loading-screen.css (.app-loading.is-failed). */
(function () {
  'use strict';
  /* Two minutes: the phone's 4.6 MB, cold, took 32 s on a Fast 3G network (e2e-perf/speed.spec.js,
     PERF_NET=fast3g, Dec 15 2026), and would take about 95 s at Slow 3G's 400 kbit/s. Only a file that hangs gets
     this far: a failed one is caught at once above. */
  const TIMEOUT_MS = 120000;
  const RAN = 'data-fv-entry-ran';
  let settled = false;
  let reported = false;
  let shown = /** @type {{ el: HTMLElement, kids: Node[], role: string | null, own: boolean } | null} */ (null);

  /** @param {EventTarget | null} t */
  function isEntry(t) {
    const el = /** @type {Element | null} */ (t);
    return !!(el && el.tagName === 'SCRIPT' && el.hasAttribute('data-fv-entry'));
  }
  function ran() {
    return document.documentElement.hasAttribute(RAN);
  }

  /** @param {Event} e */
  function onError(e) {
    if (isEntry(e.target)) fail('a file did not download');
  }
  window.addEventListener('error', onError, true);
  document.addEventListener('DOMContentLoaded', function () {
    if (ran()) done();
    else fail('a file stopped as it ran');
  });
  const timer = setTimeout(function () {
    if (!ran()) fail('the files had not all arrived after ' + TIMEOUT_MS / 1000 + ' s', true);
  }, TIMEOUT_MS);

  function stop() {
    settled = true;
    clearTimeout(timer);
    window.removeEventListener('error', onError, true);
  }

  function done() {
    if (settled) return;
    stop();
    // Arrived after the timeout: the logo again, and the app takes over the screen as it always does.
    if (!shown) return;
    const s = shown;
    shown = null;
    if (s.own) return s.el.remove();
    s.el.classList.remove('is-failed');
    if (s.role === null) s.el.removeAttribute('role');
    else s.el.setAttribute('role', s.role);
    s.el.textContent = '';
    s.kids.forEach(function (k) {
      s.el.appendChild(k);
    });
  }

  /**
   * @param {string} why
   * @param {boolean} [mayRecover] a timeout: the files may still come, so it keeps listening
   */
  function fail(why, mayRecover) {
    if (settled) return;
    if (!mayRecover) stop();
    if (!shown) show();
    if (reported) return;
    reported = true;
    report(why);
  }

  /** @param {string} why */
  function report(why) {
    const S = /** @type {any} */ (window).Sentry;
    if (!S || typeof S.captureMessage !== 'function') return;
    const failed = [];
    try {
      const entries = /** @type {any[]} */ (performance.getEntriesByType('resource'));
      for (let i = 0; i < entries.length && failed.length < 3; i++)
        if (entries[i].responseStatus >= 400) failed.push(new URL(entries[i].name).pathname);
    } catch (e) {}
    S.captureMessage(
      'FullVision could not open: ' + why + (failed.length ? ' (' + failed.join(', ') + ')' : ''),
      'error',
    );
  }

  function show() {
    let el = /** @type {HTMLElement | null} */ (document.querySelector('[data-fv-loading]'));
    const own = !el;
    if (!el) {
      el = document.createElement('div');
      el.className = 'app-loading';
      el.setAttribute('data-fv-loading', 'teacher');
      document.body.appendChild(el);
    }
    shown = { el: el, kids: Array.prototype.slice.call(el.childNodes), role: el.getAttribute('role'), own: own };
    el.classList.remove('is-done');
    el.classList.add('is-failed');
    el.setAttribute('role', 'alert');
    el.style.display = '';
    const mark = el.querySelector('.app-loading-mark');
    el.textContent = '';
    if (mark) el.appendChild(mark);
    const title = document.createElement('div');
    title.className = 'app-loading-title';
    title.textContent = 'FullVision Could Not Open';
    const text = document.createElement('div');
    text.className = 'app-loading-message';
    text.textContent = 'Check your internet connection, then try again.';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'app-loading-retry';
    again.textContent = 'Try Again';
    again.addEventListener('click', function () {
      location.reload();
    });
    el.appendChild(title);
    el.appendChild(text);
    el.appendChild(again);
    again.focus();
  }
})();
