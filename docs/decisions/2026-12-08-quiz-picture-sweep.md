# Quiz Pictures Never Saved Are Swept Each Night (2026-12-08)

Follows `docs/decisions/2026-12-08-quiz-pictures.md` point 8.

1. **What is swept.** A picture no question of its quiz names, over a day old, ready or still uploading. Another quiz's question naming it does not keep it.
2. **Never a named picture.** The nightly run never touches a picture a question of its quiz names.
3. **Where.** The nightly photo job, one class at a time; a failure in one class is logged and the rest go on.
4. **How a file goes.** Its file is queued for removal as every other removed file is, and logged against the class.
5. **Locks.** The class's lock first, then the picture rows; a picture another session holds waits for the next night.
6. **A class in the trash** is swept too: its unnamed pictures were never shown anywhere.

No grade, score or question changes.
