# Open Picks, Decided for Colin (2026-12-24)

Superseded by `2026-12-29-demo-mode-opens-at-once.md` (point 28 only, for the live app).

Colin handed these over on Dec 24 in these words: "Things waiting for me: you make the decision based on the app itself and what users would expect." The lead decided each one below by that rule: do what today's app does where it has an answer a teacher would expect, keep the new way where it protects a teacher's work or today's way is a listed bug. Colin can reverse any of them; each says what it replaces.

Not decided here, still Colin's alone: releases, grade math (`claude/check-student-grade`), any database change, anything that deletes data, anything created in his accounts, and anything he has to see or try himself.

## Every page

1. **Tests.** One page, "What Makes a Test Effective" (the lead's, not in this repository), is every builder's instructions for writing a test. Where it and an older rule disagree, it wins: tests only for a grade, a save, or who can see what.
2. **A failed save is never silent, and never a banner.** Colin's rule stands: failures show on the sync dot only. What was typed stays in its box wherever the page can keep it.
3. **Words.** Where words are needed, use words the app already has. New words are listed below and nowhere else.

## Assignments, New Assessment

4. **The form stays a page of its own** (E13, I4, K1, Y6, AA4). What must hold: Back, Cancel and Save return the teacher to exactly where they were, with the same card selected, the same scroll, and the keyboard on what opened the form. Y6 (selection and keyboard lost) is a fault to fix; the checklist lines are reworded to say "its own page".
5. **Level colours: no new palette.** Each page keeps the colours today's app gives it. Where a level's words fail 4.5:1 (Developing in light mode at 3.13, Extending in dark mode at 3.33, the level words on pale tints in the Gradebook, the small Developing grade on the Mac's name card), darken or lighten the words only, same hue, until they pass. Tiles and backgrounds do not change.

## Gradebook

6. **A very long name never covers the Overall grade** (D2). Shorten the name with "…", as today's app does, and keep the grade in view. The checklist line is reworded.
7. **On work with no date, a level typed where a score had been cleared keeps the old day,** as today's app does.
8. **Redo after another device wrote the same score** carries the teacher's own change's date, as now.

## Grader

9. **Escape in a Mark Up note's box keeps the words,** as in a comment box (Colin's decision 6), and the same in comments pinned to writing. The checklist line is reworded.
10. **Recordings and transcripts in the new web app:** allow WebAssembly exactly as today's site does, for the decoder's own file under a policy of its own, and nowhere else (`netlify.toml`, the block for `vendor/opus`). Nothing wider.
11. **Dark mode ring:** Incomplete and Missing stay as today's app has them.

## Dashboard, Bulletins, Observations

12. **Roll Call, when the assessment shown isn't taking work and others are:** "This assessment isn't taking work. Pick one that is." (new words).
13. **View as Student on Bulletins** opens as the student whose page was open last in that class, shown selected in the class list; with none, the first by last name.
14. **After Cancel empties the bulletin box,** the line beside Undo reads "Draft cleared." (new words).
15. **A half-written observation note keeps everything** (type, tags, students, links, words). The checklist line C10 is reworded.
16. **Filter buttons on observation cards show only on the Observations page,** as today (F11). Take them off the Student page's cards.
17. **A shared note with a withdrawn student:** Delete must say why it does nothing. The builder proposes the words from the rule that stops it and sends them to the lead before they go in.

## Add Work

18. **When On Paper can't be saved** it says "The change was not saved. Try again." (words already in the app), not "The photos couldn't be kept."

## Class Settings

19. **Undo This Import keeps withdrawing** the students it added, who stay in the Withdrawn list. It deletes nobody. The checklist line G25 is reworded.
20. **Reporting Terms dates typed but not saved:** leaving, or quitting the Mac app, asks first, with the question the app already uses for unsaved changes.

## Reports

21. **"Strongest now" in a Both class** stays as built: the top skill and any that print the same percent.
22. **Note for the Report** stays as today's: its sentence counts all of a student's work.
23. **Write Comments search keeps matching the hidden words of a Concern or Note,** as today's app does (checked Dec 24: today's observations search reads each observation's full text, private or not; the words stay hidden until Show). Nothing changes.
24. **A restored rubric comes back on every assessment it was on,** with its scores. Its words stay as built.

## The Mac app

25. **A save that fails before it is queued:** the sync dot shows a problem, and what was typed stays in its box where the page can keep it. No line at the foot of the window.
26. **A store that won't open:** the app must not run on a temporary store. It shows one screen, "FullVision couldn't open its saved work on this Mac. Free up some disk space, then try again.", with a Try Again button and Quit (new words). Nothing is written anywhere while that screen is up.
27. **Changing class keeps the old class on screen until the next one is ready,** as today's app and the web do.
28. **Demo Mode's address, in both new apps:** when saves are waiting to be sent, ask first with the app's own leaving question; otherwise as today.

## Quizzes

30. **Button heights (Z10):** follow `docs/design.md`: 32 px for toolbar controls only, the taller size everywhere else, as today's page has it.
31. **Icons (Z9):** Cancel, Step Up and the others get the icons today's page gives them.
32. **Pointing at an answer (R16):** the new quiz page has no class list beside it, so nothing lights there; pointing at the count already shows the names. Left as it is; the line stays unticked with that reason.
33. **Points box and "Assess Question 8" (X9, X16):** stay as built, following today's card. The old results screen they describe was dropped by Colin's Dec 23 decision.

## Print Reports

34. **A Letter class's choice is named "Percent"** (S13), which is what it prints. Today's "Score out of 4" was wrong about its own output.
35. **The screen shows the report in the paper's own font** (AB10), so what is on screen is what prints.
36. **Which Students stays the computer's own menu** (Z28).
37. **Print This Copy dropping to a second line at 1152 px** (O11) is left: nothing is cut off.
38. **Progress in One Area lists DIBELS scores, as today's report does.** The new one left them out; every feature is kept, so they go back in.
39. **In a Proficiency class, Next Steps' second skill goes by the word,** as built, not by a hidden figure. That follows Colin's earlier calls on Strongest now and Progress in One Area: a report goes by what it prints.

## Student page

40. **Group By Unit says "No Unit"** where it said "No Module" (R2). The checklist lists "No Module" as a bug not to copy; "Unit" is the word the control already uses.
41. **The note box's hint is "Add an observation…",** as today's (T1), not "What did you notice?".
42. **Course Grade in a Both class shows the level, the letter and the course percent,** the same as the header (Q2). Today's shows a second, different percent, which the checklist lists as a bug.

## Class Settings

43. **Colours for folders and competencies:** the new page's 23 and a custom one stay (Y5, Z15). Today's offers 10 and 15.
44. **A blank course name is ignored** and the old name kept (Y16). Today's saves it blank.
45. **Re-link keeps its subject headings and Find a Course** (AA10). Today's Subject buttons do nothing.
46. **The Course Percentage card in a Proficiency class is greyed out,** as today's (U1).
47. **The checklist line about a teacher's own level names (AB9) is removed:** neither app has that setting.
48. **The backup window and file say "What students wrote in Reflect is not in a backup."** (Q4; new words).

## Write Comments

49. **A newer comment from another device shows at once** (A18), except while the teacher is typing in that comment: then it waits until they stop, as the Student page now does.
50. **A half-written sentence box closes when the student changes** (B9). Today's stays open but emptied; the words go either way.
51. **Students' answers are read at each visit to Reporting** (I26), so they are fresh. Today's reads them once.

## Grader

52. **Transcripts in the new web app (K4):** the same rule as item 10. Find how today's live site lets its transcript file run (its own header, or the edge function's policy), and do exactly that for the new site, nothing wider. If today's site has no way either, leave it and say so.
53. **At a recording's limits (J29)** it says "This recording has 300 comments, the most it can hold." and "A comment can be 2,000 characters." (new words).
54. **Unsubmit's question (B18)** may say "Ana's writing on Essay goes back to her as a draft, and she can send it again. Her grade and your comments stay." (new words), only once the builder has confirmed on the real throwaway database that the server does return it as a draft and keeps the grade and comments.
55. **The transcript button greys and says one is already being made** (K8), as built.
56. **Each single-point box has its own label** (L18), as built.
57. **Work On and Went Beyond sit side by side** beside student work (L19), as built.
58. **A unit with no name reads "Untitled Unit"**, not "Untitled Module", to match "No Unit" (pick 40). Replaces "Untitled Module" in the new apps.
59. **Unsubmit's question tells the truth about comments** (Grader B18). With comments pinned to the writing it ends "Her grade and Overall Comment stay. Your comments on the writing are deleted and can't come back." (the student's own pronoun); with none, the sentence approved earlier. Replaces "your comments stay", which is untrue when there are pinned comments. What Unsubmit deletes is not changed.
60. **The new site's build carries the transcript model and its runtime,** as today's build does (Grader K4), about 95 MB more in each deploy. Without it transcripts cannot run there.
61. **An open card's buttons drop to their own row when the card itself is narrow** (Assignments D21), as built. Today's does it by the window's width (1200 px or less), which gets it wrong beside an open panel.
62. **A long criterion name wraps in full** (Assignments Q24), as built. Today's cuts it off with a tip; nothing should be hidden behind a hover.
63. **The + on a student's work opens the small attach menu, as today's does** (Assignments G38), not the Grader. Replaces the + opening the Grader: a teacher adding a file expects to add it there.

## Left as they are

29. **iPad, phone and touch lines** stay unbuilt (Colin's rule).
