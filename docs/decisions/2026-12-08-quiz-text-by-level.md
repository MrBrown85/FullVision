# Text Assessed by Level: Its Grade Rules (2026-12-08)

Built with slice T8 of the Quiz Answers Board build (`docs/plans/quiz-board-build-plan.md`, Stage 4; artboard Types2) for Colin's review: grade math, so it is not settled until he says so in the pull request. The board settles two things: By Level takes the place of the Points stepper (the row reads "By Level", the student sees no points), and it is not offered in a Letter class. The rest was left open, and the coordinating session chose the most cautious reading of each, below. Each rule is one name in `QUIZ_LEVEL_RULES` in `shared/calc.js`, so changing one is a one-line change there.

## What was decided

1. **No points.** A Text question assessed by level is saved worth 0 points and `calc.js` reads it as worth none whatever it holds. It is never in a quiz's earned or possible, a student's score or own total, a Letter class's percent, or a Points-scored competency. Points given by hand and every points override (Change Points, Count As Right, Give Everyone Full Points, Points for This Answer) do not reach it; Doesn't Count and Drop This Question do. Example: six 1-point questions and one by level is a 6-point quiz; five right is 5 / 6 either way.
2. **The competency's suggestion is the average of its pieces, a half up.** On Competencies scoring, each level-assessed question on a competency that has been given a level is one piece; the competency's points questions are one more piece, the level their percent reaches on the class's table, only when there are three or more of them (the plan's decision 4); the suggestion is the average of the pieces rounded to a whole level, a half up (`quizLevelAverage`). One level-assessed question is enough on its own. Examples: 4 questions on a competency, 3 right (75%, Proficient), and the written answer Developing: (3 + 2) / 2 = 2.5, Proficient. Only a written answer, Extending: Extending. 2 points questions (too few) and a written answer Proficient: Proficient, the two left out as now.
3. **Waiting, blank, out.** An answer not yet given a level waits, holds its competency (and, under Best, the try) and counts in To Grade, as a Text answer does. One left blank gives no evidence: it is not Emerging (`level_quiz_answer` cannot level an answer that is not there). Doesn't Count and Dropped leave it out.
4. **Where it is offered.** By Level is offered on Competencies scoring outside a Letter class (`quizLevelOffered`). On Points scoring every competency reads the total, so a level would feed nothing. A question already by level keeps Assessed By so it can be put back to Points. A level confirmed on a Competencies quiz is an ordinary level score, so in a Letter class it reaches the course percent through Counts As, as any level does.
5. **What Confirm stores and the student sees.** Confirm stores a level-assessed answer's marking as `{earned: 0, result: 'level', level: 1 to 4}` (migration `2026120802_quiz_level.sql` lets `confirm_quiz` take it), and `quiz_result` sends its level from the grade's copy, so a level waits for Return as the grade does. The student sees the level's name, coloured, and its descriptor; never a figure.
6. **No existing grade changes.** No saved question has descriptors (live, read-only, 2026-12-08: 0), so every existing quiz marks exactly as before: a competency with no level-assessed question takes the old path in `_quizCompetencies`, and `tests/golden-grades.test.js` is unchanged.

## The calls left to Colin

- The migration and the `student-submit` redeploy, or no per-answer level on the returned page.
- The average in 2, or the stricter rule: suggest a level only when a competency has nothing but level-assessed questions, and the teacher sets a mixed one by hand (`QUIZ_LEVEL_RULES.mixed = 'by_hand'`).
- Whether a blank answer gives no evidence (as built) or counts as Emerging (`QUIZ_LEVEL_RULES.blank = 1`).
- Whether By Level is offered in a Letter class on a Competencies quiz (`QUIZ_LEVEL_RULES.offered`). The board hides it in Letter classes.

## What it does not change

- A suggestion is still not a grade until Confirm, and Confirm still writes only through `shared/grader.js` (DECISIONS, "Quizzes").
- The class's own way of rolling a competency's scores up (its calculation method) is untouched: the confirmed level is one score on the piece, as any level is.
- Text questions by points mark exactly as before. Long Answer (on unless turned off) only sets the student's box: tall, or one line.
