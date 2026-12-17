# Dead Leftovers Removed From a Device (the Server Move, Step 4a)

Released Dec 16 2026 in #2761 (merged in #2760). It deletes data from a teacher's device, so it was listed for Colin's review (CLAUDE.md rule 2). Nothing on the server is deleted and there is no migration. The code is `shared/dead-leftovers.js`; the test is `tests/dead-leftovers.test.js`.

Three things an older build left on a device, which nothing reads, are removed from it, never while a save waits in the outbox:

- **The nine old disposition ratings** (`dims`) inside each term rating. A class download saves the class's term ratings without them. A class the server answers "not modified" for keeps them until it is next downloaded whole.
- **The backups taken before old changes of shape** (every `gb-mig-bak-` key), at each start, in Demo Mode too. The three places that wrote one no longer do.
- **Each class's own sentence starters from before Oct 22 2026** (`gb-obs-templates-<class>`), after a class load has brought the teacher's list from the server. A starter the teacher's list lacks is added to it first (Colin's answer 5); the lists are removed by a later load, once the list the server sends holds every one, so a refused add loses nothing. Demo Mode keeps them.

Not in this step: the self-assessments set aside in Step 1 (`gb-core-self-held-`, `gb-goal-dates-held-`) and the load-time sends. Each waits for 30 days of zeros in the daily counts after Step 1 is released.
