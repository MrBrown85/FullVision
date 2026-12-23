# The Rebuilt Gradebook: Marking, Undo, Keys and Look (2026-12-22)

Colin's answers to the questions the catch-up left open, the five in `docs/plans/gradebook-parity.md` among them. Each is for the rebuilt web page and the Mac and iPad app; today's pages stay as they are unless a point says so.

## Marking and Undo

1. **Clear Score on work marked Missing or Excused is refused, with a message** to take the status off first. Today's page clears the score underneath and keeps the status.
2. **⌘Z skips an edit that changed nothing** and undoes the last real change. Today's uses that ⌘Z up.
3. **⌘Z after Undo Marking Blank Cells goes one step further back.** Today's does nothing.
4. **Undo looks only at the score that was edited,** as today. Another competency on the same work changing since does not refuse it. For an edit of the whole work (Clear Score, or one score given to every competency) this differs from today's page on purpose: today's Undo does nothing once any row of the work has changed. Colin, Dec 23, asked whether Undo should still bring back cleared marks when a criterion that was already blank has since been marked on another device: "Yes, and keep the new mark." When the newer mark is on a row the edit did change, Undo still does nothing.
5. **A number typed into a Scores box is saved even when the box already held it:** a cell showing 2.7 from 3, 3 and 2, with 3 typed, becomes 3, 3 and 3. Return on a box nobody typed in still saves nothing.
6. **There is Redo, ⌘⇧Z,** on the web and in the Mac's Edit menu. It changes marks, so Colin sees it working before it merges. As built, for him to check: Redo of Clear Score, or of one score given to every competency, does nothing when a row of that work has a newer mark, tick or comment of its own, even a row that edit had not changed: Clear Score takes a row's comments too, so a newer one would be lost.

## Keys and Menus

7. **Competencies has the same menus as Scores** on a score and on a column.
8. **Tab on the last cell of a row leaves the grid** in both views.
9. **Typing down a column starts with a double-click on its title, and nothing else,** as today.
10. **The Mac keeps slanted titles** in Scores.

## Look

11. **The Developing and Proficient tiles are darkened until a white number on them meets the accessibility standard** (4.5 to 1; they were 3.1 and 4.0). `shared/tokens.css` holds them, so today's pages change with the next release too.
12. **Three one-offs are matched exactly, not replaced with the app's standard values:** Newest First's blue when pressed, the shadows of the name card and the code tip, and the Filter button's grey under the pointer.
13. **"3 Missing", with a capital,** on the average card and in Class Results.
14. **The sidebar's search box takes the Gradebook's look.**
15. **Buttons that do the same job are identical.** The close button is the 36 px rounded square on both Class Results and Add Observation.
16. **Gaps and padding move onto the 4 px scale.** Colin sees before-and-after pictures of the page first.
17. **A Class Average with no grades shows a dash.**
18. **In Class Results' dots a bonus score is stacked above the full-marks dots,** not drawn over them.

## Speed, the Database and the Mac App

19. **A typed mark shows within 0.1 s on a slow school laptop,** a computer about four times slower than Colin's Mac. The test measures at that speed.
20. **The live database gets an index for the class list** (`course.teacher_id`, archived classes included), tested on a copy first. It changes no data.
21. **The Mac app's errors go to their own Sentry project.**
22. **Teachers get the Mac and iPad app from the App Store, through TestFlight first.**
