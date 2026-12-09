# Quiz Types: the Review's Fixes

What an independent review of the question types (T2 to T8 and H3 Corrections, at 59ac5a2e6) found and how each was fixed, before the `quizTypes` build switch turns on. In a pull request, not merged. No migration and no edge function change: the server's rules already agree with each fix.

- **Corrections on a Number With a Unit**: Fix It reads what is typed as the quiz reads the answer (the unit beside the box, the full keyboard, "= 2.25" under it), and `calc.js` marks the fix with `quizNumberResult`, so "2.25 cups" and "9/4 cups" are right fixes and, with Unit Required, "2.25" is not. An answer given points by hand is never fixable, whatever its kind, as the server's `_fixable` (2026120802) already says.
- **Matching reopened with a shared match**: rewording one of two pairs that share a match (Matches Can Repeat) gives the new match an id of its own, so the save is no longer refused; once answered, the Quiz Creator says beside the pairs why that reword cannot be saved.
- **Number With a Unit once answered**: a saved unit can be reworded but not removed, and Fractions Accepted saved on stays on, its switch locked, so typed answers such as "9/4 cm" never turn Wrong. Before answers, Fractions Accepted no longer drops by itself when Within is typed.
- **Class Results by Question**: Most Picked Wrong counts only answers marked Not Right (a Short Answer To Assess is not one). A question by level names each level beside its count, on a line under the bar; No Answer is grey; the legend names the four levels and No Answer.
- **Passage**: Hide Passage wraps its words inside the returned view's block at 246 px rather than running out of it.
- **Matching on the student page**: an item whose match was taken by another says so under its drop-down, in a status a screen reader reads.
- **By Level needs a competency**: the Quiz Creator stops the save and says so beside the Competency menu.
- **No grey words in the new editors' boxes**: Within no longer shows "Exactly" (an empty Within is exact, as the chip beside it says, "Accepts 2.25 Only"), Unit no longer shows "None", and a Passage's Title and Text are named by labels above their boxes rather than by grey words inside them.
- **Icons**: the quiz screens' 16 px line icons and the Ordering grip come from one helper in `shared/html.js` (`icon16`, `ICON16_GRIP`).

Not fixed here: a returned quiz's Your Result level word ("Developing", 30 px) ran past a 246 px screen at the Large and Larger Text Sizes in a wide font (`s/page-view.css` `.sp-fb-big`); it is the feedback card every returned piece shares, not the quiz's. Fixed after, with the Quiz Creator's last placeholders: `docs/status/quiz-editor-labels.md`.
