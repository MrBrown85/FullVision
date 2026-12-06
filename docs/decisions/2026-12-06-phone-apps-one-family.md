# The Teacher's Phone and the Student Page Are One Family (2026-12-06)

Colin, Dec 6 2026, after a list of every difference between the teacher's phone app (`teacher-mobile/`) and the student page (`s/`): "we want to bring them into design alignment as much as possible." The plan, "one family, two jobs," builds both from the same parts, sizes and motion and keeps a difference only where the teacher and the student do different jobs. He approved it a step at a time ("Yes, start step 1", "Yes, start step 2", "Yes, start step 3").

1. **One token file.** `shared/tokens.css` holds every colour, size, radius and motion token; the desktop, the teacher's phone and the student page load it first. The student page's own `--sp-*` palette is gone. The student page stays light in dark mode through `.fv-light`, on its `<html>` and on the teacher's Preview as Student.
2. **Buttons by role.** A screen's one main action is 50 px tall, an action inside a card 44 px. A second button is blue-tinted (`--btn-tint`, `--btn-tint-text`). No button is a fully round pill.
3. **Statuses are coloured words** on the teacher's phone too ("16 Not In", a result's level or score), as on the student page since Dec 5, not chips that look like buttons. A segmented control's count is plain words beside its name ("To Grade 7") on the iOS grey track.
4. **Cards stand on a shadow alone,** with no hairline edge. A small heading over a group is 13 px, semibold, in `--text-2`, on both.
5. **One Settings sheet:** a grabber, 22 px top corners, the title at the left and Done at the right.
6. **One word for signing out: Sign Out,** on the student page too (it said Log Out). WCAG 3.2.4: one action, one name.
7. **One way to word a day:** Today, Yesterday, the weekday within the week, then "Fri, Dec 4" (with the year when it is not this year), in every list on the phone, the student page and the desktop's Bulletins. The teacher's Last Synced line says the same after its first day.
8. **One motion:** a pressed button dips (scale 0.97 in 100 ms); a screen opens and closes in 220 ms.
9. **The Students card's headline is drawn as My Learning's:** a quiet "This Year So Far" over the level's word.
10. **The top bar of each tab's first screen has the class name at the left,** as the student page's header has it, with the Demo pill after it, the sync dot and ⋯ at the right. A screen opened over a tab keeps Back and its centred title.
11. **A tap on another tab slides the page,** the way the tab lies in the bar, in 280 ms, under a still top bar, as the student page's tabs do (`teacher-mobile/tab-slide.js`). There is no swipe between tabs: a sideways swipe already means the next student on the Students card and in the grader. With Reduce Motion the page leaving fades out over 150 ms.

Kept different on purpose: figures on teacher screens and words for students (`DECISIONS.md`, "Student-facing levels are proficiencies"); no unread dots for the teacher (his Nov 27 call); the teacher's tools (sync dot, ⋯, filter, Demo pill). The dashed Draft mark and the observation tags stay as the desktop draws them.

12. **The teacher's Bulletins tab is the students' bubbles,** his pick from the Teacher Bulletins board (B, Dec 6): `docs/decisions/2026-12-06-teacher-bulletins-bubbles.md`.

What it does not change: the student page's body text, which goes from 15 to 17 px only as the last step, on its own.
