# The App Icon Count (Badging API and Web Push)

Colin, Nov 30: the home-screen icon carries a number. The teacher's is To Grade ("4"). A student's is everything new for them: work marked Missing, work posted, a bulletin or announcement, returned work. He chose live push, then, told that every push on iPhone must show a notification (WebKit revokes a subscription after three silent pushes), chose **push, count only**. Later the same day he ruled push out for students (call 5): a student's icon is set when they open their page.

## Colin's calls

1. **Live, by push.** The number changes while the app is closed.
2. **Count only.** A notification says a number and nothing else: "4 to grade" (teachers only; call 5). No names, no class, no assignment title. Title: "FullVision".
3. **Quiet.** One notification on the phone at a time: each carries the same `tag` and replaces the last. At most one push per phone every 15 minutes, and only when the count went **up** since the last push. A count that goes down is not pushed (that would be a buzz for nothing); the app sets the lower number the next time it is opened.
4. **Turned on by the person.** iPhone ties the icon number to the notifications permission, and asks only after a tap, only in the installed home-screen app. Nothing asks on its own.
5. **Push is for teachers only.** A student's sign-in ends at midnight (and after 15 idle minutes), and Colin chose not to tie push to the card. A student's icon number is set when they open their page and stays until they open it again. Their switch stays, because iPhone still needs the notifications permission before an icon carries a number; it only asks that permission.

## What the number is

- **Teacher:** To Grade summed over every class the teacher owns, exactly as `GraderWork.classWorkCounts(cid).tograde` counts it (shared/grader.js, `workStateOf`: revisions, drafts, returned, Send Work and the build switch, Students Send, One per Group counting once, Missing and Excused). The app, when open, sets the icon from its own count; the server's count is a port of the same rule and a parity test holds them together over `tests/fixtures/grade-state-cases.json` and a class using every kind of work.
- **Student:** set by the student page when it is open, never pushed (call 5), from the numbers it shows: every class's `to_do` on the device's session (Switch Class's "3 to do": Missing, and posted work never returned and not Excused) + returned work not yet seen in the class open (the page is told only that class's) + bulletins not yet seen in every class (Switch Class's "2 new"). Posted work is counted through `to_do`.
- 0 clears the icon (`clearAppBadge`).

## Pieces

### PR 1: The icon number while the app is open, and the switch (front end only)

- `shared/app-badge.js`: `AppBadge.set(n)` / `clear()`, a no-op where `navigator.setAppBadge` is missing or the permission is not granted. Never throws.
- Teacher (desktop and phone): set after the class bundles load and whenever To Grade changes (the phone's `syncTabBadge` is the existing hook; summing needs every class's counts, so use what is loaded and say in the PR what a not-yet-loaded class does).
- Student page: set from the page's own counts after sign-in, each time the page is drawn, and when the student leaves it.
- **The switch.** Teacher: in Settings (the phone's Settings, the desktop's account menu), "App Icon Count" with the hint "Shows how much is waiting to grade on your home-screen icon." Student: in the student page's Settings, with the hint "Shows how much is new for you on your home-screen icon each time you open FullVision." The switch is drawn only where it can work: an installed home-screen app (`display-mode: standalone`) with `Notification` and the badge, and for the teacher's `PushManager` too. Turning it on asks the permission (on the tap); a teacher's then subscribes (PR 3, folded into PR 1). A student's only asks; once the permission is given it is On at every sign-in, and Off is kept for that session only. Denied: the switch goes back off with the plain line "Notifications are off for FullVision in your phone's Settings."
- No student page service worker (call 5). The root `sw.js` gets the push and notification-click handlers.
- Push handler: inside `event.waitUntil`, with no branch that can skip it, `showNotification('FullVision', { body: 'N to grade', tag: 'fv-count', badge, icon })` and `setAppBadge(count)` (or clear at 0). Click opens or focuses the app at its start URL.
- Demo Mode: the on-open number works; the teacher's switch is drawn but says push needs a signed-in account (no server in Demo).

### PR 2: The server (migration, edge function, cron)

- **Table `push_subscription`**: id, `teacher_id`, endpoint (unique), p256dh, auth, created_at, last_count, last_pushed_at, failures. In `public`, RLS on; teachers through RPCs only. No student rows (call 5).
- **RPCs** (idempotent, `p_idempotency_key`): `save_push_subscription`, `delete_push_subscription` for the signed-in teacher. Sign-out (the teacher wipe) deletes the row.
- **Count in SQL**: `fv_teacher_to_grade(teacher uuid)` (the port above), not callable through the API.
- **Sender**: a new edge function `badge-push`, refusing to run outside `ca-central-1` like `student-submit`. pg_cron every 2 minutes calls it through pg_net with a Vault secret, the photo-sweep pattern (migrations/2026111140_photo_lifecycle.sql, section 6), including "a call that fails is seen". The function asks one SQL function for the subscriptions due (count > last_count and last_pushed_at older than 15 minutes, or never), sends each an encrypted Web Push (VAPID; payload `{count, kind}`; TTL 1 hour; urgency normal), records last_count and last_pushed_at, and deletes the row on 404/410. A count lower than last_count updates last_count without a push, so the next rise is pushed.
- **Keys**: VAPID private key a function secret (`BADGE_PUSH_VAPID_PRIVATE`), public key a constant in the client. Web Push library pinned and named in the PR.
- **Privacy**: rows stay in ca-central-1. The payload is encrypted to the phone's own key (RFC 8291), so Apple's and Google's push services carry it without reading it; they see only that a push went to a device. `docs/` privacy wording gets a line.

### PR 3: Wire the switch to the server (folded into PR 1, #2083, Nov 30)

Colin approved the whole of it for one release on Nov 30, so this went into PR 1's pull request instead of its own. The server's public VAPID key is one constant in `shared/app-badge.js` (`VAPID_PUBLIC_KEY`).

- On: after the permission, `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` on the site's worker (`sw.js`), then `save_push_subscription` through the data layer's write path (the outbox, `p_idempotency_key`, CLAUDE.md rules 5 and 7). A subscription made with another key is replaced.
- Off: unsubscribe, then `delete_push_subscription`.
- Each open with the switch on and the permission given: a missing subscription is made, and one the server has not accepted (missing, changed, or turned down) is saved again. `fv-app-badge-sent` holds the one last accepted.
- `pushsubscriptionchange` in `sw.js` subscribes again with the old subscription's key; the next open saves it, and the old address is deleted when its push service answers 410.
- Sign-out (`shared/supabase.js`) unsubscribes and queues the delete before it waits for the outbox (at most 3 seconds for the worker). Demo Mode subscribes nothing.

## Tests

Unit: the badge module, the switch's states, the push handler always shows a notification. SQL: the parity suite for the teacher count; due and throttle logic; RLS (another teacher's row, the anon role). Browser: the switch is absent in a plain tab and present in standalone emulation; Demo Mode. `docs/testing.md` for the rest.

## Not in scope

Notification text with names or titles; per-class or per-kind settings; email.
