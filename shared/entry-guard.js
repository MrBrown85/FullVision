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
     - nothing has finished downloading for STALL_MS while the page is on screen (a file that hangs). A slow
       network that keeps delivering files is not stuck, however long the whole takes.

   Then the loading screen ([data-fv-loading]) stops hopping and says FullVision could not open, with Try Again (a
   reload); after a throw, or on a page with no loading screen, the guard draws one of its own over everything
   (screenToUse). The page behind it goes inert and hears no key. A page with no loading screen of its own links
   shared/loading-screen.css in its head (scripts/modules/entry.mjs writes it), so the screen is styled even when the
   connection has dropped. A failed download and a hang send one report to Sentry, naming the files that failed
   or had not arrived where it can tell; a file that throws is reported once already, by shared/sentry-init.js's
   own error listener, so the guard sends nothing more. If the files arrive after a hang after all, the screen goes
   back to the logo and the app opens as usual.

   The student page's guard tag says data-fv-words="student" (scripts/modules/entry-page.mjs writes it): its
   students get words of their own, and its screen is drawn over the page's first frame, never inside #app, which
   s/student.js draws over. The student page loads no Sentry (docs/plans/student-page-build-plan.md: its data stays
   in Canada), so there it reports nothing.

   On a page with early files (data-fv-early on its tag), it also starts them, the moment it runs (startEarly).

   A classic script, not a module: it must run when the entry cannot. No app file reads it; it reads nothing of
   theirs. Styles: shared/loading-screen.css (.app-loading.is-failed). */
(function () {
  'use strict';
  /* 45 s with nothing arriving. The phone's files arrive one after another all through a load: its biggest,
     shared/calc.js (273 KB), alone takes 45 s only below about 50 kbit/s, and the whole 4.6 MB took 32 s on a
     Fast 3G network (e2e-perf/speed.spec.js, PERF_NET=fast3g, Dec 15 2026). A load slower than that in total, on
     crowded school Wi-Fi, keeps arriving and is left to finish. */
  const STALL_MS = 45000;
  const TICK_MS = 5000;
  const RAN = 'data-fv-entry-ran';
  /* The words: the teacher's, or the student page's (a Grade 8 student's words: nothing about networks or files;
     Colin decides them). `network` for a failed download or a hang, `broke` for a file that threw. */
  const WORDS = {
    teacher: {
      title: 'FullVision Could Not Open',
      network: 'Check your internet connection, then try again.',
      broke: 'Something went wrong while FullVision was opening. Try again.',
    },
    student: {
      title: 'This Page Could Not Open',
      network: 'Try again in a moment. If it still won’t open, ask your teacher.',
      broke: 'Something went wrong. Ask your teacher.',
    },
  };
  const me = /** @type {HTMLScriptElement | null} */ (document.currentScript);
  const KIND = me && me.getAttribute('data-fv-words') === 'student' ? 'student' : 'teacher';
  startEarly(me && me.getAttribute('data-fv-early'));
  const SAY = WORDS[KIND];
  const NETWORK = SAY.network;
  const BROKE = SAY.broke;
  let settled = false;
  let reported = false;
  let shown =
    /** @type {{ el: HTMLElement, kids: Node[], role: string | null, own: boolean, drawn: boolean } | null} */ (null);
  /** @type {string[]} the files whose own tag or preload link fired `error` */
  const failedFiles = [];

  /* The page's early files (the phone's loading line, outbox and session: scripts/modules/entry-page.mjs EARLY) start
     now, from their own short list, and run as soon as they arrive; the entry imports the same files first, and the
     browser runs each module once, so nothing runs twice or out of order (docs/plans/es-modules-plan.md, "Early
     files"). Their failure is not reported here: a file that does not download fails the entry's tag too, and one
     that throws throws again from the entry, which reports it as any throw is reported. */
  /** @param {string | null} early */
  function startEarly(early) {
    if (!early) return;
    try {
      import(new URL(early, document.baseURI).href).catch(function () {});
    } catch (e) {
      // A browser without import() in a classic script: the entry runs them, after every file has arrived.
    }
  }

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
    const el = /** @type {any} */ (e.target);
    if (el && el !== window && (el.tagName === 'SCRIPT' || el.tagName === 'LINK')) {
      const url = el.tagName === 'SCRIPT' ? el.src : /preload/.test(el.rel || '') ? el.href : '';
      if (url && !isEntry(el)) failedFiles.push(url);
    }
    if (isEntry(e.target)) fail(NETWORK, 'a file did not download');
  }
  window.addEventListener('error', onError, true);
  document.addEventListener('DOMContentLoaded', function () {
    if (ran()) done();
    // The throw itself went to window's error listeners: sentry-init.js has reported it.
    else fail(BROKE, null);
  });

  /* Progress: each file that finishes adds a resource timing entry. An observer sees every one (the page's timing
     buffer stops at 250, and the phone loads more than that); without one, the buffer's length will do. */
  let last = Date.now();
  let lastTick = last;
  let seen = 0;
  /** @type {any[]} what the observer has seen finish */
  const arrived = [];
  /** @type {PerformanceObserver | null} */
  let observer = null;
  try {
    observer = new PerformanceObserver(function (list) {
      last = Date.now();
      Array.prototype.push.apply(arrived, list.getEntries());
    });
    observer.observe({ type: 'resource', buffered: true });
  } catch (e) {
    observer = null;
  }
  // Off screen (another app, a locked phone), a browser slows or stops a page's work: the clock starts again on screen.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'hidden') last = Date.now();
  });
  const timer = setInterval(function () {
    const now = Date.now();
    // A tick far later than asked: the page was asleep (an iPhone resuming the app), so that time does not count.
    if (now - lastTick > TICK_MS * 3) last = now;
    lastTick = now;
    if (!observer) {
      const n = resources().length;
      if (n !== seen) last = now;
      seen = n;
    }
    if (document.visibilityState === 'hidden') last = now;
    if (!ran() && now - last >= STALL_MS)
      fail(NETWORK, 'nothing arrived for ' + STALL_MS / 1000 + ' s while it was on screen', true);
  }, TICK_MS);

  function resources() {
    try {
      return /** @type {any[]} */ (performance.getEntriesByType('resource'));
    } catch (e) {
      return [];
    }
  }

  function stop() {
    settled = true;
    clearInterval(timer);
    if (observer) observer.disconnect();
    window.removeEventListener('error', onError, true);
  }

  function done() {
    if (settled) return;
    stop();
    // Arrived after a hang: the logo again, and the app takes over the screen as it always does.
    if (!shown) return;
    const s = shown;
    shown = null;
    wake();
    if (s.own) return s.el.remove();
    s.el.classList.remove('is-failed');
    if (s.drawn) s.el.setAttribute('data-fv-drawn', '');
    if (s.role === null) s.el.removeAttribute('role');
    else s.el.setAttribute('role', s.role);
    s.el.textContent = '';
    s.kids.forEach(function (k) {
      s.el.appendChild(k);
    });
  }

  /**
   * @param {string} hint the sentence under the title
   * @param {string | null} why what went to Sentry; null when it was reported already
   * @param {boolean} [mayRecover] a hang: the files may still come, so it keeps listening
   */
  function fail(hint, why, mayRecover) {
    if (settled) return;
    if (!mayRecover) stop();
    show(hint);
    if (reported || why === null) return;
    reported = true;
    report(why);
  }

  /* The files that failed or had not arrived, as paths: those whose tag or preload link fired `error`, those that
     came back with an error status, and then those the page preloads that never finished (Safari gives no status,
     and a hung file has no entry at all). Three, and how many more. */
  function culprits() {
    const out = /** @type {string[]} */ ([]);
    /** @param {string} url */
    const pathOf = function (url) {
      try {
        return new URL(url, location.href).pathname;
      } catch (e) {
        return '';
      }
    };
    /** @param {string} url */
    const add = function (url) {
      const p = pathOf(url);
      if (p && out.indexOf(p) < 0) out.push(p);
    };
    failedFiles.forEach(add);
    const finished = /** @type {Record<string, boolean>} */ ({});
    resources()
      .concat(arrived)
      .forEach(function (r) {
        if (r.responseStatus >= 400) add(r.name);
        else if (r.responseEnd > 0) finished[pathOf(r.name)] = true;
      });
    if (!out.length) {
      const links = document.querySelectorAll('link[rel="modulepreload"]');
      for (let i = 0; i < links.length; i++) {
        const href = links[i].getAttribute('href');
        if (href && !finished[pathOf(href)]) add(href);
      }
    }
    return out.length > 3 ? out.slice(0, 3).concat('and ' + (out.length - 3) + ' more') : out;
  }

  /** @param {string} why */
  function report(why) {
    const S = /** @type {any} */ (window).Sentry;
    if (!S || typeof S.captureMessage !== 'function') return;
    const files = culprits();
    S.captureMessage(
      'FullVision could not open: ' + why + (files.length ? ' (' + files.join(', ') + ')' : ''),
      'error',
    );
  }

  /* The screen covers the page, so the page goes quiet behind it: every element beside the screen and beside each
     of its ancestors up to <body> inert (no Tab, no tap, out of what a screen reader reads) and its live regions off,
     so nothing drawn under it after a throw (s/student.js draws into #app at DOMContentLoaded; the desktop's
     skip link) is reached or read out. One added beside them later is made inert too. This holds for the guard's own
     screen and for a page's loading screen it reuses (the desktop's and the phone's #app-loading). Put back if the
     files arrive after a hang. */
  /** @type {{ el: Element, inert: boolean, live: string | null }[]} */
  const hushed = [];
  /** @type {MutationObserver | null} */
  let added = null;
  /** @param {Element} keep */
  function hush(keep) {
    /** @type {Element[]} keep and its ancestors below <body> */
    const path = [];
    for (let n = /** @type {Element | null} */ (keep); n && n !== document.body; n = n.parentElement) path.push(n);
    /** @param {Element} c */
    const quiet = function (c) {
      if (path.indexOf(c) >= 0 || c.tagName === 'SCRIPT' || c.tagName === 'NOSCRIPT') return;
      hushed.push({ el: c, inert: !c.hasAttribute('inert'), live: null });
      c.setAttribute('inert', '');
      const lives = [c].concat(Array.prototype.slice.call(c.querySelectorAll('[aria-live]')));
      lives.forEach(function (l) {
        const live = l.getAttribute('aria-live');
        if (live === null || live === 'off') return;
        hushed.push({ el: l, inert: false, live: live });
        l.setAttribute('aria-live', 'off');
      });
    };
    const parents = path.map(function (n) {
      return /** @type {Element} */ (n.parentElement);
    });
    parents.forEach(function (p) {
      Array.prototype.slice.call(p.children).forEach(quiet);
    });
    try {
      added = new MutationObserver(function (list) {
        list.forEach(function (m) {
          Array.prototype.forEach.call(m.addedNodes, function (/** @type {Node} */ n) {
            if (n.nodeType === 1) quiet(/** @type {Element} */ (n));
          });
        });
      });
      const obs = added;
      parents.forEach(function (p) {
        obs.observe(p, { childList: true });
      });
    } catch (e) {
      added = null;
    }
    window.addEventListener('keydown', keysOff, true);
    window.addEventListener('keyup', keysOff, true);
  }
  /* A key pressed on the screen reaches no app shortcut (the desktop's `?` opens Keyboard Shortcuts from a listener
     on document): it stops here, first of all, and does what it does by default (Tab moves, Enter and Space press
     Try Again). The guard's listener on window, in the capture phase, is the first any key meets: the guard runs
     before every app file. */
  /** @param {KeyboardEvent} e */
  function keysOff(e) {
    e.stopImmediatePropagation();
  }
  function wake() {
    if (added) added.disconnect();
    added = null;
    window.removeEventListener('keydown', keysOff, true);
    window.removeEventListener('keyup', keysOff, true);
    hushed.splice(0).forEach(function (h) {
      if (h.inert) h.el.removeAttribute('inert');
      if (h.live !== null) h.el.setAttribute('aria-live', h.live);
    });
  }

  /* The screen as it was, to put back if the files arrive after a hang. The page's own first frame carries
     data-fv-drawn until shared/loading-screen.js fills it; that file, an early one, may run after this screen is up
     (the entry failed while the early list was still arriving), and must not fill it over the screen. */
  /**
   * @param {HTMLElement} el
   * @param {boolean} own
   */
  function remember(el, own) {
    const was = {
      el: el,
      kids: Array.prototype.slice.call(el.childNodes),
      role: el.getAttribute('role'),
      own: own,
      drawn: el.hasAttribute('data-fv-drawn'),
    };
    el.removeAttribute('data-fv-drawn');
    return was;
  }

  /* The page's loading screen, or one of its own when the page's cannot be trusted to stay: on the student page its
     first frame is inside #app, which s/student.js may draw over; and after a throw the files before the one that
     threw have run, and may still be at work (the desktop's router, booted before a later file threw, fades
     #app-loading out and removes it once the app has drawn). After a failed download or a hang no app file has run
     but the early ones, which leave the screen to the guard (remember). */
  /**
   * @param {boolean} threw
   * @returns {{ el: HTMLElement, own: boolean }}
   */
  function screenToUse(threw) {
    const found =
      KIND === 'student' || threw
        ? null
        : /** @type {HTMLElement | null} */ (document.querySelector('[data-fv-loading]:not(.is-done)'));
    if (found) return { el: found, own: false };
    const el = document.createElement('div');
    el.className = 'app-loading';
    el.setAttribute('data-fv-loading', KIND);
    // The page's logo, standing still, when it drew one (the student page's first frame).
    const logo = document.querySelector('.app-loading-mark');
    if (logo) el.appendChild(logo.cloneNode(true));
    document.body.appendChild(el);
    return { el: el, own: true };
  }

  /** @param {string} hint */
  function show(hint) {
    if (shown) {
      const text = shown.el.querySelector('.app-loading-message');
      if (text) text.textContent = hint;
      return;
    }
    const found = screenToUse(hint === BROKE);
    const el = found.el;
    const own = found.own;
    hush(el);
    shown = remember(el, own);
    el.classList.remove('is-done');
    el.classList.add('is-failed');
    el.setAttribute('role', 'alert');
    el.style.display = '';
    const mark = el.querySelector('.app-loading-mark');
    el.textContent = '';
    if (mark) el.appendChild(mark);
    const title = document.createElement('div');
    title.className = 'app-loading-title';
    title.textContent = SAY.title;
    const text = document.createElement('div');
    text.className = 'app-loading-message';
    text.textContent = hint;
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
