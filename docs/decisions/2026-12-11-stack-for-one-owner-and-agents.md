# The Stack for One Owner Working With AI Agents (2026-12-11)

Points 4 and 5 superseded by `2026-12-21-rebuild-in-react-and-swift.md`. The current app keeps to them until it is deleted. Point 10 superseded by `2026-12-21-old-code-guards-and-later-changes.md`, for three guards only.

Colin, Dec 11: "yes, write it down as the stack decision". The direction; `CLAUDE.md` says how things stand. Each step is its own plan or pull request.

1. **Who it is for.** One owner with AI agents, so code is typed, small, done one way and checked by machines. A rule that matters lives in a test or a check.
2. **TypeScript, strict, in ES modules.** In order: modules, Vite, strict errors to 0, rename to `.ts`. Until then types stay in JSDoc checked by `tsc`.
3. **Vite builds the site,** as `2026-12-11-vite.md` decided, once the modules are done.
4. **Screens keep the house template, with lit-html as its engine.** The rules in `docs/screens.md` and the `` html`…` `` syntax stay; lit-html keeps focus, typing and scroll on a redraw. Settled before any screen moves: lit-html prints `false` as text; `raw()` becomes `unsafeHTML`, which the innerHTML audit must read; lit-html does not neutralise a `javascript:` link; attribute rules differ. A test holds that every template screen draws the same HTML before and after. The one new dependency, after Vite. Amends the house template and point 2 of the Vite decision, for the engine only.
5. **No React, no other framework, no rewrite.** Rewriting 360,000 lines would take months and bring back fixed bugs.
6. **The database stays as it is:** Supabase in `ca-central-1`, writes through `public` RPCs, row security, history by triggers. Generated types are checked against the schema.
7. **Offline stays hand-built:** the IndexedDB outbox, no sync service (it would also have to keep data in Canada). Looked at again only if the outbox keeps losing writes.
8. **Hosting stays without servers:** Netlify, two edge functions, Sentry.
9. **Tests stay Vitest and Playwright,** and a test quarantined as `@flaky` is fixed, not lived with.
10. **The guards stay and grow** (Colin: "I don't want to remove any of them"): ESLint, Prettier, the size limits, the debt ratchet, the migration rules test, both required checks. A failing check names the rule and the fix.
11. **One way to do each thing.** Fields read in two spellings become one; HTML built from text moves to the template as screens are worked on; copied helpers become one shared helper each.
12. **Short documents at the door.** A two-page start guide first: what the app is, how to run it, the rules that protect grades, where to look next. The detail lives in `CLAUDE.md`, `docs/decisions/` and the plans.
13. **What goes when it is done.** The move's own tools: the module converter and its ledger, `scripts/split/`, the `window.X` bridges, the cross-file `typeof` checks and their declaration files. Everything that protects grades stays.

The rules in `CLAUDE.md`, Demo Mode, and student data in Canada are unchanged.
