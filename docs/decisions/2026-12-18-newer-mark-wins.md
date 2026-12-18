# The Newer Mark Wins (2026-12-18)

A mark keeps the newer change, whichever device reaches the server last, as goals, comments and class settings have since 2026-12-16 (`migrations/2026121601_newer_change_wins.sql`). Colin, Dec 18: "Build it", after a review found an older offline mark overwriting a newer one.

1. Each part of one student's mark on one piece keeps its own time: the score (level or points, + or −, own total), the status, the Overall Comment, each rubric criterion, each competency and each rubric check box. A change to one part never refuses a change to another, so a Late set on the phone and a level typed on the laptop both stay.
2. A change older than the part's last change is not saved, and is no error. The device that sent it shows the newer mark at its next refresh from the server.
3. Clear, Clear Row and Clear Column keep their time too. Each clears only what is older than it: a mark made before it and sent after it stays cleared, and a mark made after it, even on another device before it arrives, stays.
4. A mark saved before this change counts as made when its row was last written.
5. Not covered, saved as before: the Note for the Report, restoring a backup, and a rubric change moving marks. Their writes give a mark no time of its own, so an older change sent after one of them can still be saved.
