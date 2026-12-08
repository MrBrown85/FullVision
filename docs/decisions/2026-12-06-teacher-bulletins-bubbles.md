# The Teacher's Bulletins on the Phone Are the Students' Bubbles (2026-12-06)

Where Post a Photo and Write a Bulletin sit (point 2) is superseded by `2026-12-06-bulletin-buttons-pinned.md`: they stay above the tab bar.

Colin, Dec 6 2026, from the Teacher Bulletins board (https://claude.ai/artifact/6C2XptZAHKqgtu9UhpW8Fc): of A (cards, as built on his Nov 24 call), B (the students' bubbles) and C (bubbles sent like Messages), he chose B, "add the counts to the board and build B". It replaces the Nov 24 cards on the phone; the desktop's Bulletins page is unchanged.

1. **Drawn by the student page's own code.** Each bulletin is `s/bulletins-view.js`'s bubble, as Preview as Student draws it: every one seen, no New line, the students' reaction buttons pressed by nobody and not pressable. The teacher sees what students see, so the two cannot drift apart (`teacher-mobile/bulletins-bubbles.js`).
2. **Oldest at the top, opened at the newest.** Day headings as everywhere else (Today, Yesterday, the weekday, then the date). The tab opens at its end, with Post a Photo and Write a Bulletin under the newest bubble, as a message is written under the last one; a feed already scrolled is left where it is, and one at its end stays there when a bulletin comes in.
3. **The active reminder's amber bar** is held under the top bar, as on the student page, without the tick that hides it (the tick is the student's).
4. **Under each bubble, the teacher's line:** "8 Not Seen" (or All Seen) as one button, read out in full and opening who has seen it; with Reactions on, the counts in the desktop's words ("14 Got It · 2 Have a Question", `bulletinReactionText`). One still on the phone says Not Sent Yet, with Take It Back. No count or name is drawn on a bubble.
5. **Who answered what is in the Seen sheet,** Have a Question first, then Got It and Done, each with its names, as the desktop's panel lists them.
6. **A page of a file opens full size** in a sheet, the student page's own viewer; a link opens the site.
7. **Dark mode:** the student page is light always; on the teacher's phone the bubbles follow the phone, with dark greys and a dark amber for a reminder (`teacher-mobile/bulletins-bubbles.css`).

Not changed: what students see, the desktop page, Post a Photo and Write a Bulletin themselves.
