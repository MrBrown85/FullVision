# The Stack for One Owner Working With AI Agents (2026-12-11)

Colin, Dec 11: "yes, write it down as the stack decision". The direction; `CLAUDE.md` says how things stand.

1. **Who it is for.** One owner with AI agents, so code is typed, small, done one way and checked by machines.
2. **TypeScript, strict, in ES modules.** In order: modules, Vite, strict errors to 0, rename to `.ts`.
3. **Vite builds the site,** as `2026-12-11-vite.md` decided, once the modules are done.
4. **Screens keep the house template, with lit-html as its engine.** The one new dependency, after Vite. Amends the house template and point 2 of the Vite decision, for the engine only.
5. **No React, no other framework, no rewrite.**
6. **The database stays as it is:** with generated types checked against the schema.
7. **Offline stays hand-built:** no sync service.
8. **Hosting stays without servers:** Netlify, two edge functions, Sentry.
9. **Tests stay Vitest and Playwright,** and flaky tests get fixed.
10. **The guards stay and grow** (Colin: "I don't want to remove any of them").
11. **One way to do each thing.**
12. **Short documents at the door.**
13. **What goes when it is done.** The move's own tools.
