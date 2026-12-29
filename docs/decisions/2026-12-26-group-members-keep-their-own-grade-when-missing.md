# Group Members Keep Their Own Grade When Missing (2026-12-26)

For the new data layer. Today's app keeps its own way until the switch.

1. **A member with a grade of their own who is marked Missing or Excused keeps it,** and moves to Graded Separately. Before, it was cleared, and the group's grade took its place when the status came off.
2. **When everyone in a group is Missing or Excused, the last one marked keeps the group's grade on their own mark,** so it can show "Excused · 8 of 10", as for a student working alone. Before, it was set aside out of sight.

Why: the first way could lose a grade, and the second follows `2026-12-16-status-on-scored-work.md`: a score already there stays. Both change what `2026-12-02-group-rows-and-student-rows.md` built for Missing and Excused; the rest of it holds.
