// The teacher's data layer and grade math, packed for the iPhone app's JavaScript engine (JavaScriptCore), which is not
// a browser. The phone gives the pack only: console, localStorage (the class copies, kept by the app), setTimeout,
// clearTimeout, setInterval, clearInterval and crypto.getRandomValues. Everything else a browser has and the app's
// files touch as they load is stood in for here, doing nothing: there is no page, no address and no network in here.
const g = globalThis;
g.window = g;
g.self = g;
const noop = () => {};
// An element that takes any call or property and does nothing: for the few files that build one while loading.
const nothing = () =>
  new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => '' : nothing()),
    apply: () => null,
  });
g.addEventListener = g.addEventListener || noop;
g.removeEventListener = g.removeEventListener || noop;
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
  addEventListener: noop,
  removeEventListener: noop,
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
