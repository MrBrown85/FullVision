# An Old Copy of the App Can't Save to a Newer Database: Design

**Status (2026-12-16): reviewed and revised; being built** on `claude/bundle-old-app`. It ships in one pull request with Take Back, Recently Deleted, the BC rules test table and the calc cache counter. What is built: `docs/status/old-app-version-check.md`.

**In one line:** the app sends a version number with every database call; a function whose old shape can't be kept refuses a number that is too low; that save stays on the device, and the page reloads and sends it.

**This ships the mechanism only.** No function refuses anything yet.

## What Happens Today

- **The release name can't be compared.** Each saved page names its release, `fullvision-` and 12 characters of the commit (`scripts/build-vite.sh`). That says which release, not which is newer.
- **No version reaches the database.** The app makes one Supabase client (`shared/supabase.js`). It already sends a header of its own, `x-fv-client`, which SQL reads from `request.headers` (`migrations/20261016_course_sync_last_client.sql`). A second header needs no new route.
- **Auto-update is quiet and patient.** `shared/auto-update.js` reloads when the tab is hidden or just shown, nothing is being edited, and the outbox is empty. A tab with saves waiting never reloads itself.
- **One reload is enough.** Pages come from the network first, and a page naming another release gets its files from the network (`sw.js`, `answerPage`, `answerFile`). The new service worker need not be installed.
- **The outbox already keeps what a 503 refuses,** in the released app too. It retries a 5xx for as long as it takes. It moves a 4xx to the failed list, where it gets one more try on the next load and is then dropped (`_isTransient`, `_settle`).
- **A dropped function is a 404.** When a migration removes a signature, PostgREST finds no function and answers `PGRST202` before any SQL runs. The outbox reads that as permanent.
- **Migrations protect old copies by hand.** A new parameter has a default, and the app falls back when a function doesn't take it (`ChangeAge.refused`). This stays the normal way. The refusal is for a change where that can't be done.

## The Design

### 1. The app's number

`shared/app-level.js` holds `FV_APP_LEVEL`, a whole number starting at 1. A person raises it, only for a change old copies must not save to. Most releases leave it alone.

`shared/supabase.js` sends it as `x-fv-app-level` beside `x-fv-client`. A copy from before this sends nothing and counts as 0.

### 2. The refusal, in the function that changed

`migrations/2026121720_app_too_old.sql` adds two functions and changes nothing else:

- **`public.fv_app_too_old(N)`** always refuses: HTTP 503, with N in `details` and `fv_app_old` in `hint`.
- **`public.fv_require_app(N)`** refuses only a call whose number is below N. A header that is missing, unreadable or not a number counts as 0, so it gets that same refusal and never another error. A call that did not come through the Data API (an edge function's own login, a nightly job) has no headers at all and is let through: it is not an app.

It must be 503 and say "network", because the app out today knows neither function. A 503 makes it keep the save. The word covers the two places that pass on only the message (`_oldSettingsWrite`) or their own error (`_readServerCategories`). The message avoids "not found", "401" and "expired", which the outbox reads as something else.

A migration uses them like this:

- **The old shape is gone** (a parameter renamed or removed): the old signature stays as a stub whose body is `perform public.fv_app_too_old(N)`. Dropping it would give the 404 above. The new function needs a new name, or a required parameter the old call doesn't send, or PostgREST can't tell the two apart.
- **Only the meaning changed:** `perform public.fv_require_app(N)` is the function's first statement, outside any `exception` block.
- **A read whose shape changed** gets the same first statement.

The app with number N is released first. So whenever a copy is refused, a good one is already there to load. `tests/app-level.test.js` fails if a migration asks for more than `FV_APP_LEVEL`.

A check before every request (PostgREST's `db-pre-request`) was the first design. It was dropped in review: it never runs when a signature is gone, and a fault in it would stop every save in the app.

### 3. Saves already waiting

The client's `fetch` sees the refusal first and sets a flag before anything else hears of it. From then on the outbox holds, whatever error the save itself came back with:

- The entry stays, with no attempt counted and nothing moved to the failed list. Later saves queue behind it.
- Once its own sends have settled, the tab gives up the sending role, so a newer tab can send.
- After the reload, the new build sends everything in order, with the same idempotency keys.

A held save is still in the old shape, and the new app's number gets it past `fv_require_app`. So each migration that uses these must say what the new app does with entries an older app queued: send as is, or rewrite them in the send path. To make that possible each entry now keeps `app`, the number of the build that queued it; none means 0.

If a function asks for a number the app already has, reloading can't help (a stub reached by an old entry nobody rewrote). The app then treats the 503 as any other: the save stays and retries.

### 4. The reload

`shared/app-old.js` acts on the flag.

- **A background tab reloads by itself:** hidden, just shown again, or not touched since it opened. It waits for a save on its way, typed text, a focused field, an open dialog, a failed write, an outbox not yet loaded, a full device, and saves held for the sign-in check.
- **Held saves don't block it.** A held `push()` never settles, so the app's count of unfinished saves stays above 0 for good. The reload ignores that count and uses its own: requests to Supabase that write, counted in the client's `fetch`, and Student Cards' calls to its edge function.
- **A tab in use shows a small card.** Colin's call, Dec 16.
- **It never loops.** It reloads by itself once per tab for each number (`sessionStorage`). If the fresh page is refused too, only the card and the dot remain.

The login and health pages have no outbox and no card. They reload once.

## What the Teacher Sees

Usually nothing: the tab was in the background and is current when they return. In a tab they are using, one card, clear of the controls, on the desktop and the phone:

> **FullVision Was Updated**
> Reload to finish saving. Changes waiting to save are kept on this device.
> **[ Reload ]** Later

- It does not block the page. They can keep marking, and each save is kept.
- The second sentence shows only when saves are waiting. With none it reads "Reload to keep saving." Report issues and scan labels save directly, not through the outbox. One of those that is refused is not kept; its own screen says it failed, and the card claims nothing about it.
- On a full device it reads "This device is full, so some changes are only in this tab. Copy them before you reload."
- Reload first leaves the field in use, so its value is saved or queued. If typed text or an open dialog remains, the card says "Finish what you are writing, then reload." and a second press reloads anyway.
- Later puts it away for that number. The dot stays red.
- The sync dot is red and reads "FullVision was updated — reload to save your changes", or "FullVision was updated — reload it" with nothing waiting. A click does what Reload does.

The card is about the app's version, not a failed sync, so it keeps CLAUDE.md rule 5: no count, no list of saves.

## Each Case

| Case                            | What happens                                                                                                                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offline                         | No call, so no refusal. Back online, the first refused send holds the rest, and the page reloads or shows the card.                                                                                       |
| Phone app from its saved copy   | The same. Opened online, it already gets the newest page.                                                                                                                                                 |
| Two tabs, one old               | The old tab stops sending and the new one takes over. The old one shows the card or reloads in the background.                                                                                            |
| Two old tabs                    | Each learns it from its own refusal. The first to reload sends for both.                                                                                                                                  |
| Demo Mode                       | No server calls, so no refusal and no card.                                                                                                                                                               |
| Photos waiting to upload        | The photo queue keeps and retries a 503. Files go to Storage, which is not covered.                                                                                                                       |
| Student page                    | Not covered. It talks only to `student-submit`, which signs in to Postgres itself. An edge function keeps answering the page already open, as now.                                                        |
| Teacher calls to edge functions | Not covered: Student Cards (`teacher-cards`), and a kept Word file and the removed-files sweep (`student-submit`). They don't use the Data API. Those functions must keep taking what the open app sends. |

## What Could Still Go Wrong

- **Copies released before this** keep a refused save and retry it, but show "Syncing..." with no card, and won't reload themselves while it waits. An old tab can also hold the sending role and keep a newer tab's saves waiting until it is closed. Nothing is lost. The first use should wait about two weeks after this release.
- **A direct save that is refused** is not kept, as with any other failure of one today.
- **Text typed but not saved** is lost if the teacher presses Reload twice. An automatic reload never does this.
- **Going back to a release below N** makes the changed functions refuse it. Those saves are held, not lost.

## Proof

- **SQL rehearsal** on a rebuilt PostgreSQL 17, with a test function and a stub: each kind of header, no headers at all, run twice, the undo.
- **Unit tests:** the hold (every entry kept, in order, no attempt counted, whatever the error; the sending role given up only when its own sends settle), what blocks a reload, once per number, the dot's words, `FV_APP_LEVEL` against the migrations.
- **A browser spec** with a fake server that refuses as PostgREST does: the card, Reload, each save sent once by the new page; the hidden tab; the phone.
- **Not provable here:** PostgREST itself is not installed, so how it words the 503 is taken from its documentation until the first use.
