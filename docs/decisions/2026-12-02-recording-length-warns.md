# A Recording Warns at Maximum Length and Never Stops (2026-12-02)

Colin, Dec 2 2026, after a council reading of the open question in `docs/plans/student-work-card-plan.md` ("Does a recording stop at Maximum Length, or only warn?"): "Yes, warn only".

1. The teacher's Maximum Length (`recording_minutes`, with `recording_minutes_per` for pairs and groups) is a limit the student is warned about, never one that stops them. A recording never stops on its own because of its length.
2. On Record Here the line beside the timer reads "Up to 5 min" ("3 min 8 sec left" when earlier parts already count). In the last 20 seconds it counts down ("20 seconds left"). At the limit the timer turns orange (`--sp-amber`, the big timer and the one in the top bar while the script shows) and the line reads "You reached 5 min. You can keep going.", then "2 min past 5 min. You can keep going." Words for a Grade 8 reader with little English: no clock times in a sentence, nothing that says stop. A polite live region says the 20-second warning and going over once each (`s/rec-limit.js`).
3. "In All" counts the group's parts together and "Each Student" the student's own, as the length card on Your Recording already does, with parts still going up (each counted once: by its take until its saved part is in the list) and less a part being recorded again.
4. Wherever the teacher sees a recording's length (the grader's player and its chip line, the Assignments page's player and its bar, the phone grader), a recording past the limit reads "6:40 (1:40 over)", in plain text (`shared/recording-over.js`). It is held against the piece's Maximum Length as it is now, not as it was when the student recorded. For "Each Student" on a pair or group the whole recording's length is shown as it was.

What it does not change: stopping, uploading, splitting and sending a recording; anything stored; grading. The printed Feedback Pages line ("Recording · 8:57 · 3 Parts") is the student's and stays as it was.
