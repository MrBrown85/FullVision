# Where Each Quiz Type Keeps Its Key and Answers (2026-12-05)

The server stores raw answers and checks their shape; `shared/calc.js` marks them. Where the board is silent, quizzes behave as Schoology and Teams quizzes do (Colin).

1. **Four new kinds, three new columns, one new table:** short, blanks, match, order; `quiz_passage`. Marking rules are key data, never sent to a student.
2. **Short Answer (T1).** 1 to 20 accepted answers, with Ignore Capitals, Spaces and Accents. Other answers go To Assess (default) or count wrong. A student's answer is up to 200 characters.
3. **Fill in the Blanks (T2).** 1 to 20 blanks, each with its accepted answers; optional Word Bank.
4. **Matching (T3).** Extra matches allowed, and Matches Can Repeat. Partial Credit or All or Nothing.
5. **Ordering (T4).** Every item placed once. By steps or all.
6. **Number With a Unit (T5).** Unit and Fractions; a missing unit can count wrong or go To Assess.
7. **Passage (T7).** Its questions stay together and in order, even shuffled.
8. **Text Assessed by Level (T8).** A level 1 to 4; a new answer from the student clears it. How a level becomes a grade needs Colin's review.
9. **Once answered, the shape is locked.** Choices, blanks and items may be moved or reworded but not added or removed, and the kind cannot change.
10. **What the student sees.** The question and passage; never the rules, and the key only after return.
11. **Matches and ordering items are always shuffled**, even with Shuffle Choices off, so the order tells the student nothing.
12. **Count As Right on every kind but Text.**
13. **A picture on any kind (T6).**
