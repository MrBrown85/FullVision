// The teacher's data layer and grade math, packed for the iPhone app's JavaScript engine (JavaScriptCore), which is not
// a browser. The phone gives the pack only: console, localStorage (the class copies, kept by the app), setTimeout,
// clearTimeout, setInterval, clearInterval and crypto.getRandomValues. Everything else a browser has and the app's
// files touch as they load is stood in for here, doing nothing: there is no page, no address and no network in here.
const g = globalThis;
g.window = g;
g.self = g;
// An element that takes any call or property and does nothing: for the few files that build one while loading.
const nothing = () =>
  new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => '' : nothing()),
    apply: () => null,
  });
// Events the app sends in (online, offline, visibilitychange): a small listener list on the global object and on
// the document, enough for addEventListener, removeEventListener and dispatchEvent.
function listeners(target) {
  const lists = {};
  target.addEventListener = (type, fn) => (lists[type] = lists[type] || []).push(fn);
  target.removeEventListener = (type, fn) => (lists[type] = (lists[type] || []).filter(f => f !== fn));
  target.dispatchEvent = event => {
    (lists[event.type] || []).slice().forEach(fn => fn.call(target, event));
    return true;
  };
}
g.Event =
  g.Event ||
  class Event {
    constructor(type) {
      this.type = type;
    }
  };
g.CustomEvent =
  g.CustomEvent ||
  class CustomEvent extends g.Event {
    constructor(type, { detail = null } = {}) {
      super(type);
      this.detail = detail;
    }
  };
listeners(g);
g.location = g.location || {
  hostname: 'app.fullvision.ca',
  origin: 'https://app.fullvision.ca',
  href: 'https://app.fullvision.ca/',
  pathname: '/',
  search: '',
  hash: '',
};
g.navigator = g.navigator || { onLine: false, userAgent: 'FullVision Teacher' };
g.document = g.document || {
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => nothing(),
  body: null,
  documentElement: nothing(),
  readyState: 'complete',
  visibilityState: 'visible',
  cookie: '',
};
listeners(g.document);
// A deep copy as the browser's structuredClone makes one, for the kinds of value the data layer holds.
g.structuredClone =
  g.structuredClone ||
  function clone(value) {
    if (value === null || typeof value !== 'object') return value;
    if (value instanceof Date) return new Date(value.getTime());
    if (value instanceof Map) return new Map([...value].map(([k, v]) => [clone(k), clone(v)]));
    if (value instanceof Set) return new Set([...value].map(clone));
    if (Array.isArray(value)) return value.map(clone);
    const out = {};
    for (const key of Object.keys(value)) out[key] = clone(value[key]);
    return out;
  };
// What lasts only while a tab is open: here, while the app is. Signing out empties it (shared/supabase.ts, signOut).
const notes = new Map();
g.sessionStorage = g.sessionStorage || {
  getItem: key => notes.get(String(key)) ?? null,
  setItem: (key, value) => void notes.set(String(key), String(value)),
  removeItem: key => void notes.delete(String(key)),
  clear: () => notes.clear(),
};
// Runs `fn` as soon as the work in hand is done, as the browser's queueMicrotask does (data-api/changes.ts).
g.queueMicrotask = g.queueMicrotask || (fn => void Promise.resolve().then(fn));
// A browser has this. The app hears of a failure nobody waits for as it hears of the data layer's own (Engine+Host.swift).
g.reportError = g.reportError || (failure => g.Sentry?.captureException(failure));
// UTF-8 bytes of a string, as the browser's TextEncoder gives them: the data layer measures sizes with it.
g.TextEncoder =
  g.TextEncoder ||
  class TextEncoder {
    encode(text = '') {
      const bytes = [];
      for (const ch of String(text)) {
        const c = ch.codePointAt(0);
        if (c < 0x80) bytes.push(c);
        else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
      return Uint8Array.from(bytes);
    }
  };
// The app runs one copy of the data layer, never a second tab. The outbox's lease on sending (shared/offline-queue.ts,
// fv-sync-owner-v1) that the last run held when the app was closed is let go, so this run sends at once rather than
// waiting for it to run out.
if (g.localStorage) g.localStorage.removeItem('fv-sync-owner-v1');

// Base64, as the browser's btoa and atob make it: how bytes pass between JavaScript and the app (files.mjs).
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
g.btoa =
  g.btoa ||
  function btoa(bin) {
    let out = '';
    for (let i = 0; i < bin.length; i += 3) {
      const n = (bin.charCodeAt(i) << 16) | ((bin.charCodeAt(i + 1) || 0) << 8) | (bin.charCodeAt(i + 2) || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      out += i + 1 < bin.length ? B64[(n >> 6) & 63] : '=';
      out += i + 2 < bin.length ? B64[n & 63] : '=';
    }
    return out;
  };
g.atob =
  g.atob ||
  function atob(text) {
    const clean = String(text).replace(/[^A-Za-z0-9+/]/g, '');
    let out = '';
    for (let i = 0; i < clean.length; i += 4) {
      const n = [0, 1, 2, 3].reduce((acc, k) => (acc << 6) | Math.max(0, B64.indexOf(clean[i + k] || 'A')), 0);
      out += String.fromCharCode((n >> 16) & 255);
      if (clean[i + 2]) out += String.fromCharCode((n >> 8) & 255);
      if (clean[i + 3]) out += String.fromCharCode(n & 255);
    }
    return out;
  };

// A web address taken apart as a browser's URL does it, for the only kind the data layer looks at: http and https.
// Anything else throws, and so does an address this can't be sure to read the same way: a site's name with % or other
// marks in it, and a number in place of a name that isn't four plain ones.
const escaped = (text, those) =>
  text.replace(new RegExp(`[^\\x21-\\x7e]|[${those}]`, 'gu'), one =>
    one.codePointAt(0) < 128
      ? '%' + one.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')
      : encodeURIComponent(one),
  );
/** Its folders, with "." and ".." followed. */
function pathOf(text) {
  const [, ...parts] = text.split('/');
  const kept = [];
  parts.forEach((part, i) => {
    const dots = part.replace(/%2e/gi, '.');
    if (dots === '..') kept.pop();
    if (dots !== '.' && dots !== '..') kept.push(part);
    else if (i === parts.length - 1) kept.push('');
  });
  return '/' + kept.join('/');
}
/** A site's name as browsers write it. With letters outside a to z that is in code, which the app asks of Swift
 * (Engine+Host.swift, installNames): '' when there is none, and where there is no app to ask. */
const written = name => (/[^\0-\x7f]/.test(name) ? String(g.__siteName?.(name) ?? '') : name).toLowerCase();
const isSite = name =>
  /^[a-z0-9._-]+$/.test(name) &&
  (!/(^|\.)(\d+|0x[\da-f]*)\.?$/.test(name) || /^((25[0-5]|(2[0-4]|1\d|[1-9])?\d)(\.(?!$)|$)){4}$/.test(name));
g.URL =
  g.URL ||
  class URL {
    #query;
    #part;
    constructor(address) {
      const text = String(address)
        .toWellFormed()
        .replace(/^[\0- ]+|[\0- ]+$/g, '')
        .replace(/[\t\n\r]/g, '');
      const [, scheme, front, search = '', hash = ''] = /^(https?):([^?#]*)(\?[^#]*)?(#.*)?$/is.exec(text) || [];
      const [, who, site, port = '', path] =
        /^\/*(?:([^/]*)@)?([^/@:]+)(?::(\d*))?(\/.*)?$/s.exec((front || '').replace(/\\/g, '/')) || [];
      const name = written(site || '');
      if (!isSite(name) || port > 65535 || /[^\w.~!$&'()*+,%:-]|:.*:/.test(who || ''))
        throw new TypeError('Invalid URL: ' + address);
      this.protocol = scheme.toLowerCase() + ':';
      [this.username, this.password = ''] = (who || '').split(':');
      this.hostname = name;
      this.port = port === '' || +port === (this.protocol === 'https:' ? 443 : 80) ? '' : String(+port);
      this.pathname = escaped(pathOf(path || '/'), '"<>^`{}');
      [this.#query, this.#part] = [escaped(search, `"<>'`), escaped(hash, '"<>`')];
      [this.search, this.hash] = [this.#query, this.#part].map(each => (each.length > 1 ? each : ''));
    }
    get host() {
      return this.hostname + (this.port && ':' + this.port);
    }
    get origin() {
      return this.protocol + '//' + this.host;
    }
    /** Read afresh, so a name or password taken out is out of it. */
    get href() {
      const who = this.username + (this.password && ':' + this.password);
      return this.protocol + '//' + (who && who + '@') + this.host + this.pathname + this.#query + this.#part;
    }
    toString() {
      return this.href;
    }
  };
