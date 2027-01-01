# BC Rules: Grading Cases to Check by Hand

Each row is one grading case. Its answer was worked out on paper from the rules below, never by running the app. `tests/bc-rules.test.js` feeds every row to `layer/grades/`, which works out every grade in the app, and fails on a different answer.

## How to check it

1. Read a row's marks and work the grade out yourself.
2. Compare it with the bold answer.
3. If you disagree, the answer here is wrong or the rule is. Change the bold answer: the test then fails until the grade math is looked at. To add a case, copy a row and give it a new number; the test picks it up.

A row the app gets wrong goes under Known Disagreements at the bottom, never quietly changed to match the app.

## Where the rules come from

- **Ministry:** the Provincial Letter Grades Order (Ministerial Order 192/94), as printed on pages 28 to 33 of the Ministry's [Communicating Student Learning Guidelines](https://www2.gov.bc.ca/assets/gov/education/administration/kindergarten-to-grade-12/k-12-student-reporting-policy-communicating-student-learning-guidelines.pdf) (August 2023): A 86–100, B 73–85, C+ 67–72, C 60–66, C- 50–59, F 0–49. IE can be used while a student is below 50%.
- **FullVision:** your recorded decisions in `docs/DECISIONS.md`, named in the last column ("Grade calculation", "Counts As by step" and so on). The Ministry doesn't set these: rounding, + and −, weights, what Missing does to a %.

## How to read the columns

- **Class** is the grading style and the grade. Grades 10 to 12 show a whole %, other grades one decimal. A level counts as level ÷ 4 (4 = 100%, 3 = 75%, 2 = 50%, 1 = 25%) unless the row says **BC Letter Bands**. The calculation method is Mean unless the row says otherwise.
- **Work** is the student's marks, oldest first, separated by semicolons. `Quiz 8/10` is points and `Lab 3+` is a level. `Essay rubric 3− & 4` is a rubric with two criteria. `blank` means nothing entered yet. `(×4)` is the Factor. `[Evidence]` is the competency a piece is marked on; a level with none named is on one competency, "Skill", and points with none named are on no competency. `Tests 60%:` starts a category worth 60% of the course; its work is added up by Total Points unless it says "average of percentages".
- **Read on** is the day the grade is looked at. The class has two reporting terms: Report 1 ends Nov 27 and Report 2, the last one, ends Jan 29. "Report 1 on Dec 15" is Report 1 opened on Dec 15; a date alone is the gradebook. Rows without this column are read in the gradebook on Dec 15.
- **Grade** is what the teacher sees: the level in a Proficiency class, the letter and % in a Letter class, both in a Both class. "None yet" is no grade at all.

## 1. Which proficiency an average reads as

An average is rounded to one decimal first, a half going up, and the word follows the printed number ("A level reads as it is printed"). The nearest step is the closest of 1, 1+, 2−, 2, 2+ and so on, where a + or − is a third of a level.

| #   | Average | Prints as | Word           | Code    | Nearest step     | How it is worked out                                            |
| --- | ------- | --------- | -------------- | ------- | ---------------- | --------------------------------------------------------------- |
| P1  | 4       | **4.0**   | **Extending**  | **EXT** | **Extending**    | The top of the scale                                            |
| P2  | 3.85    | **3.9**   | **Extending**  | **EXT** | **Extending**    | 3.9 is nearer 4 than 3.67                                       |
| P3  | 3.84    | **3.8**   | **Extending**  | **EXT** | **Extending −**  | 3.8 is nearer 3.67 than 4                                       |
| P4  | 3.5     | **3.5**   | **Extending**  | **EXT** | **Extending −**  | A half goes up                                                  |
| P5  | 3.45    | **3.5**   | **Extending**  | **EXT** | **Extending −**  | Prints 3.5, so it reads as 3.5                                  |
| P6  | 3.44    | **3.4**   | **Proficient** | **PRF** | **Proficient +** | Prints 3.4, below the half; 3.4 is nearest 3.33                 |
| P7  | 3.15    | **3.2**   | **Proficient** | **PRF** | **Proficient +** | 3.2 is nearer 3.33 than 3                                       |
| P8  | 3.14    | **3.1**   | **Proficient** | **PRF** | **Proficient**   | 3.1 is nearer 3 than 3.33                                       |
| P9  | 3       | **3.0**   | **Proficient** | **PRF** | **Proficient**   | Exactly Proficient                                              |
| P10 | 2.85    | **2.9**   | **Proficient** | **PRF** | **Proficient**   | 2.9 is nearer 3 than 2.67                                       |
| P11 | 2.84    | **2.8**   | **Proficient** | **PRF** | **Proficient −** | 2.8 is nearer 2.67 than 3                                       |
| P12 | 2.5     | **2.5**   | **Proficient** | **PRF** | **Proficient −** | A half goes up; 2.5 is halfway from 2+ to 3−, and a tie goes up |
| P13 | 2.47    | **2.5**   | **Proficient** | **PRF** | **Proficient −** | Your example of Nov 11                                          |
| P14 | 2.45    | **2.5**   | **Proficient** | **PRF** | **Proficient −** | The lowest average that prints 2.5                              |
| P15 | 2.44    | **2.4**   | **Developing** | **DEV** | **Developing +** | Your example of Nov 11                                          |
| P16 | 2.15    | **2.2**   | **Developing** | **DEV** | **Developing +** | 2.2 is nearer 2.33 than 2                                       |
| P17 | 2.14    | **2.1**   | **Developing** | **DEV** | **Developing**   | 2.1 is nearer 2 than 2.33                                       |
| P18 | 2       | **2.0**   | **Developing** | **DEV** | **Developing**   | Exactly Developing                                              |
| P19 | 1.85    | **1.9**   | **Developing** | **DEV** | **Developing**   | 1.9 is nearer 2 than 1.67                                       |
| P20 | 1.84    | **1.8**   | **Developing** | **DEV** | **Developing −** | 1.8 is nearer 1.67 than 2                                       |
| P21 | 1.45    | **1.5**   | **Developing** | **DEV** | **Developing −** | The lowest average that prints 1.5                              |
| P22 | 1.44    | **1.4**   | **Emerging**   | **EMG** | **Emerging +**   | Prints 1.4, below the half                                      |
| P23 | 1.15    | **1.2**   | **Emerging**   | **EMG** | **Emerging +**   | 1.2 is nearer 1.33 than 1                                       |
| P24 | 1.14    | **1.1**   | **Emerging**   | **EMG** | **Emerging**     | 1.1 is nearer 1 than 1.33                                       |
| P25 | 1       | **1.0**   | **Emerging**   | **EMG** | **Emerging**     | The bottom of the scale: there is no 0 and no 1−                |
| P26 | none    | **—**     | **—**          | **IE**  | **—**            | No evidence is Insufficient Evidence, not Emerging              |

## 2. What each mark counts as

One piece of work with this mark, in a Both class in Grade 11, read in the gradebook during the course. A + or − is a third of a level ("Grade calculation" D8). BC Letter Bands are the percents you set on Oct 29 ("Counts As by step").

| #   | Mark | Name             | Level ÷ 4        | BC Letter Bands  | How it is worked out                                                |
| --- | ---- | ---------------- | ---------------- | ---------------- | ------------------------------------------------------------------- |
| K1  | 4    | **Extending**    | **4.0 · A 100%** | **4.0 · A 100%** | 4 ÷ 4 = 100%; bands 100                                             |
| K2  | 4−   | **Extending −**  | **3.7 · A 92%**  | **3.7 · A 92%**  | 3.67 ÷ 4 = 91.7%; bands 92                                          |
| K3  | 3+   | **Proficient +** | **3.3 · B 83%**  | **3.3 · A 86%**  | 3.33 ÷ 4 = 83.3%; bands 86 ("3+ should be 86")                      |
| K4  | 3    | **Proficient**   | **3.0 · B 75%**  | **3.0 · B 80%**  | 3 ÷ 4 = 75%; bands 80                                               |
| K5  | 3−   | **Proficient −** | **2.7 · C+ 67%** | **2.7 · B 73%**  | 2.67 ÷ 4 = 66.7%; bands 73                                          |
| K6  | 2+   | **Developing +** | **2.3 · C- 58%** | **2.3 · C+ 67%** | 2.33 ÷ 4 = 58.3%; bands 67                                          |
| K7  | 2    | **Developing**   | **2.0 · C- 50%** | **2.0 · C 63%**  | 2 ÷ 4 = 50%; bands 63                                               |
| K8  | 2−   | **Developing −** | **1.7 · IE 42%** | **1.7 · C- 55%** | 1.67 ÷ 4 = 41.7%; bands 55                                          |
| K9  | 1+   | **Emerging +**   | **1.3 · IE 33%** | **1.3 · C- 50%** | 1.33 ÷ 4 = 33.3%; bands 50                                          |
| K10 | 1    | **Emerging**     | **1.0 · IE 25%** | **1.0 · IE 45%** | 1 ÷ 4 = 25%; bands 45. Only plain Emerging is under 50 on the bands |
| K11 | 4+   | **Extending**    | **4.0 · A 100%** | **4.0 · A 100%** | There is no 4+: it counts as 4                                      |
| K12 | 1−   | **Emerging**     | **1.0 · IE 25%** | **1.0 · IE 45%** | There is no 1−: it counts as 1                                      |

## 3. An average between two marks, as a %

What an average level (a competency's, say) shows as, in each grading style. Between two marks the % is that far along the line from one to the next ("Counts As by step"). One percent for a level is always whole.

| #   | Average | Proficiency | Letter  | Both          | Letter, BC Letter Bands | How it is worked out                                                  |
| --- | ------- | ----------- | ------- | ------------- | ----------------------- | --------------------------------------------------------------------- |
| A1  | 3.9     | **3.9**     | **98%** | **3.9 · 98%** | **98%**                 | 97.5%; bands: 4− (92) to 4 (100), 0.7 of the way, 97.6                |
| A2  | 3.5     | **3.5**     | **88%** | **3.5 · 88%** | **89%**                 | 87.5%; bands: halfway from 3+ (86) to 4− (92)                         |
| A3  | 2.9     | **2.9**     | **73%** | **2.9 · 73%** | **78%**                 | 72.5%, a half goes up; bands: 3− (73) to 3 (80), 0.7 of the way, 77.9 |
| A4  | 2.5     | **2.5**     | **63%** | **2.5 · 63%** | **70%**                 | 62.5%; bands: halfway from 2+ (67) to 3− (73)                         |
| A5  | 2.2     | **2.2**     | **55%** | **2.2 · 55%** | **65%**                 | 55%; bands: 2 (63) to 2+ (67), 0.6 of the way, 65.4                   |
| A6  | 1.5     | **1.5**     | **38%** | **1.5 · 38%** | **53%**                 | 37.5%; bands: halfway from 1+ (50) to 2− (55), 52.5, a half goes up   |
| A7  | 1.2     | **1.2**     | **30%** | **1.2 · 30%** | **48%**                 | 30%; bands: 1 (45) to 1+ (50), 0.6 of the way                         |
| A8  | none    | **—**       | **—**   | **—**         | **—**                   | No level, no %                                                        |

## 4. The letter for a course %

The letters and where they start are the Ministry's. The Ministry gives whole percents only; FullVision takes the letter from the % as it is shown ("Grade calculation" D6), so 85.5% is an A where the class shows whole percents and a B where it shows one decimal. One test out of 100 in a Letter class, read during the course.

| #   | Score | Whole % class | One-decimal class | How it is worked out                         |
| --- | ----- | ------------- | ----------------- | -------------------------------------------- |
| L1  | 100   | **A 100%**    | **A 100%**        | A is 86 to 100                               |
| L2  | 86    | **A 86%**     | **A 86%**         | The lowest A                                 |
| L3  | 85.95 | **A 86%**     | **A 86%**         | Shows 86 either way                          |
| L4  | 85.94 | **A 86%**     | **B 85.9%**       | Shows 86, or 85.9                            |
| L5  | 85.5  | **A 86%**     | **B 85.5%**       | A half goes up                               |
| L6  | 85.49 | **B 85%**     | **B 85.5%**       | Just under the half                          |
| L7  | 85    | **B 85%**     | **B 85%**         | The highest B                                |
| L8  | 73    | **B 73%**     | **B 73%**         | The lowest B                                 |
| L9  | 72.95 | **B 73%**     | **B 73%**         | Shows 73 either way                          |
| L10 | 72.94 | **B 73%**     | **C+ 72.9%**      | Shows 73, or 72.9                            |
| L11 | 72.5  | **B 73%**     | **C+ 72.5%**      | A half goes up                               |
| L12 | 72.49 | **C+ 72%**    | **C+ 72.5%**      | Just under the half                          |
| L13 | 67    | **C+ 67%**    | **C+ 67%**        | The lowest C+                                |
| L14 | 66.95 | **C+ 67%**    | **C+ 67%**        | Shows 67 either way                          |
| L15 | 66.94 | **C+ 67%**    | **C 66.9%**       | Shows 67, or 66.9                            |
| L16 | 66.49 | **C 66%**     | **C 66.5%**       | Just under the half                          |
| L17 | 60    | **C 60%**     | **C 60%**         | The lowest C                                 |
| L18 | 59.95 | **C 60%**     | **C 60%**         | Shows 60 either way                          |
| L19 | 59.94 | **C 60%**     | **C- 59.9%**      | Shows 60, or 59.9                            |
| L20 | 59.49 | **C- 59%**    | **C- 59.5%**      | Just under the half                          |
| L21 | 50    | **C- 50%**    | **C- 50%**        | The lowest pass                              |
| L22 | 49.95 | **C- 50%**    | **C- 50%**        | Shows 50 either way, so it passes            |
| L23 | 49.94 | **C- 50%**    | **IE 49.9%**      | Shows 50, or 49.9                            |
| L24 | 49.5  | **C- 50%**    | **IE 49.5%**      | A half goes up, so a whole % class passes it |
| L25 | 49.49 | **IE 49%**    | **IE 49.5%**      | Just under the half                          |
| L26 | 0     | **IE 0%**     | **IE 0%**         | Under 50 during the course is IE             |
| L27 | 110   | **A 110%**    | **A 110%**        | Extra credit: the % can pass 100 (D4)        |
| L28 | 250   | **A 200%**    | **A 200%**        | Extra credit stops at twice the maximum (D4) |

## 5. Whole % or one decimal, by grade

BC report cards for Grades 10 to 12 show whole percents, so those grades round to a whole % unless the class is set otherwise (D6).

| #   | Class                         | Work           | Grade       | How it is worked out                                         |
| --- | ----------------------------- | -------------- | ----------- | ------------------------------------------------------------ |
| R1  | Letter, Grade 9               | Test 85.5/100  | **B 85.5%** | Grade 9 keeps the decimal                                    |
| R2  | Letter, Grade 10              | Test 85.5/100  | **A 86%**   | Grade 10 is the first grade that rounds                      |
| R3  | Letter, Grade 12              | Test 85.5/100  | **A 86%**   | Grade 12 rounds                                              |
| R4  | Letter, Grade 12, one decimal | Test 85.5/100  | **B 85.5%** | The class's own setting wins                                 |
| R5  | Letter, Grade 9, whole %      | Test 85.5/100  | **A 86%**   | The class's own setting wins                                 |
| R6  | Letter, Grade 11, one decimal | Test 36.98/43  | **A 86%**   | 36.98 ÷ 43 is exactly 86%, though a computer makes it 85.99… |
| R7  | Letter, Grade 11, one decimal | Test 171.9/200 | **A 86%**   | 85.95% shows as 86                                           |

## 6. IE during the course, F once it ends

Under 50% is IE until the course ends, then F ("Letter cutoffs are the BC scale", Oct 27). The course has ended on the last reporting term's end date, or while the last report is the one open.

| #   | Class                | Work        | Read on                       | Grade            | How it is worked out                                                               |
| --- | -------------------- | ----------- | ----------------------------- | ---------------- | ---------------------------------------------------------------------------------- |
| E1  | Letter, Grade 11     | Test 49/100 | Dec 15                        | **IE 49%**       | During the course                                                                  |
| E2  | Letter, Grade 11     | Test 49/100 | Jan 28                        | **IE 49%**       | The day before the last term ends                                                  |
| E3  | Letter, Grade 11     | Test 49/100 | Jan 29                        | **F 49%**        | The last term's end date                                                           |
| E4  | Letter, Grade 11     | Test 49/100 | Jan 30                        | **F 49%**        | After the course                                                                   |
| E5  | Letter, Grade 11     | Test 50/100 | Jan 30                        | **C- 50%**       | 50 is a pass, course over or not                                                   |
| E6  | Letter, Grade 11     | Test 49/100 | Report 1 on Nov 27            | **IE 49%**       | Report 1 is not the last report                                                    |
| E7  | Letter, Grade 11     | Test 49/100 | Report 2 on Jan 20            | **F 49%**        | Report 2 is the final report, so it reads F while it is being written              |
| E8  | Letter, Grade 11     | Test 49/100 | Jan 30, no terms set          | **IE 49%**       | A class with no reporting terms never ends                                         |
| E9  | Letter, Grade 11     | Test 49/100 | Report 1 on Feb 10            | **F 49%**        | The rule as you wrote it: today is past the course's end, whichever report is open |
| E10 | Both, Grade 11       | Lab 1       | Dec 15                        | **1.0 · IE 25%** | Emerging stays Emerging; only the letter reads IE                                  |
| E11 | Both, Grade 11       | Lab 1       | Jan 30                        | **1.0 · F 25%**  | The same student once the course ends                                              |
| E12 | Proficiency, Grade 8 | Lab 1       | Jan 30                        | **1.0**          | A Proficiency class has no F: Emerging isn't failing (Ministry, p. 28)             |
| E13 | Letter, Grade 11     | Test 80/100 | Report 1 on Nov 27, marked IE | **IE**           | You chose Insufficient Evidence for the report: no %                               |
| E14 | Both, Grade 11       | Lab 3       | Report 1 on Nov 27, marked IE | **3.0 · IE**     | The proficiency stays; only the letter is replaced                                 |
| E15 | Proficiency, Grade 8 | Lab 3       | Report 1 on Nov 27, marked IE | **3.0**          | The choice is only for Letter and Both classes                                     |

## 7. Missing, Excused, zero and blank

Missing is 0 in the % ("Grade calculation" D7) and no evidence in a level: the BC scale has no level 0 ("Missing follows the class's grading style", Nov 3). Excused and blank work is left out everywhere. Work is Missing only when you label it.

| #   | Class                | Work                                                             | Grade            | How it is worked out                                   |
| --- | -------------------- | ---------------------------------------------------------------- | ---------------- | ------------------------------------------------------ |
| M1  | Letter, Grade 11     | Quiz 8/10; Test Missing/20                                       | **IE 27%**       | 8 of 30 = 26.7%                                        |
| M2  | Letter, Grade 11     | Quiz 8/10; Test Excused/20                                       | **B 80%**        | 8 of 10; the test is left out                          |
| M3  | Letter, Grade 11     | Quiz 8/10; Test blank/20                                         | **B 80%**        | An empty box is not a 0                                |
| M4  | Letter, Grade 11     | Quiz 0/10; Test 20/20                                            | **C+ 67%**       | A typed 0 is a score: 20 of 30 = 66.7%                 |
| M5  | Letter, Grade 11     | Test 9/10; Homework Complete                                     | **A 91%**        | Complete is 1 of 1: 10 of 11 = 90.9%                   |
| M6  | Letter, Grade 11     | Test 9/10; Homework Incomplete                                   | **B 82%**        | Incomplete is 0 of 1: 9 of 11 = 81.8%                  |
| M7  | Letter, Grade 11     | Lab 3; Report Missing                                            | **IE 38%**       | 3 of 8 = 37.5%                                         |
| M8  | Both, Grade 11       | Lab 3; Report Missing                                            | **3.0 · IE 38%** | 0 in the %, no evidence in the level                   |
| M9  | Proficiency, Grade 8 | Lab 3; Report Missing                                            | **3.0**          | No evidence, so the 3 stands                           |
| M10 | Both, Grade 11       | Lab 3; Report Excused                                            | **3.0 · B 75%**  | Left out of both                                       |
| M11 | Both, Grade 11       | Lab 3; Report blank                                              | **3.0 · B 75%**  | Left out of both                                       |
| M12 | Proficiency, Grade 8 | Lab Missing                                                      | **None yet**     | No evidence at all                                     |
| M13 | Letter, Grade 11     | Lab Missing                                                      | **IE 0%**        | 0 of 4                                                 |
| M14 | Both, Grade 11       | Lab Excused; Quiz Excused/10                                     | **None yet**     | Nothing is left to count                               |
| M15 | Both, Grade 11       | Quiz 8/10 [Evidence]; Test Missing/20 [Evidence]                 | **3.0 · IE 27%** | 80% is Proficient and the test is no evidence; 8 of 30 |
| M16 | Letter, Grade 11     | Essay rubric 3 & 3; Speech rubric Missing & Missing              | **IE 38%**       | 6 of 8, then 0 of 8: 6 of 16 = 37.5%                   |
| M17 | Letter, Grade 11     | Essay rubric 3 & 3; Speech rubric Excused & Excused              | **B 75%**        | 6 of 8; the speech is left out                         |
| M18 | Letter, Grade 11     | Tests 60%: Test Missing/20 <br> Labs 40%: Lab 7/10               | **IE 28%**       | 60% × 0 + 40% × 70                                     |
| M19 | Letter, Grade 11     | Tests 60%: Test Excused/20 <br> Labs 40%: Lab 7/10               | **C+ 70%**       | Tests is empty, so Labs is the whole grade             |
| M20 | Letter, Grade 11     | Tests 100%: Test 10/10; Final Missing/40                         | **IE 20%**       | Total Points: 10 of 50                                 |
| M21 | Letter, Grade 11     | Tests 100%, average of percentages: Test 10/10; Final Missing/40 | **C- 50%**       | (100 + 0) ÷ 2                                          |
| M22 | Letter, Grade 11     | Homework Complete                                                | **A 100%**       | 1 of 1, even alone                                     |

## 8. Year to date, as of a report's end

A report's grade is everything dated from September to that report's end, not only its own term ("Reporting periods" 2, Nov 3). Undated work is in every report. The gradebook shows the year so far.

| #   | Class            | Work                                                           | Read on            | Grade            | How it is worked out                                 |
| --- | ---------------- | -------------------------------------------------------------- | ------------------ | ---------------- | ---------------------------------------------------- |
| Y1  | Both, Grade 8    | Lab 2 (Oct 15); Lab 4 (Dec 10)                                 | Report 1 on Jan 20 | **2.0 · C- 50%** | Only October's 2                                     |
| Y2  | Both, Grade 8    | Lab 2 (Oct 15); Lab 4 (Dec 10)                                 | Report 2 on Jan 20 | **3.0 · B 75%**  | (2 + 4) ÷ 2, not Term 2's 4 alone                    |
| Y3  | Both, Grade 8    | Lab 2 (Oct 15); Lab 4 (Dec 10)                                 | Jan 20             | **3.0 · B 75%**  | The gradebook: the year so far                       |
| Y4  | Both, Grade 8    | Lab 2 (Oct 15); Lab 4 (Nov 27)                                 | Report 1 on Jan 20 | **3.0 · B 75%**  | Work dated on the report's last day counts           |
| Y5  | Both, Grade 8    | Lab 2 (Oct 15); Lab 4 (Nov 28)                                 | Report 1 on Jan 20 | **2.0 · C- 50%** | Work dated the day after doesn't                     |
| Y6  | Both, Grade 8    | Lab 2 (Oct 15); Lab 4 (no date)                                | Report 1 on Jan 20 | **3.0 · B 75%**  | Undated work counts in every report                  |
| Y7  | Letter, Grade 11 | Quiz 8/10 (Oct 1); Test 20/20 (Dec 10)                         | Report 1 on Jan 20 | **B 80%**        | 8 of 10                                              |
| Y8  | Letter, Grade 11 | Quiz 8/10 (Oct 1); Test 20/20 (Dec 10)                         | Report 2 on Jan 20 | **A 93%**        | 28 of 30 = 93.3%                                     |
| Y9  | Letter, Grade 11 | Quiz 8/10 (Oct 1); Test Missing/20 (Dec 10)                    | Report 1 on Jan 20 | **B 80%**        | December's Missing doesn't reach back into Report 1  |
| Y10 | Letter, Grade 11 | Quiz 8/10 (Oct 1); Test Missing/20 (Nov 27)                    | Report 1 on Nov 27 | **IE 27%**       | Missing by the report's end: 8 of 30                 |
| Y11 | Letter, Grade 11 | Quiz 8/10 (Oct 1); Test 20/20 (Jan 29)                         | Report 2 on Feb 10 | **A 93%**        | Work dated on the last day of the course counts      |
| Y12 | Letter, Grade 11 | Quiz 8/10 (Oct 1); Test 0/10 (Jan 30)                          | Report 2 on Feb 10 | **B 80%**        | Work dated after the last report doesn't             |
| Y13 | Letter, Grade 11 | Quiz 8/10 (Oct 1); Test 0/10 (Jan 30)                          | Feb 10             | **F 40%**        | The gradebook counts it: 8 of 20, course over        |
| Y14 | Letter, Grade 11 | Test 18/20 (Dec 10)                                            | Report 1 on Jan 20 | **None yet**     | Nothing dated by Nov 27                              |
| Y15 | Letter, Grade 11 | Tests 60%: Test 18/20 (Oct 1) <br> Labs 40%: Lab 7/10 (Dec 10) | Report 1 on Jan 20 | **A 90%**        | Labs is empty on Nov 27, so Tests is the whole grade |

## 9. Categories, weights and Factor

The course % is each category's % times its weight. A category with no marks is left out and its weight is shared out. Total Points adds up points; average of percentages averages each piece's % ("Category calculation"). A Factor counts a piece that many times ("Assessment Factor").

| #   | Class                             | Work                                                                                   | Grade           | How it is worked out                                                    |
| --- | --------------------------------- | -------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------- |
| W1  | Letter, Grade 11                  | Tests 60%: Test 18/20 <br> Labs 40%: Lab 7/10                                          | **B 82%**       | 60% × 90 + 40% × 70 = 54 + 28                                           |
| W2  | Letter, Grade 11                  | Tests 60%: Test 18/20 <br> Labs 40%: Lab blank/10                                      | **A 90%**       | Labs is empty: Tests alone                                              |
| W3  | Letter, Grade 11                  | Tests 60%: Test 18/20 <br> Labs 30%: Lab 7/10 <br> Homework 10%: Sheet blank/10        | **B 83%**       | (54 + 21) ÷ 90 = 83.3%                                                  |
| W4  | Letter, Grade 11                  | Tests 70%: Test 17/20 <br> Labs 30%: Lab 35/40                                         | **A 86%**       | 59.5 + 26.25 = 85.75%, which shows as 86                                |
| W5  | Letter, Grade 11, one decimal     | Tests 70%: Test 17/20 <br> Labs 30%: Lab 35/40                                         | **B 85.8%**     | The same 85.75%, shown to one decimal                                   |
| W6  | Letter, Grade 11                  | Tests 100%: Quiz 10/10; Test 60/80                                                     | **B 78%**       | Total Points: 70 of 90 = 77.8%                                          |
| W7  | Letter, Grade 11                  | Tests 100%, average of percentages: Quiz 10/10; Test 60/80                             | **A 88%**       | (100 + 75) ÷ 2 = 87.5%                                                  |
| W8  | Letter, Grade 11                  | Quiz 5/6; Test 10/20                                                                   | **C- 58%**      | 15 of 26 = 57.7%                                                        |
| W9  | Letter, Grade 11                  | Quiz 5/6 (×4); Test 10/20                                                              | **C+ 68%**      | The quiz counts as 20 of 24: 30 of 44 = 68.2%                           |
| W10 | Letter, Grade 11                  | Tests 100%, average of percentages: Quiz 5/10 (×3); Test 10/10                         | **C 63%**       | (50 + 50 + 50 + 100) ÷ 4 = 62.5%                                        |
| W11 | Letter, Grade 11                  | Practice 0%: Sheet 0/10 <br> Tests 100%: Test 9/10                                     | **A 90%**       | A 0% category doesn't move the grade                                    |
| W12 | Letter, Grade 11                  | Practice 0%: Sheet 9/10 <br> Tests 100%: Test blank/10                                 | **None yet**    | Only the 0% category has marks                                          |
| W13 | Letter, Grade 11                  | Tests 50%: Test 17/20 <br> Labs 50%: Lab 3+                                            | **B 84%**       | (85 + 83.3) ÷ 2 = 84.2%                                                 |
| W14 | Letter, Grade 11, BC Letter Bands | Tests 50%: Test 17/20 <br> Labs 50%: Lab 3+                                            | **A 86%**       | (85 + 86) ÷ 2 = 85.5%                                                   |
| W15 | Letter, Grade 11                  | Projects 100%: Essay rubric 3− & 4                                                     | **B 83%**       | 2.67 and 4 out of 8 = 83.3%                                             |
| W16 | Letter, Grade 11, BC Letter Bands | Projects 100%: Essay rubric 3− & 4                                                     | **A 87%**       | (73 + 100) ÷ 2 = 86.5%, your Local History example                      |
| W17 | Letter, Grade 11                  | Work 100%: Essay rubric 2 & 2 & 2 & 2 & 2; Speech rubric 4 & 4                         | **C 64%**       | Total Points: 10 of 20 and 8 of 8 = 18 of 28 = 64.3%                    |
| W18 | Letter, Grade 11                  | Work 100%, average of percentages: Essay rubric 2 & 2 & 2 & 2 & 2; Speech rubric 4 & 4 | **B 75%**       | (50 + 100) ÷ 2: the longer rubric no longer counts for more             |
| W19 | Both, Grade 11                    | Lab 4 (×3); Report 2                                                                   | **3.5 · A 88%** | The lab counts three times: (4 + 4 + 4 + 2) ÷ 4 = 3.5; 14 of 16 = 87.5% |
| W20 | Letter, Grade 11                  | Labs 100%, average of percentages: Lab 7/10                                            | **C+ 70%**      | One piece: its own %                                                    |

## 10. The three grading styles

The same marks read three ways. A Proficiency class shows only the level, a Letter class only the letter and %, a Both class both. The overall level is the mean of the competencies, not of the marks.

| #   | Class                           | Work                                                     | Grade           | How it is worked out                               |
| --- | ------------------------------- | -------------------------------------------------------- | --------------- | -------------------------------------------------- |
| S1  | Proficiency, Grade 8            | Lab 3; Report 4                                          | **3.5**         | (3 + 4) ÷ 2                                        |
| S2  | Letter, Grade 11                | Lab 3; Report 4                                          | **A 88%**       | 7 of 8 = 87.5%                                     |
| S3  | Both, Grade 11                  | Lab 3; Report 4                                          | **3.5 · A 88%** | Both                                               |
| S4  | Both, Grade 11, BC Letter Bands | Lab 3; Report 4                                          | **3.5 · A 90%** | (80 + 100) ÷ 2. The level doesn't follow the bands |
| S5  | Proficiency, Grade 8            | Lab 4 [Evidence]; Report 4 [Evidence]; Essay 2 [Inquiry] | **3.0**         | Evidence 4, Inquiry 2: (4 + 2) ÷ 2, not 10 ÷ 3     |
| S6  | Both, Grade 11                  | Lab 4 [Evidence]; Report 4 [Evidence]; Essay 2 [Inquiry] | **3.0 · B 83%** | The % is every mark: 10 of 12 = 83.3%              |
| S7  | Both, Grade 11                  | Quiz 8/10                                                | **B 80%**       | Points on no competency give a % and no level      |
| S8  | Proficiency, Grade 8            | Quiz 8/10                                                | **None yet**    | Points on no competency give no level              |
| S9  | Both, Grade 11                  | Quiz 18/20 [Evidence]; Lab 2 [Evidence]                  | **3.0 · B 83%** | 90% is a 4: (4 + 2) ÷ 2; 20 of 24 = 83.3%          |

## 11. The level a points score reaches

Points become a level by the class's Points to Proficiency table ("Points work's level"): 86% is Extending, 73% Proficient, 50% Developing, below that Emerging, unless the class changes it. These are FullVision's starting numbers, not the Ministry's: 55% is a C- and Developing.

| #   | Class                                          | Work                           | Grade   | How it is worked out                                                 |
| --- | ---------------------------------------------- | ------------------------------ | ------- | -------------------------------------------------------------------- |
| T1  | Proficiency, Grade 8                           | Quiz 43/50 [Evidence]          | **4.0** | Exactly 86%                                                          |
| T2  | Proficiency, Grade 8                           | Quiz 85.9/100 [Evidence]       | **3.0** | Under 86; this % isn't rounded first                                 |
| T3  | Proficiency, Grade 8                           | Quiz 73/100 [Evidence]         | **3.0** | Exactly 73%                                                          |
| T4  | Proficiency, Grade 8                           | Quiz 72.9/100 [Evidence]       | **2.0** | Under 73                                                             |
| T5  | Proficiency, Grade 8                           | Quiz 10/20 [Evidence]          | **2.0** | Exactly 50%                                                          |
| T6  | Proficiency, Grade 8                           | Quiz 49.9/100 [Evidence]       | **1.0** | Under 50                                                             |
| T7  | Proficiency, Grade 8                           | Quiz 0/10 [Evidence]           | **1.0** | A typed 0 is Emerging, the bottom of the table                       |
| T8  | Proficiency, Grade 8                           | Quiz 12/10 [Evidence]          | **4.0** | 120% is still Extending                                              |
| T9  | Proficiency, Grade 8                           | Homework Complete [Evidence]   | **4.0** | 1 of 1                                                               |
| T10 | Proficiency, Grade 8                           | Homework Incomplete [Evidence] | **1.0** | 0 of 1                                                               |
| T11 | Proficiency, Grade 8, Proficient starts at 58% | Quiz 29/50 [Evidence]          | **3.0** | Exactly 58%, though a computer makes it 57.99… (your Nov 11 example) |
| T12 | Proficiency, Grade 8, Proficient starts at 58% | Quiz 28.9/50 [Evidence]        | **2.0** | 57.8%                                                                |

## 12. Calculation methods

How one competency's marks become its level (the help glossary's Calculation Methods). A class with no method chosen uses Mean.

| #   | Class                                      | Work                                                           | Grade           | How it is worked out                                                     |
| --- | ------------------------------------------ | -------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------ |
| C1  | Proficiency, Grade 8                       | Lab 4; Quiz 2; Essay 1                                         | **2.3**         | Mean: 7 ÷ 3                                                              |
| C2  | Proficiency, Grade 8, Most Recent Score    | Lab 4; Quiz 2; Essay 1                                         | **1.0**         | The last mark                                                            |
| C3  | Proficiency, Grade 8, Highest Score        | Lab 1; Quiz 4−; Essay 2                                        | **3.7**         | The best mark, its − kept                                                |
| C4  | Proficiency, Grade 8, Median               | Lab 4; Quiz 1; Essay 2                                         | **2.0**         | The middle of 1, 2, 4                                                    |
| C5  | Proficiency, Grade 8, Median               | Lab 4; Quiz 1; Essay 2; Speech 3                               | **2.5**         | Halfway between the two in the middle, 2 and 3                           |
| C6  | Proficiency, Grade 8, Mode                 | Lab 3; Quiz 3+; Essay 2                                        | **3.3**         | Two marks at level 3; the later one is 3+                                |
| C7  | Proficiency, Grade 8, Mode                 | Lab 4; Quiz 2; Essay 4; Speech 2                               | **2.0**         | Tied, two each: the most recent wins                                     |
| C8  | Proficiency, Grade 8, Decaying Average 65% | Lab 2; Quiz 4                                                  | **3.3**         | 2 × 35% + 4 × 65%                                                        |
| C9  | Proficiency, Grade 8, Decaying Average 65% | Lab 4; Quiz 2                                                  | **2.7**         | 4 × 35% + 2 × 65%                                                        |
| C10 | Proficiency, Grade 8, Decaying Average 65% | Lab 2; Quiz 3; Essay 4                                         | **3.5**         | 2 and 3 give 2.65; 2.65 × 35% + 4 × 65% = 3.53                           |
| C11 | Proficiency, Grade 8, Decaying Average 40% | Lab 1; Quiz 4                                                  | **2.2**         | 1 × 60% + 4 × 40%                                                        |
| C12 | Proficiency, Grade 8                       | Lab 1; Quiz 4−; Essay 4−; Speech 2−                            | **2.5**         | 1 + 3.67 + 3.67 + 1.67 = 10, ÷ 4                                         |
| C13 | Both, Grade 11, Most Recent Score          | Lab 1; Quiz 4                                                  | **4.0 · C 63%** | The method sets the level only. The % is still 5 of 8 = 62.5%            |
| C14 | Proficiency, Grade 8, Decaying Average     | Lab 2; Quiz 4                                                  | **3.3**         | The Decay Weight is 65% until you change it                              |
| C15 | Proficiency, Grade 8, Mode                 | Lab 3+                                                         | **3.3**         | One mark keeps its +                                                     |
| C16 | Proficiency, Grade 8, last 3 scores        | Lab 1; Quiz 2; Essay 3; Speech 4                               | **3.0**         | Mean of 2, 3 and 4                                                       |
| C17 | Both, Grade 11, last 3 scores              | Lab 1; Quiz 2; Essay 3; Speech 4                               | **3.0 · C 63%** | The level counts the last 3; the % counts all: 10 of 16 = 62.5%          |
| C18 | Proficiency, Grade 8, Decaying Average 65% | Lab 4 (×5); Quiz 1                                             | **3.2**         | 4 × (35% × 5) + 1 × 65% = 7.65, ÷ 2.4 = 3.19                             |
| C19 | Proficiency, Grade 8, Decaying Average 65% | Lab 2 (×3); Quiz 3 (×3); Essay 4 (×3)                          | **3.5**         | The same Factor on every piece changes nothing: C10                      |
| C20 | Proficiency, Grade 8, Decaying Average 65% | Lab 1; Quiz 4 (×5); Essay 1                                    | **2.8**         | (1 × 12.25% + 4 × 22.75% × 5 + 1 × 65%) ÷ 1.91 = 5.3225 ÷ 1.91           |
| C21 | Proficiency, Grade 8, last 3 scores        | Tests 100%: Lab 4; Quiz 4 <br> Essay 1; Speech 1; Poster 1     | **4.0**         | The 1s are in no category, so they are left out and use up none of the 3 |
| C22 | Proficiency, Grade 8, last 3 scores        | Tests 100%: Lab 1; Quiz 2; Essay 3; Speech 4 <br> Poster 1     | **3.0**         | The last 3 in a category: 2, 3 and 4                                     |
| C23 | Proficiency, Grade 8, last 3 scores        | Lab 1; Quiz 2; Essay 3; Speech 4 <br> Tests 100%: Poster blank | **3.0**         | Nothing in a category is scored, so work in none counts: 2, 3 and 4      |

## Where the Ministry says something FullVision doesn't do

Not test rows; the app follows your recorded decisions on all three.

- **F needs an earlier IE.** "F" may only be given if an IE was given first for that course (p. 31). FullVision shows F for any course % under 50 once the course ends and doesn't check for an earlier IE.
- **Recent evidence over averaging.** The guidelines say averaging marks over a term or year doesn't give an accurate picture, and that recent learning is the strongest evidence (p. 32). FullVision's course % is an average of the year's work and Mean is the default method; Most Recent Score and Decaying Average are there to choose.
- **No + or − on the provincial scale.** The Ministry's scale has four words. + and − are FullVision's.

## Known Disagreements

Rows where the app gives a different answer from this table, one bullet each: the row's number, then what the app gives. The test expects each of these to fail, and tells you when one no longer does.

None.
