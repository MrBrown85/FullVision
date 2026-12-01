// What teacher/keep-dom.js sets for other files to use, as the type check sees it.
interface Window {
  // Draws markup into a place, keeping the parts that did not change (teacher/keep-dom.js).
  KeepDom: { patch(root: Element, html: string | DocumentFragment, opts?: any): void };
}
// teacher/keep-dom.js, as teacher/assign-form-tips.js calls it (window.KeepDom above is the same object).
declare var KeepDom: Window['KeepDom'];
