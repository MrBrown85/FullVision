# The Student Page Reads Itself Again

Assignments and My Learning are read again when the student comes back to the browser tab or presses one of them, once what is on screen is more than 20 seconds old (`docs/decisions/2026-12-04-student-page-reads-again.md`). Work the teacher returned or posted meanwhile shows where the student is: same tab, same To Do or Coming Up, same scroll and focus. No timer, no notification. Reflect's 20-second read on its tab moved into the same file.

`s/page-reread.js` asks the `page` route through `StudentPage.askClass` (now listed in `CLASS_ROUTES`) and draws the answer with `StudentPage.whenFree`; `s/app.js` hands it the row watcher and Reflect's read (`StudentPage.reread`). A failed read changes nothing; a card replaced or expired, or a class closed, signs out as opening the page does. Demo Mode asks nothing. `e2e/student-page-reread.spec.js` (Chromium and WebKit). On `main` once its pull request merges; not released.

Not built: the quiz list is still asked once per class open, so a quiz posted mid-class gets its quiz buttons only after the student opens the class again.
