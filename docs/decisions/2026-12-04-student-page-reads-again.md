# The Student Page Reads Itself Again When the Student Looks Back (2026-12-04)

Colin, Dec 4 2026, asked whether student pages not updating in real time was by design. It was not written down anywhere: Assignments and My Learning were read once, when the page opened. After comparing Google Classroom, Canvas, Seesaw and Teams (each tells the student with a notification and shows the new grade when the page next loads; none was found to update an open page by itself), he said "yes" to reading the page again when the student looks back, with no timer.

## What was decided

1. **Read again when the student looks back.** The page (the `page` route, the same read that opens it) is asked for again when the student comes back to the browser tab (it is shown again, or its window gets the focus back) or presses Assignments or My Learning, once what is on screen is more than 20 seconds old.
2. **No timer.** A class of 30 on a timer would ask about once a second all period. Asked when they look, a change shows when the student would notice it.
3. **The student's place is kept.** The tab, To Do or Coming Up, the piece picked on a Chromebook, the scroll and the focus stay as they were. Nothing is drawn while a finger is down or while the student is typing, and a read that lands after the page has moved on (another screen, another class, a sign-out) is dropped.
4. **A failed read says nothing.** No internet or a server error leaves the page as it was (sync problems show only on the sync dot, CLAUDE.md rule 5; the student page has none). A read that says the card was replaced, has expired or the class is closed signs the student out, as opening the page would.
5. **Reflect follows the same rule.** Its tab already asked again after 20 seconds; that rule moved into `s/page-reread.js` so the three tabs work one way. Bulletins keeps its own (every 30 seconds while it shows, `s/bulletins.js`).
6. **Demo Mode asks nothing.** There is no teacher to change anything.

## What it does not change

How the page is drawn, what it shows, and the first read when the page opens. The quiz list is still asked once, when the class opens (`s/quiz.js`): a quiz posted mid-class shows as a card when the page is read again, without its quiz buttons until the student opens the class again. No notification is sent; the App Icon Count (Nov 30) is still planned, not built.
