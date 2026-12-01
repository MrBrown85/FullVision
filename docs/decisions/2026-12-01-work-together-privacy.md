# Work Together: Nobody Is Put in a Group Without Their Own Act (2026-12-01)

The coordinator's decisions on the independent review of pull request 2110 (Work Together's database), made for privacy first. The BC Privacy Commissioner's line: a student's work is not disclosed to another student without that student's own act. In a group, every member sees the group's work, so joining a group is that act and nobody else may do it for them.

## What was decided

1. **Same Group as Last Time asks; it does not add.** The group is made with only the student who tapped it. The others from their last group are invited: they are listed (`invited: true`) but are not members. They are not on the piece's groups (`collab_config`), they see no one's work and no one sees theirs, until each accepts (`TeamData.accept`, the limits and refusals of a join) or declines (`TeamData.decline`). An invited student sees `invite: { from, members }`.
2. **A student who has already sent work on the piece cannot start, join or accept** (`already_sent`). They Unsend first. This keeps a joiner's earlier sent work, or the members' earlier sent work, from becoming visible to students who were not in the group when it was sent. Recording parts not yet sent go with the student into the group, as artboard 60 tells them.
3. **Once a piece is closed, nobody leaves or is removed** (`closed`), **and a graded student is never taken out** (`graded`): graded students stay where they were, as in Change Groups.
4. **The teacher OKs the group they saw.** `answer_team_request` takes the `asked_at` the teacher's screen showed and refuses with `changed` if the group has changed since (someone joined, so it asked again). `TeamRequests.answer` passes it; `okAll` passes each group's.
5. **One lock order.** Every path that changes a piece's groups takes the class's lock first (`_grade_return_lock_first`), including the teacher's own save of the groups, so a student's join and a teacher's save cannot deadlock.
6. **A student-made group keeps its place in the piece's group list**, so the teacher's "Group 3" stays Group 3 when another group changes.

## Known gap

A teacher's device that has no server copy of a piece (an old offline session) and saves it as Individual takes the students' groups off the piece: the guard reads Individual as the teacher's own choice. It is rare because a class's pieces are read from the server each time it opens, saves wait in the outbox behind that read, and Individual is a deliberate switch in the assessment form. The students' own submissions are untouched either way; only the grouping goes.
