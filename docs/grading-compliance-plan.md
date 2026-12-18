# Grade Calculation: Bug Fixes and Schoology/Teams Compliance

Plan of 2026-10-16; the full text is in git history. Decisions D1–D7: DECISIONS.md, "Grade calculation (2026-10-16)". Phases 1 and 2 are built and released (Oct 17).

| Item                                        | Where                                                                                    |
| ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1.1 Letter from the shown %                 | `shared/calc` `_roundPercent`, `getCourseLetterData`                                     |
| 1.2 Grade shown whenever a % exists         | `teacher/ui`, `teacher/report-blocks`                                                    |
| 1.3 Rubric custom points                    | `shared/calc` `_rubricAssessmentPoints`                                                  |
| 1.4 Category required when categories exist | `teacher/page-assignments`, `migrations/20261016_delete_category_in_use_guard.sql`       |
| 1.5 A typed 0 is a score                    | `shared/constants` `parsePointsInput`; `migrations/20261016_points_zero_was_cleared.sql` |
| D1 Weights total exactly 100                | `migrations/20261016_category_weights_exactly_100.sql`                                   |
| D2 Per-assessment weight                    | Superseded Oct 25: every assessment has a Factor (`getAssessmentWeight`)                 |
| D3 Level ÷ 4                                | `shared/calc` `getAssessmentGroupPercentage`                                             |
| D4 Extra credit to 2× max                   | `POINTS_EXTRA_CREDIT_FACTOR = 2`; `shared/calc` `_assessmentPoints`                      |
| D5 Drop lowest                              | Skipped, as decided                                                                      |
| D6 Round to whole %                         | `migrations/20261016_course_round_percent.sql`; `getRoundWholePercent`                   |
| D7 Missing = 0                              | Kept                                                                                     |

Open (Phase 3): golden tests of the two worked examples. Schoology: 12/13 + 11/13 and 15/17 at 50/50 → 88.35%. Teams: 10 + 40 points in a 50% category contribute 5% and 20%. Neither number appears in `tests/` today.
