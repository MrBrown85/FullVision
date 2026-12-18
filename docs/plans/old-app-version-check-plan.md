# An Old Copy of the App Can't Save to a Newer Database

Built and released (#2784, Dec 17 2026); migration `2026121720_app_too_old.sql` is applied. No function refuses anything yet. The full design and its review are in git history.

## How it works

- `shared/app-level.js` holds `FV_APP_LEVEL`, a whole number (1). A person raises it only for a change old copies must not save to. `shared/supabase.js` sends it as `x-fv-app-level`; a copy from before sends nothing and counts as 0.
- `public.fv_app_too_old(N)` always refuses: HTTP 503, N in `details`, `fv_app_old` in `hint`. `public.fv_require_app(N)` refuses a call whose number is below N; a call with no headers at all (an edge function's own login, a nightly job) is let through. It must be a 503 that says "network", because the app released before this keeps a save only on a 5xx.
- The app's fetch sees the refusal and the outbox holds: every entry stays, no attempt counted, and the tab gives up the sending role once its own sends settle. Each entry keeps `app`, the number of the build that queued it.
- `shared/app-old.js`: a background tab reloads by itself, once per number; a tab in use shows the FullVision Was Updated card, and the sync dot says to reload. The sign-in and health pages reload once.

## A migration that uses it

- **The old shape is gone** (a parameter renamed or removed): keep the old signature as a stub whose body is `perform public.fv_app_too_old(N)`. Dropping it gives a 404 the outbox reads as permanent. The new function needs a new name, or a required parameter the old call does not send.
- **Only the meaning changed:** `perform public.fv_require_app(N)` is the function's first statement, outside any `exception` block. The same for a read whose shape changed.
- Release the app with number N first. `tests/app-level.test.js` fails if a migration asks for more than `FV_APP_LEVEL`.
- Say what the new app does with entries an older app queued: send as is, or rewrite them in the send path.

## Not covered, and risks

- The student page, teacher calls to edge functions (Student Cards, a kept Word file, the removed-files sweep) and Storage.
- Copies released before #2784 keep a refused save and retry it with no card, and won't reload themselves. An old tab can hold the sending role until it is closed. Nothing is lost. Wait about two weeks after #2784's release before the first use.
- A direct save (not through the outbox) that is refused is not kept.
- How PostgREST words the 503 is taken from its documentation until the first use.
