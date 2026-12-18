# The Vite Build

Netlify builds the site with Vite (`docs/plans/vite-plan.md`; `docs/decisions/2026-12-11-vite.md`).

- **Built and released:** slices 1 to 5; the switch merged as #2747 and released in #2755 (Dec 16 2026).
- **Built, not released:** slice 6, the old build removed (Dec 18 2026). The first release with it stops carrying the old source files, so undoing a release goes back only to another Vite release.
- **Owed:** a curl check of `/bundle/*` after a deploy; the grade-file retry at the same address; the WebKit worker install that loses its copied files on a retry (the plan's "Still Open").
