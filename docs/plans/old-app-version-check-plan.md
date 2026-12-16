# An Old Copy of the App Can't Save to a Newer Database: Design

**Status (2026-12-16): design for review. Nothing is built.** Branch `claude/bundle-old-app`; it ships in one pull request with Take Back, Recently Deleted, the BC rules test table and the calc cache counter.

**In one line:** the app sends a version number with every database call; a migration that old copies must not save to sets the lowest number allowed; a lower one is refused before anything runs, its saves stay on the device, and the page reloads and sends them.

## What Happens Today

- **The release name can't be compared.** Each saved page names its release, `fullvision-` and 12 characters of the commit (`scripts/build-vite.sh`). That says which release, not which is newer.
- **No version reaches the database.** The app makes one Supabase client (`shared/supabase.js`). It already sends a header of its own, `x-fv-client`, which SQL reads from `request.headers` (`migrations/20261016_course_sync_last_client.sql`). A second header needs no new route.
- **Auto-update is quiet and patient.** `shared/auto-update.js` looks for a release every half hour and when the tab comes back, then reloads when the tab is hidden or just shown, nothing is being edited, and the outbox is empty. A tab with saves waiting never reloads itself.
- **One reload is enough.** Pages come from the network first, and a page naming another release gets its files from the network (`sw.js`, `answerPage`, `answerFile`). The new service worker need not be installed.
- **The outbox already keeps what a 503 refuses.** It retries a 5xx for as long as it takes. It moves a 4xx to the failed list, where it gets one more try on the next load and is then dropped (`_isTransient`, `_settle`). This is true of the released app too.
- **Migrations protect old copies by hand.** Each keeps taking what the released app sends (`docs/migrations.md`, item 9): a new parameter has a default, and the app falls back when a function doesn't take it (`ChangeAge.refused`). This stays the normal way. The check is for a change where that can't be done.

## The Design

### 1. The app's number

`shared/app-level.js` exports `FV_APP_LEVEL`, a whole number starting at 1. A person raises it, only in the pull request for a change old copies must not save to. Most releases leave it alone, so most releases refuse nobody.

`shared/supabase.js` sends it as `x-fv-app-level` beside `x-fv-client`. That covers the desktop, phone, login and health pages, reads and saves. A copy from before this sends nothing and counts as 0.

A build date was considered and rejected: the migration is written before the release it needs has a date.

### 2. The database's minimum

**`2026121720_app_minimum.sql`** makes two functions:

- `public.fv_app_minimum()` returns the lowest number allowed. It starts at 0: nobody is refused.
- `public.fv_app_check()` runs before every Data API request. If the role is `authenticated` and the header's number is below the minimum, it raises. A missing or unreadable header is 0.

**`2026121721_app_check_on.sql`** turns it on, the way Supabase documents: `alter role authenticator set pgrst.db_pre_request = 'public.fv_app_check'`, then `notify pgrst, 'reload config'`.

The refusal is `raise sqlstate 'PGRST'` with HTTP status **503** and the code `FV_APP_OLD`. It must be 503: the released app, which knows nothing of the code, then keeps the save and retries. With a 4xx it could drop it.

Details the build must keep:

- The minimum is a function, not a table row: no row security, no table grant, and it changes in the migration's own transaction. It is `stable`, never `immutable`: an immutable value can be folded into a pooled connection's cached plan and outlive the change.
- `fv_app_check` is `security invoker`, so `current_user` is the caller's role, with `search_path = ''`. It parses the header with a pattern before casting, and writes nothing, since reads can run in a read-only transaction.
- Both are granted to `authenticated` and `service_role` only. `anon` can already run and read nothing, and is still refused.
- A negative number is below 0, so a request sending `-1` is refused even while the minimum is 0. That proves the refusal on live without touching a teacher.

### 3. How a later migration uses it

Expand first, then contract:

1. Ship the app that works with the old and the new shape, with `FV_APP_LEVEL` raised to N. If it needs something new in the database, an additive migration goes first, as now.
2. Release it, and check the live commit's `shared/app-level.js` says N.
3. Apply the migration that removes the old shape. In the same transaction it replaces `fv_app_minimum()` to return N, behind a guard that stops if the minimum is already higher.

So whenever a copy is refused, a good one is already there to load. `tests/app-level.test.js` fails if any migration asks for more than `FV_APP_LEVEL`. These steps go into `docs/migrations.md`.

**Undoing a release:** lower the minimum before going back to a release below it, or every teacher is refused. This goes in `docs/migrations.md` too.

### 4. Saves already waiting

When a refusal comes back, the outbox holds, much as it does when signed out:

- The entry stays, with no attempt counted and nothing moved to the failed list. Later saves queue behind it as usual.
- The tab gives up the sending role (`release()`, which exists) and does not take it back, so a newer tab can send at once.
- After the reload, the new build sends everything in order, with the same idempotency keys.

**A held save is still in the old shape.** The new number gets it past the check, so the check does not protect against it. Each migration that raises the minimum must therefore say what the new app does with entries an older app queued: send as is, or rewrite them in the send path, as `_sendableCoursePatch` and `ChangeAge` already do. A test sends one old entry per changed function. To make that possible, each entry gets one new field now, `app`, the number of the build that queued it; none means 0. No rewrite code is built until a migration needs it.

### 5. The reload

A refused read or save sets one flag, found in one place: a small `fetch` wrapper on the client that looks only at 503 answers for `FV_APP_OLD`. `shared/auto-update.js` then acts:

- **It reloads by itself** at the safe moment it already uses, or if nothing has been tapped since the page opened. One rule changes: saves held for this reason no longer block it, because they are on the device. It still waits for a save in flight, a focused field, an open dialog, typed text, a failed write, an outbox not yet loaded, a full device (`storageFull`, where a save is only in memory), and saves held for the sign-in check.
- **Otherwise it shows a small card** until the page reloads.
- **It never loops.** It reloads by itself once per tab for each minimum (`sessionStorage`). If the fresh page is refused too, only the card and the dot remain.

The login and health pages have no auto-update. There the page reloads once, unless something is being typed, as `shared/stale-release.js` does.

## What the Teacher Sees

Usually nothing: the tab was in the background and is current when they return.

If they are working, one card sits at the bottom, clear of the controls in use, on the desktop and the phone:

> **FullVision Was Updated**
> Reload to finish saving. Your changes are kept on this device.
> **[ Reload ]**

- It does not block the page. They can keep marking, and each save is kept.
- Reload first leaves the field in use, so its value is queued, and waits for the device to store it. If typed text or an open dialog remains, the card says "Finish what you are writing, then reload." and a second press reloads anyway.
- If the device is full, the card does not say changes are kept. It says "This device is full, so some changes are only in this tab. Copy them before you reload."
- The sync dot is red, as when signed out with saves waiting, and reads "Reload FullVision to save — changes are waiting on this device". With none waiting, it reads "Reload FullVision to keep saving". Clicking it does what Reload does.

The card is about the app's version, not a failed sync, so it keeps CLAUDE.md rule 5. It carries no count and no list. It uses the existing tokens and one filled button.

## Each Case

| Case                          | What happens                                                                                                                                                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offline                       | No call, so no refusal. Saves queue as now. Back online, the first send is refused, the rest hold, and the page reloads or shows the card.                                                                                                      |
| Phone app from its saved copy | The same. Opened online, it already gets the newest page.                                                                                                                                                                                       |
| Two tabs, one old             | The old tab stops sending and the new one takes over. The old one shows the card or reloads in the background.                                                                                                                                  |
| Two old tabs                  | Each learns it from its own refusal, and neither sends. The first to reload sends for both.                                                                                                                                                     |
| Demo Mode                     | No server calls, so no check and no card.                                                                                                                                                                                                       |
| Photos waiting to upload      | The photo queue already keeps and retries a 503. Files go to Storage, which the check does not cover.                                                                                                                                           |
| Student page, edge functions  | Not covered. They sign in to Postgres directly, so the check never runs for them. The rule stays as it is: an edge function keeps answering the student page already open. The same header could be checked in `student-submit` if ever needed. |
| Realtime and sign-in          | Not covered, and not needed: neither saves class data.                                                                                                                                                                                          |

## What Could Still Go Wrong

- **Copies released before this.** They keep their saves and retry, but show "Syncing..." with no card, and won't reload themselves while saves wait. An old tab can also hold the sending role and keep a newer tab's saves waiting until it is closed or reloaded. Nothing is lost. To make it rare, the first raise waits at least two weeks after this release.
- **Text typed but not saved** is lost if the teacher presses Reload twice. An automatic reload never does this.
- **A save that fits the old shape on a full device** lives only in that tab, as today. The card says so.
- **A request already running** as the migration lands can pass the check and meet the new function. It lasts milliseconds; locking every request to close it is not worth it.
- **The check runs before every request**, so a fault in it stops the whole app. That is why turning it on is its own file. The undo is `alter role authenticator reset pgrst.db_pre_request` and the same `notify`. The functions are dropped only after that: a setting that names a missing function refuses everything.
- **A restored or second database** won't have the setting, since it belongs to a role, not a table. The app still works, unchecked. `docs/database-rebuild.md` gets the line that turns it on.

## Proof Before It Merges

- **SQL rehearsal** on local PostgreSQL 17: each role, header missing, good, not a number, too long and negative; minimum 0 and raised; a raise while connections are pooled; run twice; the undo.
- **Unit tests:** the hold keeps every entry, in order, with no attempt counted; a newer tab takes over; each thing that blocks a reload; one automatic reload per minimum; the dot's words; the migration and `FV_APP_LEVEL` agree.
- **One browser spec** with a faked server: refused, card, Reload, the new page sends the saves once each. Also the hidden tab, and the phone.
- **Not provable locally:** PostgREST is not installed here, so the `authenticator` setting itself is first exercised on a Supabase branch or on live. On live, with the minimum at 0: apply the first file, then the second, check that a normal call works and that one sending `-1` gets 503 and `FV_APP_OLD`, and undo at once if not.

## Size and Order

Small to medium: two migrations (about 70 lines), one new app file, edits to `shared/supabase.js`, `shared/offline-queue.js`, `shared/auto-update.js` and `shared/data.js`, the card's styles, and tests. About 250 lines of app code and 350 of tests. No grade moves and no data is deleted.

Commits, in order, on the one branch:

1. The number, the header, the entry's `app` field.
2. The two migrations and their rehearsal.
3. The outbox hold and the refusal's detection.
4. The reload, the card and the dot's words.
5. The docs, a status file and a decision file.

The migrations and the release can go in either order: at minimum 0 nobody is refused. The other builds in the bundle add to the database and should not raise the minimum. If one can't keep the old shape, its contract step waits for a later release.

## For Colin

**When an old copy is open in front of the teacher, show the card or reload by itself?** Recommended: the card. A page that reloads while they are marking a class is worse than one button. Hidden tabs reload by themselves either way.
