# Class Loading Plan

Planned 2026-10-15. A class opens at once from a saved copy, checks the server with one small request, and reloads only if something changed. Phases 0 to 5 are built and released (#154, #155, #157, #158 and the class version phase). The full plan is in git history.

## Decisions

| #   | Decision                   | Choice                                                                                                             |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| D1  | Bundle RPC security        | SECURITY DEFINER with an ownership check first, if RLS cost dominates; otherwise INVOKER                           |
| D2  | Observations in the bundle | Most recent 500 plus a total; older ones paged with `get_observations`                                             |
| D3  | Saved copies               | Kept until sign-out or an expired session; deleted after 14 days unopened                                          |
| D4  | Prefetch other classes     | No, for now                                                                                                        |
| D5  | IndexedDB                  | Now moving: the outbox (Dec 2026) and the saved copies (`docs/plans/class-copies-indexeddb-plan.md`)               |
| D6  | Conflict detection         | Later, separate project. Editing is locked while the version check runs                                            |
| D7  | Timing                     | `performance` marks and `window.__fvPerf`, logged when `localStorage['fv-perf'] === '1'`; Sentry tracing stays off |
| D8  | Supabase plan              | Free for now. Risks: the project pauses after 7 idle days (a summer break would), and there are no backups         |
| D9  | Boot                       | The saved class list first; changed by Colin on 2026-11-13 (the "Start-up order" section, in git history)          |

## Built

- Phase 0, handlers the CSP blocked (#154). Phase 1, load-path safety (#155). Phase 2, a class version the database keeps. Phase 3, one request per class, `get_class_bundle` (#157). Phase 4, the saved copy first, then the check (#158). Phase 5, realtime by version, with a re-check on coming back to the tab or online (`_initVisibilityRefresh`, `shared/data.js`).

## Left

- **Phase 6, cleanup.** Remove the legacy load path (`get_gradebook` in `shared/data.js`) and the kill-switch flags (`_classBundleEnabled`, `_cacheFirstEnabled`). Once `pg_stat_statements` shows no callers, drop `get_gradebook`'s `row_summaries` work and the unused read RPCs. Keep `get_student_profile` and paged `get_observations`. Old RPCs stay until two quiet weeks, for old tabs.
- **Conflict detection (D6).** Start with the whole-blob saves (`upsert_rubric`, `save_report_config`, `save_collab`, `save_term_rating`). Newer-wins rules now settle several of these (`docs/plans/device-only-to-server-plan.md`); unsure which are still open.
