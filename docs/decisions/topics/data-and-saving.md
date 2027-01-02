# Data and Saving

What holds now. It replaces 22 older entries and parts of four more; `DECISIONS.md` lists them. No point here waits on Colin's answer. Points the lead or the build decided say so, and Colin can reverse them.

"Live" means the data layer and tables in use since December 29 2026 (`layer/`, `data-api/`, `database/`). "Old" means the ones before it (`shared/data*.ts` and the tables in `public`), which still exist. What governs only the old ones is in the last section.

## Who Can Reach What

1. Student data stays in Canada. Netlify's analytics are dropped, because they sent page visits to the US. Their address is out of the content policy, and `tests/csp-directives.test.js` holds it out.
2. **Sign-up stays open.** Any teacher can make an account at fullvision.ca, with no invite and no list of allowed emails. Don't propose closing it: "not turning off public signup as other districts are signing up". Students have no accounts.
3. So a stranger with an account can call every function a teacher can. What keeps one account out of another's rows is the database, and that is tested on every pull request. If sign-up is ever abused, a bot check and a limit on sign-ups by address come first, and it stays open.
4. The database decides who sees what. Nobody signed in, and no visitor, has any right on a live table. The app calls functions that ask first who is calling (`database/README.md`, "Rules").
5. A live row can't name anything outside its class. An old row can't name another teacher's record.
6. A class can hold more than one adult, to view or to edit. No screen offers it yet.
7. Visitors and signed-in people can't create objects in the schema `public`.
8. These stay Colin's, each when it comes up: any change to the live database, a second Supabase project, anything that deletes data, and anything made in his accounts.
9. The repository, GitHub's security updates and two-step sign-in are in `docs/decisions/topics/how-we-build.md`.

### The Security Advisor's Warnings

Colin accepted these on December 10: "accept all eight and add the guard test". The counts are from that day and are for `public`. `npm run test:db` holds what makes each safe on the old tables, and `npm run test:database` tests the live functions.

1. **Functions with no fixed search path (lint 0011, 8 functions).** Only their owner may run them. Two nightly procedures can't have one: they commit class by class, and a fixed path broke them every night. `fv.clear_out()` has none for the same reason. Six quiz helpers skip it for speed, and name only `pg_catalog` or objects with their schema.
2. **Definer functions a signed-in user may run (lint 0029, 92).** By design: every write goes through one. A test fails unless each checks that the caller owns the row.
3. **Tables with row security on and no policy (lint 0008, 49).** By design: they are reached only through checked functions. A test proves that no teacher reads or changes another's rows.
4. A reviewer still checks by hand: the body of a new definer function, since the test shows that a check exists and not that it guards the right row; a new policy on one of those tables; any change in the counts; and any other lint.
5. Accepted: in `save_push_subscription`, a teacher who had another's exact push address would take over that phone's subscription. The address can't be guessed.

## Saving

1. A change shows at once and is kept on the device, then sent. The server's copy is the record, and the device's is only a copy.
2. A change sent twice counts once.
3. One mark saves one mark (the lead's ruling).
4. **The newer change wins,** by when it was made, whichever device reaches the server last. It holds for marks, goals, comments, class settings and everything else in a class.
5. Each part of a student's mark on a piece is settled by itself: the score (level or points, + or −, own total), the status, the Overall Comment, the Note for the Report, each criterion, each competency and each check box. A Late set on the phone and a level typed on the laptop both stay.
6. A change older than what stands doesn't replace it, and is no error. Live, it is kept in the history. The device that sent it then shows the newer one.
7. Clear, Clear Row and Clear Column keep their time too. A mark made before the clear and sent after it stays cleared. One made after it stays, even from another device before it arrives.
8. A change the server refuses is not sent again, since it could put an older score over a newer one.
9. Every writer of a class takes the class's lock first, then the rows under it. Another order brings back deadlocks between saves.

### On the Device

1. Unsent changes and class copies are in IndexedDB, not localStorage. localStorage holds about 5 MB for the whole site: when it filled, a mark was refused and Colin's dot turned red. Two tabs could also erase each other's queued marks.
2. A new change is also noted in localStorage at once, under its own key, until IndexedDB has it. A mark is on the device the moment it is made.
3. Not chosen: a localStorage key for every save, and pruning class copies, because every teacher's classes grow.
4. FullVision hears about a full device before the teacher does. One past half its room reports to Sentry once a day, sizes only.

### The Sync Dot

1. A failed save is never silent, and never a banner. It shows on the sync dot only.
2. What was typed stays in its box wherever the page can keep it (the lead's call).
3. The dot is red for a teacher's change that can't be kept or sent. A class copy that can't be kept never turns it red.

### Opening FullVision

1. The class saved on the device shows at once, locked, while the server checks the sign-in. Until the check ends nothing from the server shows, and nothing is written or sent. Reads outside the data layer wait too. This is the computer app. The phone page opens the saved class unlocked, on the sign-in saved in the browser, without asking the server first.
2. A sign-in that was revoked but hasn't expired shows the saved class, locked, until the answer comes.
3. A check that fails, or finds another user, takes the class data off the device and goes to Sign In. What was done while the check ran is dropped. What already waited from an earlier visit stays for that teacher's next sign-in.
4. With no answer the check ends by itself, so a teacher with no internet can work.
5. The class on screen stays open, even if another device has opened a different one since.
6. A link straight into Demo Mode asks first when saves are waiting to be sent (the lead's call). The app asks only about saves left from before December 29. Newer ones aren't lost: they stay on the device for the next sign-in.
7. **The wait shows the logo with its bars rising, and a new funny line every couple of seconds** (Colin, Dec 31 2026, who missed it after the rebuild). It is on the computer app, the phone page, the student page and both iPhone apps, for any whole screen on its way; a wait inside a screen keeps a small spinner. Students have their own lines, never about marks. On the web it is in the page itself, so it shows before any code has come.

### Class Settings on Two Computers

1. The server has the one true copy of a class's settings. The device's copy gives way to it on every load.
2. A save sends only what the teacher changed.
3. Categories edited on a stale list aren't saved over another device's change. What was typed is listed beside the new list.

## Undo and History

1. A column deleted by accident can be brought back with Ctrl or Cmd+Z, on the Gradebook and on Assignments: "teachers need to be able to control-z to undo if they delete columns by accident." The ruling says past a reload. **The app differs:** it forgets its undo steps at a reload, and on Assignments when the page is left; after that a deleted assessment comes back only from Recently Deleted.
2. **Every change to a mark is kept as history:** the student, the piece, the criterion or competency, the old and new value, who made it and when. A move is recorded as the old place cleared and the new one set.
3. The database writes the history itself. Nobody can write or change it. No screen shows it.
4. A cleared mark keeps its history. So does one lost when its criterion or competency is removed.
5. History is kept 2 years after something else took its place. A mark that still stands is never touched, however old. It goes sooner only with its class or with a permanently deleted student. Live, the history of anything else deleted for good, such as an observation, goes with it.
6. **History of an assessment deleted for good is also kept 2 years** (Colin, December 10). `privacy.html` promises it too. **The live database doesn't do it:** `fv.work_forget` and `fv.rubrics_forget` (`database/functions/clear-out.sql`) delete the history with the assessment or the rubric. The old tables keep theirs, for changes before December 29.
7. The live history also holds comments and every other field that was changed, such as an observation's words or a student's details. `privacy.html`, "Change history", names only scores, levels, ticks and term ratings.
8. History from before December 29 was not brought over. It is in the old tables.

## Recently Deleted

1. A deleted assessment waits 30 days in Recently Deleted, with everything under it: scores, statuses, comments, linked observations, students' work and files, its quiz and the tries. A restore brings it all back.
2. Delete asks first: "It moves to Recently Deleted with its scores and the work students sent. You can restore it there for 30 days." Undo restores it.
3. Restore and Delete Forever are in the Assignments ⋯ menu, on the computer, with the days left. Delete Forever asks first: "Its scores, comments and the work students sent can't come back."
4. Students' work stays the 30 days, seen by no one.
5. A deleted rubric waits 30 days there too, with its scores. A restore puts it back on every assessment it was on (the lead's call).
6. Between devices, the newer delete or restore wins.

## Deleted for Good

The ruling: the live database deletes exactly what `privacy.html` says, when it says ("Yes, same schedule"). It doesn't yet: see 4, 5 and 7. The page is a promise to families, so a length of time changes in both or in neither. Anything that deletes data needs Colin's review.

1. **A class, and an account:** 30 days after it is deleted, with every record in it. A student in no other class goes too. An account's sign-in goes with it, the email and the password (Colin, Jan 1 2027). Its student cards open nothing from the moment it is deleted, so no student hands in work nobody will see. Restore turns them back on.
2. **An assessment, and a rubric nothing uses:** 30 days after it is deleted, or at once with Delete Forever. A rubric waits while a deleted assessment, or a copy of it, still needs it.
3. **A withdrawn student:** at once, with Delete Permanently. Their marks, work, reports, history and cards in that class go with them, and there is no Undo.
4. **History of changes:** 2 years ("Undo and History", 5 and 6).
5. **Photos, recordings and files students handed in:** with their class, or once the class has gone a year without being opened. The grades and comments on them stay. "Opened" was ruled to mean a teacher opening the class, not a load in the background (`docs/decisions/topics/student-page.md`). Live, any load counts. The phone page loads every class that isn't archived, so for a teacher who uses it those never reach the year.
6. **Anything else deleted,** such as a bulletin, a hand-in, an observation or a drawing on a page: the next day, once Undo can no longer bring it back. A drawing the student was already given stays until the next Return. Not on the nightly list, so hidden until the class goes: a deleted competency, category or unit, and a report copy removed with Didn't Print, which holds the student's pages.
7. **Tries at card codes:** `privacy.html` says each try is kept 30 days. The live tables log only codes that match no card, and keep them about a day. Wrong birthdays, numbers and passwords are timed on the card. The old log (`student_submit.attempt`) was cleared only when a card was scanned through the old functions, so since December 29 nothing in the repo clears it, and its rows will pass 30 days.

## Class Backups

1. **A restore is always a new class,** with new ids, so it never writes over one. A class that still exists shows twice. Its links to copies in other classes are dropped.
2. Restore is in the class list, with New Class, because it makes a class.
3. A student already in another of the teacher's classes keeps one record, matched on student number. A file saved by the live app is matched on the student's own record only, so one whose record is gone and was made again comes back twice.
4. Everything the file holds comes back: settings, competencies, students, assessments, every score and comment, rubrics, observations, ratings, goals, reflections, levels set by hand and notes.
5. A backup from before November 2026 has no class settings. The class takes the name given and the defaults.
6. Bulletins, quizzes and photos of students' work are not in a backup, and the file and the window say so. They also say "What students wrote in Reflect is not in a backup." (the lead's words).
7. A restore is one change, and waits safely with no internet. If the server refuses it, the class goes and the teacher is told. That was ruled a failed restore and not a sync problem, but the live app also turns the sync dot red.

## Download All My Data

1. One button makes one Excel workbook of every class and all the writing, so no teacher is trapped. Archived classes are in it, marked Archived.
2. Grades are as shown on screen, in the class's grading style.
3. It is organized, if dense, with no internal ids.
4. It only reads. Bringing a class back is Class Backup's job.
5. Withdrawn students are on the Summary, marked.
6. A test fails when something a class holds is left out of the file.

## Server Errors

Colin asked for these after sending work failed for ten days and only students noticed.

1. `student-submit` and `teacher-cards` send Sentry one event when a request ends in their own fault: a database or code error, a missing secret, sign-in unreachable, or the wrong region. A student's ordinary refusal sends nothing.
2. An event holds the function, the route, the outcome and the kind of error. For a database error it adds the code and the first line, with every value masked. It never holds anything from the request: no body, code, password, token, id, name, address, header or browser name.
3. At most one event per route a minute and ten in all, and never a delay to an answer. It is off without the secret `SENTRY_DSN_EDGE`; whether that is set is in `docs/ROADMAP.md`, "Under the hood".
4. The privacy page says these reports are sent and what they hold.

## The Old Tables and the Old Data Layer

No live screen saves a class through these. They stay for the reasons in `docs/status/removing-old-code.md`, 1.

### The Old Tables

1. They are kept until the end of July 2027, and deleted only on Colin's word.
2. The ruling was that they get a copy of every live change for a month after the move, as the way back, and are then locked. The copying was stopped on December 29, the day of the move, and they are not locked (`docs/ARCHITECTURE.md`, "The database"). No entry records who ended the copying early. Going back starts by copying what was saved since (`database/README.md`).
3. A save that still reaches them is counted, reading only, and entered again by hand: "Yes, just check".
4. What the live side deletes for good is deleted from them too (`database/README.md`).
5. Every writer of marks locks the parent row (piece, student or competency), then the class, then the rows under it. A criterion or check box is locked after the class. Accepted: a restore that adds students or pieces can still rarely deadlock, and is sent again.
6. The newer mark wins there too, with gaps: the Note for the Report, a restored backup and a rubric change that moves marks give a mark no time of its own, so an older change sent later can still be saved. A mark from before December 18 counts as made when its row was last written.
7. A comment alone is not in their history.

### The Old Data Layer

1. The outbox holds 500 changes at most. A score refused because it is full, or because storage is, is not sent again. Refusals, and older scores landing over newer ones, are counted in Sentry with nothing from the scores. Those counts watch only this outbox.
2. A class copy unused for 14 days goes.
3. A settings save left waiting by an older app is thrown away if it differs at all from the server's. An old offline change can be lost this way; accepted, since it can't be told from a stale value. So before each release, every computer opens the app online and waits for a green sync dot.
4. A category save that waits says why: an expired sign-in, or another tab. Category edits kept on the device are never purged.
5. Undo's second send stays, though it costs an extra call. It alone restores a mark from a tab that is behind.
