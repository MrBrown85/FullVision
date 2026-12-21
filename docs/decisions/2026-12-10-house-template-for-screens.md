# A House Template for Screens (2026-12-10)

Superseded by `2026-12-21-rebuild-in-react-and-swift.md`. The current app keeps to it until it is deleted.

Superseded by `2026-12-11-stack-for-one-owner-and-agents.md` ("no new dependency" only: lit-html becomes the template's engine; the way a screen is written does not change).

Colin's choice: most of a framework without React (`docs/screens.md`).

1. **A screen piece is a function from data to HTML**, with no side effects, wired by one `data-action` listener. A screen keeps its state in one object; a change draws the piece again.
2. **HTML is built with `` html`…` ``** (`shared/html.js`), escaped by place; places escaping can't make safe are refused. `raw()` is the one way to insert markup as is, and is audited.
3. **New files follow it.** A test fails on a new file that calls `esc()` or puts anything but fixed text into `innerHTML`; its baseline only shrinks.
4. **Old screens move over only when someone is working on them anyway.** No rewrites for their own sake.
5. **Prettier leaves the markup in `` html`…` `` as written**, so a template's text is exactly what the page gets.

`esc()` stays for the files that use it; grades are still shown only through `shared/calc.js`.
