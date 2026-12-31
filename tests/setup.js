/**
 * What a browser has and Node doesn't, for files made to run on a page.
 */
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Shim browser globals that source files reference
globalThis.window = globalThis;
globalThis.localStorage = {
  _store: {},
  getItem(k) {
    return this._store[k] ?? null;
  },
  setItem(k, v) {
    this._store[k] = String(v);
  },
  removeItem(k) {
    delete this._store[k];
  },
  clear() {
    this._store = {};
  },
  key(i) {
    return Object.keys(this._store)[i] ?? null;
  },
  get length() {
    return Object.keys(this._store).length;
  },
};
globalThis.sessionStorage = {
  _store: {},
  getItem(k) {
    return this._store[k] ?? null;
  },
  setItem(k, v) {
    this._store[k] = String(v);
  },
  removeItem(k) {
    delete this._store[k];
  },
  clear() {
    this._store = {};
  },
};
// Minimal DOM element stub
function _stubElement() {
  return {
    innerHTML: '',
    style: {},
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() {
        return false;
      },
    },
    setAttribute() {},
    getAttribute() {
      return null;
    },
    removeAttribute() {},
    appendChild() {},
    contains() {
      return false;
    },
    closest() {
      return null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    childNodes: [],
    nodeType: 1,
    tagName: 'DIV',
    attributes: [],
    replaceWith() {},
    textContent: '',
  };
}
globalThis.document = {
  createElement: () => _stubElement(),
  createTextNode: t => ({ nodeType: 3, textContent: t }),
  getElementById: () => _stubElement(),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  body: { appendChild: () => {} },
};
globalThis.URLSearchParams = URLSearchParams;
// Delivers to every other open channel with the same name, a tick later, as the browser does between tabs.
const _channels = {};
globalThis.BroadcastChannel = class {
  constructor(name) {
    this.name = String(name);
    this.onmessage = null;
    this._open = true;
    (_channels[this.name] = _channels[this.name] || []).push(this);
  }
  postMessage(data) {
    const copy = JSON.parse(JSON.stringify(data === undefined ? null : data));
    (_channels[this.name] || []).forEach(ch => {
      if (ch === this || !ch._open) return;
      queueMicrotask(() => {
        if (ch._open && typeof ch.onmessage === 'function') ch.onmessage({ data: copy });
      });
    });
  }
  close() {
    this._open = false;
    _channels[this.name] = (_channels[this.name] || []).filter(ch => ch !== this);
  }
};
// Web Locks: one holder per name, the rest wait in order; a waiter can leave
// with its AbortSignal.
const _locks = {};
function _fakeLocksRequest(name, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  options = options || {};
  return new Promise((resolve, reject) => {
    const lock = (_locks[name] = _locks[name] || { held: false, waiters: [] });
    const waiter = { run, abort };
    function run() {
      lock.held = true;
      Promise.resolve()
        .then(() => callback({ name, mode: 'exclusive' }))
        .then(
          value => {
            letGo();
            resolve(value);
          },
          err => {
            letGo();
            reject(err);
          },
        );
    }
    function letGo() {
      lock.held = false;
      const next = lock.waiters.shift();
      if (next) next.run();
    }
    function abort() {
      const at = lock.waiters.indexOf(waiter);
      if (at < 0) return;
      lock.waiters.splice(at, 1);
      reject(new Error('AbortError: the lock request was aborted'));
    }
    if (options.signal) {
      if (options.signal.aborted) return reject(new Error('AbortError: the lock request was aborted'));
      options.signal.addEventListener('abort', abort);
    }
    if (lock.held) lock.waiters.push(waiter);
    else run();
  });
}
// navigator is read-only in Node — define serviceWorker if missing
if (!globalThis.navigator) globalThis.navigator = { userAgent: 'test' };
Object.defineProperty(globalThis.navigator, 'locks', {
  value: { request: _fakeLocksRequest },
  configurable: true,
  writable: true,
});
globalThis.requestAnimationFrame = fn => fn();
globalThis.addEventListener = () => {};
globalThis.dispatchEvent = () => true;
globalThis.reportError ??= error => console.error(error);
globalThis.history = { replaceState() {}, pushState() {} };
globalThis.location = { hash: '', href: '', pathname: '', search: '' };

/** A file of the app, by its path from the repo's own folder. */
globalThis.loadModule = file => import(/* @vite-ignore */ pathToFileURL(resolve(root, file)).href);
