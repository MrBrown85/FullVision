# Pictures of Student Work Kept in Memory

How the teacher's screens load the pictures of student work (the Work tab on a student's page, the Work Wall, the Inbox, the viewer, the phone grader), after Colin found a 34-piece Work tab sitting grey on Dec 10, 2026. In a pull request, not merged; it waits on Colin's review because it changes what the app keeps in memory about students. No grade and no data change; Demo Mode shows its sample files as before.

- **The grey tiles**: the student page draws twice as it opens, and the second draw's pictures were fetched and thrown away. Each answer is now checked against the draw that asked last (`shared/work-thumbs.js`).
- **Kept for the next draw**: every picture is held once for the page, whichever screen asked, and a file is never fetched twice at once (`shared/work-kept.js`). A thumbnail no screen shows any more stays in memory, so another tab and back, another student and back, a filter, or the whole page drawn again asks the server for nothing. On a 34-piece tab one walk through those steps made 238 to 272 requests for 68 files; it makes 68.
- **The limits**: in the page's memory only, never on disk (the fetch is still `cache: 'no-store'`, shown from a `blob:` address). Thumbnails only; a whole page is let go when no screen shows it. At most 400 pictures and 16 MB, oldest first. Ten minutes after it was last shown a thumbnail is let go. One class at a time. Leaving the page, which signing out does, lets go of them all.
- **On screen first**: the thumbnails in the window are asked for first, the rest when those are in or after 1.5 seconds.

Not built: a blurred preview while a thumbnail loads, fetching a student's thumbnails before the Work tab is opened, and keeping thumbnails across a reload (that would write student work to the device, which is Colin's call). When a teacher deletes a student's work, its thumbnail can stay in memory, shown nowhere, for up to ten minutes.

Tests: `tests/work.test.js` (the keep's rules), `e2e/work-thumbs-requests.spec.js` (requests counted on a visit, a redraw, a return visit and in Demo Mode).
