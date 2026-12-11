# How a Screen Is Built

The house way to write the code behind a screen, so every screen works the same way and a new one is quick to read. It gives FullVision most of what a framework such as React gives (pieces that only draw, one place for clicks, text that can never turn into markup) with no framework and nothing to install. Decided Dec 10 2026: `docs/decisions/2026-12-10-house-template-for-screens.md`. How a screen looks is `docs/design.md`; this file is how its code is shaped.

**Old screens move over only when someone is working on them anyway.** Nobody rewrites a screen for its own sake. A screen built the old way (strings joined around `esc()`, its own way of drawing and wiring clicks) keeps working and stays as it is until a change takes someone into it.

## The Four Rules

1. **A piece of a screen is a function from data to HTML.** `rowView(student)` returns `` html`…` ``. It reads only what it is given, changes nothing, saves nothing and touches no page. Calling it twice with the same data gives the same HTML, so a unit test can call it and read the result.
2. **Clicks are wired in one place.** Every button carries `data-action="whatItDoes"`. One listener on the screen's outer element finds the button (`e.target.closest('[data-action]')`) and looks its action up in one table. No listener per button, and no `onclick` in the HTML.
3. **A screen keeps its state in one object.** What it shows and what the teacher has chosen so far (the list, the open row, a request on its way) live in one `state` object. Data comes from the app's own data layer (`getStudents`, `getAssessments`, …) and writes go through the app's own actions, as they always have.
4. **A change draws the piece again.** An action changes the state, then calls `draw()`, which puts `view(state)` into the page with `setHtml(el, view(state))`. Nothing patches the page by hand. If the redraw takes the focus away, `draw()` puts it back where it belongs. A piece with a box the teacher types in, a menu or a scroll that must survive the redraw draws through `KeepDom.patch(el, String(view(state)))` (`teacher/keep-dom.js`) instead, which changes only what differs.

## `` html`…` `` (shared/html.js)

`` html`<p class="name">${student.name}</p>` `` escapes every `${…}`, as `esc()` does, so a name can never become markup. It is the only way new code builds HTML.

- **Text or a number** is escaped. `null`, `undefined`, `false` and `NaN` print nothing, so ``${late && html`<em>Late</em>`}`` shows Late only when it is late. `0` prints `0`; `true` prints `true`.
- **Another `` html`…` ``** goes in as it is, so pieces nest: `${students.map(rowView)}`.
- **An array** puts its items in one after another, with nothing between them.
- **`raw(markup)`** goes in as it is. Only for fixed markup (an icon's SVG) or HTML another escaping function already built. Never for anything a person typed. The innerHTML audit (`npm run audit:html`) checks what goes into every `raw()`.

Where a `${…}` may go: in text, or inside an attribute value **in quotes** (`class="row ${kind}"`). It throws, so the mistake shows in the first test, where escaping cannot make text safe: an attribute value without quotes, an `on…` attribute or `srcdoc`, a tag's own name, inside `<script>` or `<style>`. Between a tag's attributes it takes only `raw(…)`, `` html`…` `` or bare attribute names (`${done ? 'disabled' : ''}`). A link (`href`, `src`, `action`) whose value starts with `javascript:` becomes `about:invalid`. A value that means yes or no in an attribute is written out: `aria-pressed="${String(on)}"`, because `false` prints nothing.

`setHtml(el, view)` puts what `` html`…` `` built into `el`, in place of what was there. It refuses a plain string, so nothing unescaped reaches the page that way. Fixed text needs nothing: `el.innerHTML = ''` is still fine.

A new file is an ES module and imports them: `import { html, raw, setHtml } from '../shared/html.js';`. A classic file someone is working on reads the same three as globals, as it reads `esc`.

Prettier leaves the markup inside `` html`…` `` as written (`.prettierrc`), so what the template says is what the page gets. Spaces and line breaks between blocks, and between the parts of a flex or grid row, draw nothing; inside a line of text or a button they draw a space, so keep a button's icon and words together (`${CHECK}OK`).

## A Complete Small Example

A list of a class's students, each with a Hide button, and Show All to bring them back.

```js
// @ts-check
import { html, setHtml } from '../shared/html.js';

/** @typedef {{ id: string, name: string }} Student */
/** @typedef {{ students: Student[], hidden: Set<string> }} ListState */

/** One student's row: it only returns HTML. @param {Student} s */
const rowView = s =>
  html` <li class="name-row" data-sid="${s.id}">
    <span>${s.name}</span>
    <button type="button" data-action="hide">Hide</button>
  </li>`;

/** The whole piece, from the state. @param {ListState} state */
export const view = state =>
  html` <ul class="name-list">
      ${state.students.filter(s => !state.hidden.has(s.id)).map(rowView)}
    </ul>
    ${state.hidden.size > 0 && html`<button type="button" data-action="showAll">Show All ${state.hidden.size}</button>`}`;

/** What each button does: it changes the state, and nothing else.
 * @type {Record<string, (state: ListState, btn: HTMLElement) => void>} */
const ACTIONS = {
  hide: (state, btn) => state.hidden.add(btn.closest('[data-sid]')?.getAttribute('data-sid') || ''),
  showAll: state => state.hidden.clear(),
};

/** Draws the piece in `el` and wires its clicks once. @param {HTMLElement} el @param {Student[]} students */
export function mount(el, students) {
  /** @type {ListState} */
  const state = { students, hidden: new Set() };
  const draw = () => setHtml(el, view(state));
  el.addEventListener('click', e => {
    const btn = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-action]'));
    const act = btn && ACTIONS[btn.dataset.action || ''];
    if (!btn || !act) return;
    act(state, btn);
    draw();
  });
  draw();
}
```

Its test calls the view with plain data and reads the HTML: no page, no clicks.

```js
expect(String(view({ students: [{ id: 's1', name: '<Ann>' }], hidden: new Set() }))).toContain('&lt;Ann&gt;');
```

A real one: `teacher/team-asking.js`, the Groups Asking dialog, moved over as the pilot.

## The Guard

`tests/html-template-guard.test.js` (`scripts/html-template-guard.mjs`) fails when an app file calls `esc()` or puts anything but fixed text into `innerHTML`, `outerHTML` or `insertAdjacentHTML`, unless the file is on `tests/html-template-baseline.json`: the files that built HTML that way when the rule began. The list only shrinks. When a change moves a listed file over, run `node scripts/html-template-guard.mjs --update` and the file comes off; the test fails until it does. A file split out of a listed one may go on the list in the same pull request, with the reason in the pull request (the code moved; it is not new). No other file is ever added.
