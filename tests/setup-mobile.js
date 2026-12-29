/**
 * Mobile test setup — extends base setup with the phone's own files: every
 * teacher-mobile/ file teacher-mobile/entry.js imports but shell.js, so
 * window.MComponents, MStudents, MObserve, MGrade and the rest are available.
 */
import './setup.js';
import { phoneTestFiles } from './helpers/entry-files.js';

// Shim navigator.vibrate for haptic calls
if (!globalThis.navigator.vibrate) {
  globalThis.navigator.vibrate = () => true;
}

// Fix document.createElement to support textContent → innerHTML for _esc()
const _origCreateElement = globalThis.document.createElement;
globalThis.document.createElement = tag => {
  const el = _origCreateElement(tag);
  let _text = '';
  Object.defineProperty(el, 'textContent', {
    get() {
      return _text;
    },
    set(v) {
      _text = v;
      el.innerHTML = v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
  });
  return el;
};

// Shim missing DOM functions that mobile modules use
const _origGetElementById = globalThis.document.getElementById;
const _elements = {};
globalThis.document.getElementById = id => {
  if (_elements[id]) return _elements[id];
  return _origGetElementById(id);
};

// Create a richer stub element factory
function _mobileStubElement(id) {
  return {
    id: id || '',
    innerHTML: '',
    textContent: '',
    style: { display: '' },
    classList: {
      _classes: new Set(),
      add(...c) {
        c.forEach(x => this._classes.add(x));
      },
      remove(...c) {
        c.forEach(x => this._classes.delete(x));
      },
      toggle(c, force) {
        if (force === undefined) {
          if (this._classes.has(c)) this._classes.delete(c);
          else this._classes.add(c);
        } else if (force) this._classes.add(c);
        else this._classes.delete(c);
        return this._classes.has(c);
      },
      contains(c) {
        return this._classes.has(c);
      },
    },
    setAttribute(k, v) {
      this['_attr_' + k] = v;
    },
    getAttribute(k) {
      return this['_attr_' + k] ?? null;
    },
    removeAttribute(k) {
      delete this['_attr_' + k];
    },
    appendChild(child) {},
    querySelector(sel) {
      // Return a nested stub for common selectors
      if (sel === '.m-sheet') return _mobileStubElement();
      if (sel === '[data-action="m-toast-undo"]') return _mobileStubElement();
      return null;
    },
    querySelectorAll(sel) {
      return [];
    },
    addEventListener() {},
    scrollIntoView() {},
    scrollTo() {},
    remove() {},
    onclick: null,
  };
}

// Provide stub elements that mobile shell expects
[
  'm-sheet-backdrop',
  'm-sheet-container',
  'm-toast',
  'm-nav-stack',
  'm-tab-bar',
  'm-offline-banner',
  'm-swiper',
  'm-grade-progress',
  'm-student-card-stack',
  'm-quick-bar',
].forEach(id => {
  _elements[id] = _mobileStubElement(id);
});

// The phone's own files, in the order its page runs them: the teacher-mobile/ imports of teacher-mobile/entry.js, the
// page's one module (docs/plans/es-modules-plan.md, slice 10). The shared files it runs are tests/setup.js's. shell.js
// is left out: it boots the app, so tests reach its logic through the other modules.
//
// Those that ask the door (data-api/) bring in the shared files tests/setup.js leaves out on purpose: the outbox, the
// sign-in, the sample recordings. They run here first, and each name they set goes back to what it was, so every test
// still has setup.js's stand-ins, or loads the real one itself.
const before = Object.getOwnPropertyDescriptors(globalThis);
await loadModule('data-api/layer.ts');
globalThis.v2Queue.release();
for (const name of Object.getOwnPropertyNames(globalThis)) if (!Object.hasOwn(before, name)) delete globalThis[name];
for (const [name, was] of Object.entries(before))
  if (was.configurable && 'value' in was && globalThis[name] !== was.value)
    Object.defineProperty(globalThis, name, was);

// The one name the door asks that no stand-in has. Nobody is in Demo Mode unless a test says so.
globalThis.isDemoMode ??= () => false;
// A browser has this one; Node doesn't. The door tells it of a row it can't read.
globalThis.reportError ??= error => console.error(error);
// The door keeps what it has read until it hears of a change. A test that puts a stand-in in place of a read says so here.
globalThis.standInsChanged = (await loadModule('data-api/changes.ts')).noteChoice;

for (const file of phoneTestFiles()) await loadModule(file);
