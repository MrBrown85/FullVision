# A House Template for Screens (2026-12-10)

Superseded by `2026-12-11-stack-for-one-owner-and-agents.md` ("no new dependency" only: lit-html becomes the template's engine; the way a screen is written does not change).

Colin approved a "house template" on Dec 10 2026 for how screens are built, so FullVision gets most of what a framework gives without React. How it works is `docs/screens.md`.

1. **A screen piece is a function from data to HTML**, with no side effects. Clicks are wired in one place, by one listener reading `data-action`. A screen keeps its state in one object, and a change draws the piece again.
2. **HTML is built with `` html`…` ``** (`shared/html.js`), which escapes every value for the place it sits and refuses the places escaping cannot make safe. `raw()` is the one way to put markup in as it is, and the innerHTML audit checks what goes into it. `setHtml(el, view)` puts the result in the page and refuses plain text.
3. **New files follow it.** `tests/html-template-guard.test.js` fails on an app file that calls `esc()` or puts anything but fixed text into `innerHTML`, unless the file was listed when the rule began (`tests/html-template-baseline.json`, which only shrinks).
4. **Old screens move over only when someone is working on them anyway.** No rewrites for their own sake. The pilot was `teacher/team-asking.js`, the Groups Asking dialog, with its look and behaviour unchanged.
5. **Prettier leaves the markup in `` html`…` `` as written** (`.prettierrc`, `embeddedLanguageFormatting: off` for JavaScript), so a template's text is exactly what the page gets.

What it does not change: no React, no new dependency and no bundler; `esc()` stays for the files that use it; grades are still shown only through `shared/calc.js`; nothing a teacher or student sees.
