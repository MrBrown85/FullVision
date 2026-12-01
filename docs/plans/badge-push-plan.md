# The App Icon Count (Badging API and Web Push)

Colin, Nov 30: the home-screen icon carries a number. The teacher's is To Grade ("4"). A student's is everything new for them: work marked Missing, work posted, a bulletin or announcement, returned work. He chose live push, then, told that every push on iPhone must show a notification (WebKit revokes a subscription after three silent pushes), chose **push, count only**.

## Colin's calls

1. **Live, by push.** The number changes while the app is closed.
2. **Count only.** A notification says a number and nothing else: "4 to grade" for a teacher, "3 new" for a student. No names, no class, no assignment title. Title: "FullVision".
3. **Quiet.** One notification on the phone at a time: each carries the same `tag` and replaces the last. At most one push per phone every 15 minutes, and only when the count went **up** since the last push. A count that goes down is not pushed (that would be a buzz for nothing); the app sets the lower number the next time it is opened.
4. **Turned on by the person.** iPhone ties the icon number to the notifications permission, and asks only after a tap, only in the installed home-screen app. Nothing asks on its own.

## What the number is

- **Teacher:** To Grade summed over every class the teacher owns, exactly as `GraderWork.classWorkCounts(cid).tograde` counts it (shared/grader.js, `workStateOf`: revisions, drafts, returned, Send Work and the build switch, Students Send, One per Group counting once, Missing and Excused). The app, when open, sets the icon from its own count; the server's count is a port of the same rule and a parity test holds them together over `tests/fixtures/grade-state-cases.json` and a class using every kind of work.
- **Student:** summed over every enrollment on the device's session (a shared iPad can hold more than one card): `to_do` (already in `student_submit._session_classes`: Missing, and posted work never returned and not Excused) + returned work not yet seen (`grade_return.seen_at`) + bulletins not yet seen (the bulletin seen rule). Posted work is counted through `to_do`. The student page, when open, sets the icon from the same numbers it shows.
- 0 clears the icon (`clearAppBadge`).

## Pieces

### PR 1: The icon number while the app is open, and the switch (front end only)

- `shared/app-badge.js`: `AppBadge.set(n)` / `clear()`, a no-op where `navigator.setAppBadge` is missing or the permission is not granted. Never throws.
- Teacher (desktop and phone): set after the class bundles load and whenever To Grade changes (the phone's `syncTabBadge` is the existing hook; summing needs every class's counts, so use what is loaded and say in the PR what a not-yet-loaded class does).
- Student page: set from the page's own counts after sign-in and after each refresh.
- **The switch.** Teacher: in Settings, "App Icon Count" with the hint "Shows how much is waiting to grade on your home-screen icon." Student: in the student page's Settings (DECISIONS left notifications out because they needed a server; this is that server). The switch is drawn only where it can work: an installed home-screen app (`display-mode: standalone`) with `Notification` and `PushManager`. Turning it on asks the permission (on the tap), then subscribes (PR 2's call; in PR 1 it only asks and sets the number). Denied: the switch goes back off with the plain line "Notifications are off for FullVision in your phone's Settings."
- Student page service worker: `/s/sw.js`, scope `/s/`, holding only the push and notification-click handlers (no precache: the student page is not offline today). The root `sw.js` gets the same two handlers.
- Push handler (both workers): inside `event.waitUntil`, with no branch that can skip it, `showNotification('FullVision', { body, tag: 'fv-count', badge, icon })` and `setAppBadge(count)` (or clear at 0). Click opens or focuses the app at its start URL.
- Demo Mode: the on-open number works; the switch is drawn but says push needs a signed-in account (no server in Demo).

### PR 2: The server (migration, edge function, cron)

- **Table `push_subscription`**: id, exactly one of `teacher_id` / `device_session_id` (the device's session; cascade on its delete), endpoint (unique), p256dh, auth, created_at, last_count, last_pushed_at, failures. In `public`, RLS on, no policy and no grant for the student side; teachers through RPCs only.
- **RPCs** (idempotent, `p_idempotency_key`): `save_push_subscription`, `delete_push_subscription` for the signed-in teacher. Students through new `student-submit` routes `push-subscribe` / `push-unsubscribe`, bound to the live device session. Sign-out (teacher wipe, student card sign-out) deletes the row.
- **Counts in SQL**: `fv_teacher_to_grade(teacher uuid)` (the port above) and `student_submit._device_new_count(session uuid)`. Neither is callable through the API.
- **Sender**: a new edge function `badge-push`, refusing to run outside `ca-central-1` like `student-submit`. pg_cron every 2 minutes calls it through pg_net with a Vault secret, the photo-sweep pattern (migrations/2026111140_photo_lifecycle.sql, section 6), including "a call that fails is seen". The function asks one SQL function for the subscriptions due (count > last_count and last_pushed_at older than 15 minutes, or never), sends each an encrypted Web Push (VAPID; payload `{count, kind}`; TTL 1 hour; urgency normal), records last_count and last_pushed_at, and deletes the row on 404/410. A count lower than last_count updates last_count without a push, so the next rise is pushed.
- **Keys**: VAPID private key a function secret (`BADGE_PUSH_VAPID_PRIVATE`), public key a constant in the client. Web Push library pinned and named in the PR.
- **Privacy**: rows stay in ca-central-1. The payload is encrypted to the phone's own key (RFC 8291), so Apple's and Google's push services carry it without reading it; they see only that a push went to a device. `docs/` privacy wording gets a line.

### PR 3: Wire the switch to the server

The switch's on/off calls PR 2's subscribe and unsubscribe; resubscribe on `pushsubscriptionchange` and when the app opens with permission granted but no row.

## Tests

Unit: the badge module, the switch's states, the push handler always shows a notification. SQL: the parity suite for the teacher count; the student count against `_session_classes` and the seen rules; due and throttle logic; RLS (another teacher's row, the student role). Browser: the switch is absent in a plain tab and present in standalone emulation; Demo Mode. `docs/testing.md` for the rest.

## Not in scope

Notification text with names or titles; per-class or per-kind settings; email.
