# The Teacher's Phone and the Student Page Are One Family (2026-12-06)

Colin, Dec 6 2026: "bring them into design alignment as much as possible." They differ only where the jobs differ.

1. **One token file**, `shared/tokens.css`, holds every colour, size, radius and motion token for the desktop, the phone and the student page. The student page stays light in dark mode.
2. **Buttons by role.** A screen's one main action is 50 px tall, an action inside a card 44 px; a second button is blue-tinted. No full pills.
3. **Statuses are coloured words** ("16 Not In"), not chips that look like buttons, on the phone too.
4. **Cards stand on a shadow alone**, with no hairline edge.
5. **One Settings sheet:** a grabber, the title at the left and Done at the right.
6. **One word for signing out: Sign Out**, on the student page too (it said Log Out).
7. **One way to word a day:** Today, Yesterday, weekday, "Fri, Dec 4" (with the year when not this year), on the phone, the student page and the desktop's Bulletins.
8. **One motion:** a pressed button dips (scale 0.97, 100 ms); a screen opens and closes in 220 ms.
9. **The Students card's headline is drawn as My Learning's.** Its line is removed by `2026-12-06-no-this-year-so-far.md`.
10. **The top bar of each tab's first screen has the class name at the left**, with the Demo pill, sync dot and ⋯. A screen opened over a tab keeps Back and its centred title.
11. **A tap on another tab slides the page** (280 ms) under a still top bar. No swipe between tabs: a sideways swipe already means the next student.
12. **The teacher's Bulletins tab is the students' bubbles** (`2026-12-06-teacher-bulletins-bubbles.md`).

Kept different on purpose: figures on teacher screens and words for students; no unread dots for the teacher; the teacher's tools (sync dot, ⋯, filter, Demo pill).
