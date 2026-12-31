# Decisions, one page for each topic

What holds now, in `topics/`. Each page has the settled rulings on its topic, their limits, what waits on Colin, and what was the build's or the lead's call rather than his. Where the app doesn't do what was ruled, the page says **The app differs**.

- [Grades](topics/grades.md)
- [Assignments and the Grader](topics/assignments-and-grader.md), with rubrics, handouts, group work and Add Work
- [Quizzes](topics/quizzes.md)
- [Classes, the Gradebook and Settings](topics/classes-gradebook-and-settings.md), with the Dashboard and Class Results
- [The Student Page](topics/student-page.md), with cards, handing in and reflections
- [Reports and Comments](topics/reports-and-comments.md), with the comment bank and the BC curriculum bank
- [Observations and Bulletins](topics/observations-and-bulletins.md)
- [The Phone Page and the iPhone Apps](topics/phone-and-iphone-apps.md)
- [Data and Saving](topics/data-and-saving.md), with history, deletion and backups
- [How We Build](topics/how-we-build.md), with who decides, tests and releases

## Looking up an old one

Code comments name older decisions by heading (`DECISIONS.md`, "Undo keeps its second send") or by file (`docs/decisions/2026-12-01-keep-word-original.md`). [`../DECISIONS.md`](../DECISIONS.md) lists each of those with the page it is on now. The old words are in git.

## Adding or changing one

Edit the topic's page in the same pull request as the change. No new file, and nothing in `DECISIONS.md`.

- **Say what holds now,** as a numbered point, with why in a sentence. Rewrite the point it changes; don't add a second one beside it. Quote Colin only where his exact words are the authority. No deliberation, build notes, test lists or status; status lives in `docs/status/`.
- **Whose word it is.** Mark a point that waits on him, or that was the build's or the lead's call.
- **In the pull request,** say what changed and who decided it. Git history is the record of when.
- **Two pages on one thing:** the rule goes on one, and the other names it.

If a decision fits no page, give it a file here, `YYYY-MM-DD-short-name.md`, with `# The Decision's Title (YYYY-MM-DD)` as its first line. `tests/docs-sync.test.js` checks those names, the links here, and that `DECISIONS.md` gains no entry dated after 2026-11-30.

## Citing one

By page and section: `docs/decisions/topics/quizzes.md`, "Corrections". Not by a point's number, which changes.
