# A Student Made Offline Waits in Their Pair or Group Save (2026-12-02)

From the brief for the fix to the gap `docs/status/graded-for.md` recorded under PR 2233; the change waits on Colin's review in its pull request, since it changes what is sent for pair and group pieces.

What was wrong: CLAUDE.md rule 6 says a local-shaped id reaching the database is a bug. A pair or group formed with a student whose create had not landed (made offline, or just made and still in flight) went to the server in `save_collab` with the student's local id inside `p_config`, because the outbox's id walk (`_mapIdParams` in `shared/data.js`) read only top-level parameters and `p_config` is jsonb. The save did not wait for the student, was not re-keyed in the outbox, and the pieces on the device kept the local id after the student landed, so the student was not found in their own group there: the group's grade did not copy to them, and their `apart` entry was dropped at the next save.

1. One mechanism for a student id on a pair or group piece, wherever it sits: the pair and group lists, Graded Separately, the excluded list, and the keys of `groupGradeAside` and `apart` (`_collabStudentIds`, `shared/data-group-rows-set.js`). The outbox walks `save_collab`'s `p_config` with it, as it walks a top-level student id: a save naming a student whose create waits carries `blocked_on` and goes after the create, with the server id put in by the outbox's rewrite; a direct send resolves a swap the page already knows.
2. When the student lands, every piece on the device takes the server id in the cache, its saved copy and the server baseline together (`_rekeyField`), and nothing new is sent. Another tab receiving the re-key brings its memory in line and sends nothing.
3. Member order in every list is kept, so a group's grade is drawn from the same member as before.
4. A student as a key of `apart` goes by this mechanism, not PR 2233's: it is no longer left out of the save while their create waits, and no second save goes when they land. A criterion or competency made offline in `eachStudent` or `apart`'s rows stays as PR 2233 has it (left out of the save until it lands, then saved once).
5. A student whose create fails for good takes the `save_collab` waiting on them into the dead letter, as it does a score write waiting on them.

What it does not change: the grade math (`shared/calc.js`), which member a group's grade is drawn from, or any screen. Local ids already stored on the server in `collab_config` are not repaired; no migration was written.
