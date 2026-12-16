# An Old Copy of the App Can't Save to a Newer Database

Built on `claude/bundle-old-app`, not merged, not released. Plan: `docs/plans/old-app-version-check-plan.md`.

The app sends its number (`FV_APP_LEVEL`, 1) with every Supabase call (`shared/app-level.js`). Migration 2026121720 adds `fv_require_app(N)` and `fv_app_too_old(N)`, which a later migration puts in a function whose old shape can't be kept (`docs/migrations.md`, "When the old shape can't be kept"). It is rehearsed on a rebuilt PostgreSQL 17 and not applied. No function refuses anything yet.

When a function refuses this copy, the outbox keeps every save as it was and lets a newer tab send (`shared/offline-queue.js`). A tab in the background reloads by itself once for each number; a tab in use shows the FullVision Was Updated card, and the sync dot says to reload (`shared/app-old.js`). The sign-in and health pages reload once.

Not covered: the student page, teacher calls to edge functions (Student Cards, a kept Word file), Storage, and copies released before this one, which retry a refused save without a card.
