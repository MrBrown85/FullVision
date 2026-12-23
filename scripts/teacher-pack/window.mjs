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

// A web address taken apart, as the browser's URL does it, for the only kind the data layer looks at: http and https
// (a bulletin's link, a resource's). Anything else throws, as it does in a browser for what is not an address.
g.URL =
  g.URL ||
  class URL {
    constructor(address) {
      const m =
        /^\s*(https?):[/\\]*(?:([^/?#@:]*)(?::([^/?#@]*))?@)?([^/?#@:\s]+)(?::(\d*))?([/\\][^?#]*)?(\?[^#]*)?(#.*)?$/i.exec(
          String(address).trim(),
        );
      if (!m || /[<>^|%"{}`]/.test(m[4])) throw new TypeError('Invalid URL: ' + address);
      const [, scheme, username = '', password = '', host, port = '', path = '/', search = '', hash = ''] = m;
      const escape = text => text.replace(/[^\x21-\x7e]|["<>`]/gu, encodeURIComponent);
      this.protocol = scheme.toLowerCase() + ':';
      this.username = username;
      this.password = password;
      this.hostname = host.toLowerCase();
      this.port = port === (this.protocol === 'https:' ? '443' : '80') ? '' : port;
      this.host = this.hostname + (this.port && ':' + this.port);
      this.origin = this.protocol + '//' + this.host;
      this.pathname = escape(path.replace(/\\/g, '/'));
      this.search = search === '?' ? '' : escape(search);
      this.hash = hash === '#' ? '' : escape(hash);
      const who = username || password ? username + (password && ':' + password) + '@' : '';
      this.href = this.protocol + '//' + who + this.host + this.pathname + escape(search) + escape(hash);
    }
    toString() {
      return this.href;
    }
  };
