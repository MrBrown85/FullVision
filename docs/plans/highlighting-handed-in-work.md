# Highlighting Handed-In Work (plan, 2026-12-19)

Colin: "plan for the different ways students hand in accordingly so that there isn't any overlap and each path has an efficient way to highlight student text for the end-user (the teacher)."

## Where each hand-in lands

Every way a student hands in work lands as exactly one of three things, so each needs exactly one way to highlight.

| What the student hands in                                                            | What the teacher gets                                                                                                             | How the teacher highlights                             |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Photos, scans (document camera, photo library, share sheet), PDFs                    | **Pages**: a picture per page. A PDF is turned into pages as it is sent (by pdf.js on the web page and by the iPhone app itself). | **Mark Up's highlighter, snapped to the line** (built) |
| Write It Here, a Word file (its words become writing; the .docx is kept to download) | **Writing**: the words themselves                                                                                                 | **Select the words, then Highlight** (to build)        |
| PowerPoint, Excel, Keynote, Numbers, a kept Pages or .doc file                       | **A whole file**, downloaded as it is (`docs/decisions/2026-12-19-office-files-handed-in-as-they-are.md`)                         | None in FullVision (Colin's call, below)               |

Links and recordings have no words on a page and are left out. A Word file is highlighted as writing only; its kept .docx is for downloading, so it is never highlighted twice.

## 1. Pages: the highlighter snaps to the line (built, this PR)

The teacher picks the highlighter in Mark Up (desktop and phone) and swipes roughly along a line. When the stroke is let go it settles onto that line: as tall as the writing, from the first word it touched to the last, following the line's tilt on a slanted photo. `shared/markup-snap.ts` finds the ink on the page (dark against the paper around it) rather than reading the words, so it works on handwriting, on any page however it was handed in, and in Demo Mode, with nothing on the server. A stroke that isn't along one line (a circle, a slant across lines, a mark over a drawing) stays as drawn; Undo takes back a snap like any stroke. Photos are squared up to the page as they are handed in (the iPhone's document camera and, from PR 2851, photos chosen from the library), so lines are nearly level by the time the teacher marks.

## 2. Writing: select the words, then Highlight (to build next)

In the grader a teacher can already select words in a student's writing and pin a Comment to them (`teacher/writing-comments.ts`); the words are tinted. Add **Highlight** beside Comment on the same selection: the words are tinted in Mark Up's colours (red, green, blue), with no comment needed, and kept and returned with the writing's comments. Clicking a highlight offers Remove. The student sees the highlights when the work is returned, as they see Mark Up's.

## 3. Whole files: nothing in FullVision (Colin's call)

These open in their own apps (PowerPoint, Excel), where the teacher can highlight and save. Turning them into pages when they are handed in would let Mark Up highlight them, but only the iPhone can do that by itself; the web page would need a converter on the server, hosted in Canada. Recommended: leave them as downloads.

## Not this plan: searching the words

Reading the words on pages so teachers can search students' work is planned apart (its own session). It reads each page once, when it is handed in, and does not change how highlighting works.

## What Colin decides

1. Writing: build Highlight beside Comment? (Recommended: yes.)
2. Whole files: leave them as downloads? (Recommended: yes.)
