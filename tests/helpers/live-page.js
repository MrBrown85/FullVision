/**
 * The app's own React on a page made of linkedom, for a test that types, leaves a box or goes to another page. Call
 * `usePage` before the pages' files are imported: React and its parts look at the window as they load.
 */
import { parseHTML } from 'linkedom';

let react;
let root;

export function usePage() {
  const dom = parseHTML('<!DOCTYPE html><html><body></body></html>');
  const names = ['HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'Element', 'Node', 'Event', 'CustomEvent', 'SVGElement', 'DocumentFragment', 'MutationObserver']; // prettier-ignore
  for (const name of names) globalThis[name] = dom[name];
  for (const does of ['focus', 'blur', 'select', 'scrollIntoView']) dom.HTMLElement.prototype[does] ??= () => undefined;
  dom.HTMLElement.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }); // prettier-ignore
  // An input with no type is for text.
  Object.defineProperty(dom.HTMLInputElement.prototype, 'type', {
    get() {
      return this.getAttribute('type') ?? 'text';
    },
    set(kind) {
      this.setAttribute('type', kind);
    },
  });
  // linkedom's textarea has no words to start with, which React gives it.
  Object.defineProperty(dom.HTMLTextAreaElement.prototype, 'defaultValue', {
    get() {
      return this.textContent;
    },
    set(words) {
      this.textContent = words;
    },
  });
  // React asks whether typing is heard of here.
  globalThis.document = Object.assign(dom.document, { oninput: null });
  globalThis.screen = { orientation: { addEventListener() {}, removeEventListener() {} }, width: 1440, height: 900 };
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.reportError = error => {
    throw error;
  };
  Object.assign(globalThis, { removeEventListener: () => undefined, dispatchEvent: () => true, getComputedStyle: () => ({}), innerWidth: 1440, innerHeight: 900 }); // prettier-ignore
}

/** Draws this, in the place of what is there. */
export async function draw(element) {
  react ??= { ...(await import('react-dom/client')), ...(await import('react-dom')) };
  root ??= react.createRoot(document.body.appendChild(document.createElement('div')));
  react.flushSync(() => root.render(element));
}
/** Takes the page away, as going to another one does. */
export function takeAway() {
  if (root) react.flushSync(() => root.unmount());
  root = undefined;
}

/** The box with this label. */
export const boxFor = label =>
  [...document.querySelectorAll('input, textarea')].find(box => {
    const by = document.querySelector(`label[for="${box.id}"]`) ?? box.closest('label');
    return (box.getAttribute('aria-label') ?? by?.textContent ?? '').startsWith(label);
  });

/** React hears of new words from the element's own setter, as a browser's typing does. */
export function type(box, words) {
  const own = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value');
  if (own?.set) own.set.call(box, words);
  else box.value = words;
  react.flushSync(() => box.dispatchEvent(new Event('input', { bubbles: true })));
}
export const enter = box => react.flushSync(() => box.dispatchEvent(new Event('focusin', { bubbles: true })));
export const leave = box => react.flushSync(() => box.dispatchEvent(new Event('focusout', { bubbles: true })));
export function press(box, key) {
  react.flushSync(() => box.dispatchEvent(Object.assign(new Event('keydown', { bubbles: true }), { key })));
}
/** What the page says is wrong. */
export const alerts = () => [...document.querySelectorAll('[role="alert"]')].map(each => each.textContent);
