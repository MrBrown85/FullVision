# A House Template for Screens (2026-12-10)

Superseded by `2026-12-11-stack-for-one-owner-and-agents.md` ("no new dependency" only: lit-html becomes the template's engine; the way a screen is written does not change).

Colin's choice: most of a framework without React (`docs/screens.md`).

1. **A screen piece is a function from data to HTML**, wired by one `data-action` listener.
2. **HTML is built with `` html`…` ``** (`shared/html.js`), escaped by place; `raw()` is audited.
3. **New files follow it.** A test enforces it.
4. **Old screens move over only when someone is working on them anyway.**
5. **Prettier leaves the markup in `` html`…` `` as written**.
