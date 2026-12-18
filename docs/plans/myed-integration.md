# FullVision and MyEducation BC: Integration Design

Written 2026-10-17 from a read-only walk through MyEd BC (SD36 staff view), the Ministry gradebook guides and one Quick Report CSV header. Trimmed 2026-12-17 to what is still to build; the full walk-through is in git history.

## Where It Stands

- **Built:** roster import takes MyEd's class-list files as exported and matches on Pupil # (#1173; help article "Get a Class List From MyEducation BC", #1010). Reporting periods per class (`reporting_term`, `shared/reporting-term-presets.js`). Comments drafted from evidence through the comment bank's Generate, not an AI service.
- **Not built:** the export sheet in MyEd order, the clipboard parser, the Learning Update page, the browser extension, the district layer.

## Facts the Build Depends On

- **One tab per login.** Aspen shows "Multiple Sessions Detected" in a second tab. An extension works inside the teacher's open tab and never opens its own.
- **The Scores grid shows names, not Pupil #**, and its student columns cannot be changed. Read the Roster page (which has Pupil #) first, map name to number for the section, and flag any name that is not unique. Never guess.
- **Levels.** K–9 takes four codes and no + or −: the entry list is `EXT`, `PRF`, `DEV`, `BEG` (the scale's name says `EMG`; confirm from a live Ctrl+L lookup) and `IE`. Store the MyEd code as text and map through a table. 10–12 takes a whole-number percent; MyEd derives the letter.
- **No work habits column** in SD36's transcript definitions; work habits go inside the comment.
- **Section code** `MEN--08--Y-01`: 7-character Ministry course code (the key into the curriculum index), `Y` or `S`, an optional label, a two-digit section. Terms are `Q1`–`Q4` even for year-long sections; a reporting term's ordinal is the MyEd term's number (the original §4.2, which DECISIONS cites).
- **Post Columns.** A level is typed or picked with Ctrl+L; a cell is yellow while saving and the next cell must wait. Comments go through an Edit Text Comment pop-up with a district-set character limit; over the limit the comment is not saved. Comments must be entered with the Traditional toggle. Never send a bare number or short code into a comment cell (the comment bank treats it as a code). The extension never presses Post Grades or Update Post Columns.
- **Quick Report CSV:** UTF-8 with a BOM, CRLF, header labels as shown on screen, quoted only when a field has a comma. A contact field set repeats a Pupil # per contact: group by it.

## Still Unknown (Needs a Live Post Column)

- The exact Post Columns labels for a K–9 and a 10–12 section.
- SD36's comment character limit.
- `EMG` or `BEG`, and whether `IE` is accepted.
- Posting window dates.
- Whether SD36-managed Chrome allows an unlisted extension, or only Web Store extensions on an allow list.

## What Is Left to Build

| #   | Piece                                                                                                                                                          | Days            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1   | Schema: course `sis_*` fields, `learning_update` (one row per enrolment and term: level code, comment, status, the limit in force) and its audit, `sis_import` | 4               |
| 2   | Export sheet: per class and term, MyEd's row order, Pupil #, name, level code, comment, character count, over-limit flag; CSV and a print layout               | 2               |
| 3   | Learning Update page: per term and student, level from `calc.js` collapsed to MyEd's codes, comment editor with the count                                      | 4               |
| 4   | Clipboard: one "Paste anything from MyEd" box that recognises a roster, a section header, a timetable or last term's comments                                  | 2               |
| 5   | Readiness check: missing and over-limit comments                                                                                                               | 2               |
| 6   | Extension: read the roster, fill Post Columns after a review step, read the grid back to verify. It never posts                                                | 9               |
| 7   | A live test of 6 across one real posting window with two or three teachers                                                                                     | 5 calendar days |
| 8   | District layer (Aspen API or scheduled exports into the same tables)                                                                                           | later           |

The level in a `learning_update` row comes from `studentGradeSummary`, never typed, unless the teacher overrides it with a reason. All three layers read the same rows, so they never disagree.

## Risks

- A wrong name-to-number match puts one student's level on another. Flag duplicates; the teacher reviews before any fill.
- Aspen is server-rendered and changes by release; the extension's selectors break silently. Verify by reading back every cell.
- An AI comment pipeline (the original §5) is not built and conflicts with the front page's "nothing goes to an AI service". Colin's call before it is revisited.

## Colin's Questions

1. The §"Still Unknown" items, once the school opens Q1 post columns: a screenshot of each header row (names covered), the comment limit, and what Ctrl+L offers.
2. Drop + and − silently when collapsing to four codes, or carry "approaching" and "strong" into the comment?
3. Does the readiness check flag students with no evidence in a competency, or only missing and over-limit comments?
