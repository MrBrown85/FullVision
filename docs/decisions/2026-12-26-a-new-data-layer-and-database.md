# A New Data Layer and a New Database (2026-12-26)

Point 1's grade code: superseded by `2026-12-27-grade-code-rewritten.md`.
Point 4: superseded by `2026-12-27-switch-on-a-full-comparison.md`.

Colin: "rebuild the data layer from scratch, then map everything out for current users, bring all of their data into the new database, test the shit out of it, then replace the old database." Replaces "The data layer may be tidied, not rewritten" in `2026-12-21-rebuild-in-react-and-swift.md`, and brings points 1, 2 and 4 of `2026-12-17-five-structure-changes.md` into this work, ahead of the switch.

1. **Kept:** the grade math (`shared/calc.ts`), the device before the server, a save sent twice counts once, the newer mark wins, and the database deciding who sees what.
2. **Everyone moves on one day, once,** to the React app and the new database together. Today's app closes that day. It is built before other teachers get the React app.
3. **Everything a teacher or student can see comes across,** and printed cards keep working. The automatic tests' classes and the save records behind the scenes stay behind.
4. **The two databases run side by side first.** Teachers save to the old one only; the new one gets a copy of every change, and the two are compared every night. They are aligned after two school weeks of real marking with no difference. Any difference starts the count again.
5. **The switch is in a school break,** never near report cards.
6. **The way back:** for a month after, the old database gets a copy of every change. Then it is locked until the end of July 2027, and deleted only on Colin's word.
7. **The student page and both iPhone apps** are ready on the day. The Mac app waits until after it.
8. **A class can hold more than one adult,** to view or to edit. No screen offers it yet.

Still Colin's, each when it comes up: creating the second database, anything added to the live one, the first copy of real student data, what teachers are told, the day itself, and any delete.

Why: a mark lives in several copies that must agree, and most of the marks nearly lost were lost there.
