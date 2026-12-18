# Where Each Quiz Type Keeps Its Key and Answers (2026-12-05)

The server stores raw answers and checks their shape; `shared/calc.js` marks them.

1. **Four new kinds, three new columns, one new table:** short, blanks, match, order; `quiz_passage`.
2. **Short Answer (T1).** Accepted answers, spelling switches, others To Assess or wrong.
3. **Fill in the Blanks (T2).** Optional Word Bank.
4. **Matching (T3).** Partial Credit or All or Nothing.
5. **Ordering (T4).** By steps or all.
6. **Number With a Unit (T5).** Unit and Fractions.
7. **Passage (T7).** Its questions stay together.
8. **Text Assessed by Level (T8).** A level 1 to 4.
9. **Once answered, the shape is locked.**
10. **What the student sees.** Never the rules.
11. **Matches and ordering items are always shuffled.**
12. **Count As Right on every kind but Text.**
13. **A picture on any kind (T6).**
