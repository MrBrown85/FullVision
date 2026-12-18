# A Version for Every Score

Parked. Waits on a count (`DECISIONS.md`, "Older scores landing over newer ones: measured before anything is built", 2026-11-13).

**The problem.** The server keeps no record of when a score part last changed: every one-cell score write overwrites by student and work, and the last call to arrive wins. A laptop offline with scores waiting, while the same cells are scored on the phone, sends its older scores over the newer ones when it reconnects.

**What waits.** The app counts these overwrites (`shared/overwrite-count.js`) and sends the count to Sentry. If the count stays near zero, nothing is built. If not, the design comes back with the nine changes its independent review asked for (draft PR 1361, closed).

**The design, in one paragraph.** A timed write carries how long ago it was made (`p_ago_ms`) and a random id for the browser (`p_writer`). The server works out the made time on its own clock and keeps, for each part of a cell, the made time and browser of the last timed write. A timed write loses only to another browser's later one; a browser is never refused against itself; an untimed write (every build before this) is applied as today. A device whose clock moved more than 30 seconds while a write waited sends it untimed. The full text, with its cases, database change, build steps and the questions for Colin, is in git history (`git show e285f20a8:docs/plans/score-version-design.md`).
