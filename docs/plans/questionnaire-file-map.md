# Splitting `teacher/report-questionnaire.ts`

The Term Questionnaire's main file, 7,353 lines. The full map (sections, shared state, who calls whom, coverage) was written at 9,017 lines in #1340; it is in git history (`git show 53a45a717:docs/plans/questionnaire-file-map.md`). Its line numbers are stale: recount with `scripts/split/map.mjs` before each move.

Built: P1, the Browse Sentences cases (`report-qn-browse-cases.ts`, #1342); P2, Observations, the student's Voice and the class's report parts (`report-qn-voice-observations.ts`, #1344). The file has since become a strict-typed ES module.

## Left to Split

Leaves first. Each piece is one move-only pull request with a proof (`scripts/split/cut.mjs --prove`).

| Piece | New file                                  | What moves                                       | Writes                                                 | Needs first     |
| ----- | ----------------------------------------- | ------------------------------------------------ | ------------------------------------------------------ | --------------- |
| P3    | `report-qn-glance`                        | The header grade and At a Glance                 | Reads marks                                            | Nothing         |
| P4    | `report-qn-drawer`                        | The student drawer                               | Reads marks (through glance)                           | P2, P3          |
| P5    | `report-qn-attendance-info`               | Attendance and Where This Information Comes From | Attendance                                             | Nothing         |
| P6    | `report-qn-rows-move`                     | Moving sentence rows                             | Nothing                                                | The prep change |
| P7    | `report-qn-sentence-menus`                | The sentence menus                               | Nothing                                                | The prep change |
| P8    | `report-qn-browse-sheet`, `-own-sentence` | The Browse sheet and Your Own Sentence, together | The personal bank                                      | The prep change |
| P9    | `report-qn-class-lines`                   | The class's lines                                | Report settings, a course setting, unapproved comments | The prep change |
| P10   | `report-qn-in-their-words`                | In Their Words                                   | Nothing                                                | The prep change |
| P11   | `report-qn-ie-deadline`                   | The IE deadline                                  | The deadline                                           | The prep change |

**The prep change** (not move-only; Colin reviews the code): the eleven reassigned "what is open" variables (`_wording`, `_addAt`, `_own`, `_browse`, `_supportMenu`, `_langMenu`, `_limitOpen`, `_lineEdit`, `_cal`, `_iePending`, `_drawer`) become properties of one object, with one `_closeMenus()`. The page's cache resets (`_staleCache`, `_claimCache`, `_shared`) become a `reset()` per section.

**Stays in the main file:** the core (the active course, student index, facts cache), the small sections around approval and the roster, and the hubs: Generate and `_bankContext`, the Sentences card's rows model, and `_writeRows` / `_snapshot` / `_undoToast` until they move to the core.

## Risks

- P3, P4, P5 and P9 touch marks or term ratings: the stricter method applies (an AST proof, an independent reviewer, the full browser suite). The differential run does not draw the questionnaire yet; add a step first.
- Four tests read this file's text and break in ways that look unrelated (one counts four `exclude: lastTermIds(...)` lines across four sections).
- The page function empties three sections' caches by assignment; a moved section stops being reset unless it exports a `reset()`.
- Lower `tests/size-baseline/teacher/report-questionnaire.ts.json` as each piece lands.
