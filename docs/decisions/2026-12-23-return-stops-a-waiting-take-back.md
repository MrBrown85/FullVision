# A Return Stops a Waiting Take Back (2026-12-23)

Take Back on one student's grade waits six seconds for its Undo (`docs/decisions/2026-12-16-take-back-a-return.md`).

1. **A Return of that grade in those six seconds stops the Take Back.** The Return is the newer choice, so the student keeps the grade just returned, and the message closes.
2. **A Take Back waiting on another student goes on.**

Why: in today's Gradebook the student got the new grade and lost it seconds later, and the teacher wasn't told.
