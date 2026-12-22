// @ts-check
/* ── shared/sentry-init.js — error reporting bootstrap ─────────
 *
 * Loads Sentry's SDK from this site (vendor/sentry/README.md) the
 * first time there is something to report, and initializes it.
 * Captures uncaught errors and unhandled promise rejections.
 *
 * To enable: paste your Sentry DSN into SENTRY_DSN below. The DSN
 * is a public key by design (Sentry's threat model assumes it ships
 * to clients), so committing it is fine.
 *
 * Skipped on localhost and 127.* to avoid drowning the project in
 * dev-mode noise. Flip ENABLE_ON_LOCALHOST to true when actively
 * testing the Sentry pipeline. */

(function () {
  /* The first script on the teacher pages, so it runs before their files arrive: the browser's record of what
     arrived keeps 250 entries by default, and the desktop fetches about 550 at once. shared/entry-guard.js reads
     that record to name the files a load that hung never got. */
  try {
    performance.setResourceTimingBufferSize(2000);
  } catch (e) {
    // An old browser without it: the guard then names fewer files.
  }
  var SENTRY_DSN = 'https://9f39b499781faa1a39607f208edb2cb8@o4511109636685824.ingest.de.sentry.io/4511300618747984';
  var ENABLE_ON_LOCALHOST = false;

  if (!SENTRY_DSN) return;
  if (!ENABLE_ON_LOCALHOST && /^(localhost|127\.)/.test(location.hostname)) return;

  /* As Sentry's loader script did (lazy, its setting for this key), the SDK
     is fetched only when there is something to send: until then each error,
     rejected promise and capture call waits here, and once the SDK has
     started they go to it in order. The SDK adds itself to window.Sentry,
     so code holding this object gets the real calls. */
  /** By name: a Sentry call, or the window handler the SDK sets for an event.
      @type {{ name: string, args: ArrayLike<unknown> }[]} */
  const waiting = [];
  let asked = false;
  // The first errors are the ones that matter; a burst while the file loads
  // must not grow the list without bound.
  const MAX_WAITING = 20;
  /** @param {string} name @param {ArrayLike<unknown>} args */
  function wait(name, args) {
    if (waiting.length < MAX_WAITING) waiting.push({ name: name, args: args });
    if (asked) return;
    asked = true;
    const sdk = document.createElement('script');
    sdk.src = '/vendor/sentry/bundle.min.js';
    sdk.onload = start;
    // Blocked (a content blocker) or offline: give up once, quietly. Nothing is
    // retried, and later errors are dropped instead of piling up.
    sdk.onerror = function () {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      waiting.length = 0;
      window.Sentry.captureMessage = window.Sentry.captureException = function () {};
      console.warn('Error reporting is unavailable: the Sentry file did not load.');
    };
    (document.head || document.documentElement).appendChild(sdk);
  }
  /** @param {Event} e */
  function onError(e) {
    wait('onerror', [e]);
  }
  /** @param {Event} e */
  function onRejection(e) {
    wait('onunhandledrejection', [e]);
  }
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  window.Sentry = {
    captureMessage: function () {
      wait('captureMessage', arguments);
    },
    captureException: function () {
      wait('captureException', arguments);
    },
  };

  function start() {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    init();
    // An error goes through the handler the SDK has just set, as the loader replayed it.
    waiting.splice(0).forEach(function (item) {
      // One that throws is skipped; the rest still go.
      try {
        const to = /^on/.test(item.name) ? /** @type {any} */ (window) : Sentry;
        if (typeof to[item.name] === 'function') to[item.name].apply(to, item.args);
      } catch (e) {}
    });
  }

  function init() {
    var releaseMeta = document.querySelector('meta[name="sentry-release"]');
    Sentry.init({
      dsn: SENTRY_DSN,
      release:
        releaseMeta && /** @type {HTMLMetaElement} */ (releaseMeta).content
          ? /** @type {HTMLMetaElement} */ (releaseMeta).content
          : undefined,
      environment:
        location.hostname === 'fullvision.ca' || location.hostname === 'www.fullvision.ca'
          ? 'production'
          : location.hostname === 'app.fullvision.ca'
            ? 'new-app' // the rebuild, at its own address (docs/plans/new-app-address.md)
            : /\.netlify\.app$/.test(location.hostname)
              ? 'preview'
              : 'development',
      tracesSampleRate: 0,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
      sendDefaultPii: false,
      // No screenshot of the page with an error: it could show a photo of
      // student work (S8-F2).
      attachScreenshot: false,
      // Chrome's warning that a layout took more than one frame to settle.
      // Nothing breaks and nobody sees it, but it reached Sentry as an error
      // (FULLVISION-5, Dec 2, 2026).
      ignoreErrors: [/ResizeObserver loop/],
      beforeBreadcrumb: scrubBreadcrumb,
      beforeSend: scrubEvent,
    });
  }

  /* Reports go to Sentry's EU region, and student data must stay in Canada,
     so nothing personal may ride along. tests/sentry-scrub.test.js feeds
     these functions every kind of student and teacher data and checks none
     comes out. */
  var EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  var UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
  var JWT_RE = /\beyJ[\w-]*\.[\w-]+(?:\.[\w-]+)?/g;
  var SECRET_RE = /\b(\w*(?:token|code|key|secret|pass)\w*)=[^&\s]+/gi;
  // Slip codes: three and three from the slip alphabet (K7P-3QX).
  var SLIP_RE = /\b[A-HJKMNP-RT-Z2-46-9]{3}-[A-HJKMNP-RT-Z2-46-9]{3}\b/g;
  // Card codes: four and four (K7M4-QX2P). No code is ever put in a message;
  // this is a backstop.
  var CARD_RE = /\b[A-HJKMNP-RT-Z2-46-9]{4}-[A-HJKMNP-RT-Z2-46-9]{4}\b/g;
  var DATE_RE = /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/g;
  // Long letter-and-digit runs are tokens; six or more digits, a student
  // number (five-digit Postgres error codes such as 23505 stay).
  var TOKEN_RE = /\b(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{24,}\b/g;
  var NUMBER_RE = /\b\d{6,}\b/g;
  var URL_RE = /\b(?:https?|wss?):\/\/[^\s"'<>()]+/gi;
  /* An image never goes to Sentry (S8-F2): a photo of student work can show
     a name, a face, a hand. A data: address carries the whole file in it;
     a long run of base64 is a file's bytes written out. Both go before
     anything else is looked at. */
  var DATA_URL_RE = /\bdata:[^\s"'<>()]*/gi;
  var BASE64_RE = /[A-Za-z0-9+/]{120,}={0,2}/g;

  /** @param {string} text */
  function dropImages(text) {
    return text.replace(DATA_URL_RE, '[data]').replace(BASE64_RE, '[data]');
  }

  /* Ids, emails, tokens, slip codes, dates and student numbers, wherever
     they appear. */
  /** @template T @param {T} text @returns {T | string} */
  function mask(text) {
    if (typeof text !== 'string') return text;
    return dropImages(text)
      .replace(EMAIL_RE, '[email]')
      .replace(JWT_RE, '[token]')
      .replace(SECRET_RE, '$1=[value]')
      .replace(UUID_RE, '[id]')
      .replace(CARD_RE, '[code]')
      .replace(SLIP_RE, '[code]')
      .replace(DATE_RE, '[date]')
      .replace(TOKEN_RE, '[token]')
      .replace(NUMBER_RE, '[number]');
  }

  // A quoted word that reads like code (a property, column or constraint
  // name) stays; anything else quoted could be a value someone typed.
  /** @param {string} q @param {string} inner */
  function quoted(q, inner) {
    return /^[a-z_$][\w$]*$/.test(inner) ? q + inner + q : q + '[value]' + q;
  }

  /* An error message or a breadcrumb's text. Engine and Postgres messages
     quote the value that failed (invalid input syntax for type date:
     "2012-04-17", Unexpected token 'M', "Maya" is not valid JSON, Key
     (email)=(…)), and a rejected plain value is printed whole. */
  /** @template T @param {T} text @returns {T | string} */
  function scrubText(text) {
    if (typeof text !== 'string') return text;
    return mask(
      dropImages(text)
        .replace(URL_RE, scrubUrl)
        .replace(/^(Non-Error (?:promise rejection|exception) captured with value: )[\s\S]*$/, '$1[value]')
        .replace(
          /(captured as [a-z ]*with keys: )([\s\S]*)$/,
          function (m, /** @type {string} */ lead, /** @type {string} */ keys) {
            return (
              lead +
              keys
                .split(/,\s*/)
                .map(function (/** @type {string} */ k) {
                  return /^[a-z_$][\w$]*$/.test(k) ? k : '[key]';
                })
                .join(', ')
            );
          },
        )
        .replace(/(, )[\s\S]*( is not valid JSON)/, '$1"[value]"$2')
        .replace(/\)=\([^)]*\)/g, ')=([value])')
        .replace(/(Failing row contains )\([\s\S]*\)/, '$1([value])')
        .replace(/: "[^"]*"/g, ': "[value]"')
        .replace(/"([^"]*)"/g, function (m, /** @type {string} */ inner) {
          return quoted('"', inner);
        })
        .replace(/(^|[^\w])'([^']*)'(?!\w)/g, function (m, /** @type {string} */ lead, /** @type {string} */ inner) {
          return lead + quoted("'", inner);
        }),
    );
  }

  /* A URL keeps its address and path only. The query and the #fragment hold
     student and class ids (/student?id=…&course=…), Supabase filters
     (?id=eq.…), sign-in tokens (#access_token=…) and slip codes (/s/#…). */
  /** @template T @param {T} url @returns {T | string} */
  function scrubUrl(url) {
    if (typeof url !== 'string') return url;
    return mask(url.split(/[?#]/)[0]);
  }

  /* A click or key press is recorded as the element's CSS path. Sentry adds
     the element's id and its aria-label, title, name and alt, and those
     carry student names ("Remove Maya Okafor" on an observation's student
     chip). Keep the tag and classes only. */
  /** @template T @param {T} sel @returns {T | string} */
  function scrubSelector(sel) {
    if (typeof sel !== 'string') return sel;
    return scrubUrl(sel.replace(/\[(?:[^\]"']|"[^"]*"|'[^']*')*\]/g, '').replace(/#[^\s.>[:#]+/g, ''));
  }

  /** @param {import('../types/strict/L0-04').SentryBreadcrumb | null} crumb */
  function scrubBreadcrumb(crumb) {
    // Console breadcrumbs go: the app's warnings log whole records (names,
    // notes, observation text).
    if (!crumb || crumb.category === 'console') return null;
    crumb.message = /^ui\./.test(crumb.category || '') ? scrubSelector(crumb.message) : scrubText(crumb.message);
    if (crumb.data) {
      // A request keeps its method, path and status; a page change its from
      // and to paths. Anything else goes.
      var data = crumb.data;
      /** @type {Record<string, unknown>} */
      var keep = {};
      if (data.method !== undefined) keep.method = data.method;
      if (data.status_code !== undefined) keep.status_code = data.status_code;
      ['url', 'from', 'to'].forEach(function (k) {
        if (typeof data[k] === 'string') keep[k] = scrubUrl(data[k]);
      });
      crumb.data = keep;
    }
    return crumb;
  }
  // The trace context is two random ids. The browser, OS and device contexts
  // come from the user agent. Any other context (an error's extra fields,
  // say a Postgres error's details quoting a row) goes.
  var CONTEXTS_KEPT = ['browser', 'os', 'device', 'runtime'];
  var MECHANISM_KEPT = ['type', 'handled', 'synthetic', 'source', 'exception_id', 'parent_id', 'is_exception_group'];

  /** @param {import('../types/strict/L0-04').SentryFrame} frame */
  function scrubFrame(frame) {
    frame.filename = scrubUrl(frame.filename);
    frame.abs_path = scrubUrl(frame.abs_path);
    // Source lines of an inline script are read from the live page, which
    // shows student names; the browser SDK has no local variables, but drop
    // them in case one ever does.
    delete frame.vars;
    delete frame.context_line;
    delete frame.pre_context;
    delete frame.post_context;
  }

  /** @param {import('../types/strict/L0-04').SentryEvent | null} event @param {{ attachments?: unknown } | null | undefined} hint */
  function scrubEvent(event, hint) {
    if (!event) return event;
    // No file rides along with a report: Sentry sends what is in
    // hint.attachments (a screenshot, a file added to the scope) beside the
    // event, so empty it in place.
    if (hint && Array.isArray(hint.attachments)) hint.attachments.length = 0;
    delete event.attachments;
    delete event.user;
    delete event.extra;
    delete event.tags;
    if (event.contexts) {
      /** @type {import('../types/strict/L0-04').SentryContexts} */
      var contexts = {};
      if (event.contexts.trace) {
        contexts.trace = { trace_id: event.contexts.trace.trace_id, span_id: event.contexts.trace.span_id };
      }
      CONTEXTS_KEPT.forEach(function (k) {
        if (/** @type {import('../types/strict/L0-04').SentryContexts} */ (event.contexts)[k])
          contexts[k] = /** @type {import('../types/strict/L0-04').SentryContexts} */ (event.contexts)[k];
      });
      event.contexts = contexts;
    }
    if (event.request) {
      // The page address without its query or #fragment, and the browser.
      // Cookies, the referrer and the request body go.
      var headers = event.request.headers || {};
      var ua = headers['User-Agent'] || headers['user-agent'];
      event.request = { url: scrubUrl(event.request.url) };
      if (ua) event.request.headers = { 'User-Agent': ua };
    }
    if (event.transaction) event.transaction = scrubUrl(event.transaction);
    event.message = scrubText(event.message);
    if (event.logentry) event.logentry = { message: scrubText(event.logentry.message) };
    if (event.exception && event.exception.values) {
      event.exception.values.forEach(function (/** @type {import('../types/strict/L0-04').SentryException} */ ex) {
        ex.value = scrubText(ex.value);
        if (ex.mechanism) {
          /** @type {Record<string, unknown>} */
          var mechanism = {};
          MECHANISM_KEPT.forEach(function (k) {
            if (/** @type {Record<string, unknown>} */ (ex.mechanism)[k] !== undefined)
              mechanism[k] = /** @type {Record<string, unknown>} */ (ex.mechanism)[k];
          });
          ex.mechanism = mechanism;
        }
        if (ex.stacktrace && ex.stacktrace.frames) ex.stacktrace.frames.forEach(scrubFrame);
      });
    }
    if (Array.isArray(event.breadcrumbs)) {
      event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb).filter(Boolean);
    }
    // No IP address: Sentry would otherwise take it from the connection.
    event.sdk = event.sdk || {};
    event.sdk.settings = Object.assign({}, event.sdk.settings, { infer_ip: 'never' });
    return event;
  }
})();
