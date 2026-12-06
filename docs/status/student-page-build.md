# The Student Page Build

The student page build (`docs/plans/student-page-build-plan.md`) is built on `main` behind a per-class build switch. Not built: S15 (waits for Colin), S16 (paused), S17 (not in this build) and S18-F2 (waits for Colin).

Typing on a phone (Dec 6 2026): while a text field has the focus on a touch screen, the floating tab bar and the Back, Next and Send rows under a form stop following the screen and sit after the page's last line, so the keyboard no longer hides them behind it or makes them jump over the field; they are pinned again when the field lets go. Ticks, choices and buttons don't count as typing, and a Chromebook or a computer is unchanged. One CSS rule at the end of `s/student.css`; tests in `e2e/student-keyboard-unpin.spec.js` (Chromium and WebKit). Checked on an iPhone 17 simulator with its keyboard accessory bar; the on-screen keyboard itself is checked on a real iPhone after release. Not released.

Is This You? on a phone (Dec 5 2026): the Month picker no longer opens by itself when the screen appears on a touch screen (a keyboard still starts there), and a typed student number signs in even when a birthday is half chosen; the half-chosen birthday is left out (DECISIONS, "birthday or student number"). Tests in `tests/student-card-wired.test.js`, "Is This You? on a phone". Checked on an iPhone 17 simulator. Not released.
