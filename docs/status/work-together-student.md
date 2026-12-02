# Work Together, the student's screens

Built (slice G2 of `docs/plans/audio-submissions-plan.md`), behind the build flag `workTogether`, on by default since Dec 1 2026 (not yet released), the teams database being live.

- Send Your Work: a Work Together block (artboard 69) with Start a Group and Join With a Code, and "Your teacher says OK first." when the setting is Yes, With My OK. There is no Same Group as Last Time (Colin, Dec 1). It shows when `TeamData.get` says the student can start a group or is in one.
- The group's screen (59 and 70): the four-letter code, In Your Group with Remove on everyone but you, Add Our Work (or Start Recording Together on a piece that takes a recording), Leave the Group; the amber wait and "You Can Start Now" while the teacher has not answered. It reads `TeamData.get` every 3 seconds while open.
- Join With a Code (60): four boxes, letters only, a pasted code works, plain sentences for wrong code, full, closed, too many tries and already sent; "You Already Have N Parts" when a recording is started.
- The teacher said No: one line on the group's screen and on the block, each student keeps what they added.
- Files: `s/team-model.js` (pure), `s/team-view.js` (HTML), `s/team.js` (wiring), `s/team.css`. Demo: `/s/#demo-card-team`, `-team-started`, `-team-waiting`, `-team-ok`, `-team-refused`, `-team-closed`.
- Who's Speaking (56) and a group's parts list (55): see `docs/status/recording-group-student.md`.
