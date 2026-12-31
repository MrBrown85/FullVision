# Quizzes

What holds now. It replaces `DECISIONS.md`, "Quizzes (2026-11-17)", and 14 decision files dated December 5 to 9 2026, listed at the end. Who said what, and when, is in git history. **(waits on Colin)** marks a point built before he answered it.

## What a Quiz Is

1. A quiz is a way to do an assessment ("They Answer a Quiz" on the form). It is not a new kind of grade or a page of its own.
2. It feeds the scoring the teacher picks. It starts on Competencies in Proficiency and Both classes, and on Points in Letter classes.
3. Where nothing here says otherwise, it works as Schoology and Teams quizzes do. "Teachers will not want to learn new systems."
4. Each class's quiz stands alone. Nothing holds results for another class: a teacher with two blocks chooses when to return each.
5. It is graded in its own card on Assignments. There is no second results screen. A quiz score in the Gradebook opens that card. Confirm is the card's one filled button.
6. Class Results has Results by Question: each question's right and wrong counts, and the most common wrong answer.
7. Quizzes are not in a class backup, and both the backup and Restore say so. Download All My Data has them, with the right answers, because that file is the teacher's alone.

## Tries and Settings

1. One, two or unlimited tries, Best or Latest. A new quiz has one try, with shuffle on. Reopen gives one student another.
2. Best compares tries by percent, and the later try wins a tie. The whole try counts, never a mix. On a one-try quiz, a try given with Reopen is the one that counts.
3. The teacher chooses what comes back: the grade only; the grade and which were right; or those and the answers. It starts on the last.
4. Unfinished answers are saved on the server as the student goes, so another device can carry on.

## From Answers to a Grade

**Any change here, or to Best (Tries and Settings, 2), needs Colin's review.** The student's own total is his ruling. Points 6 to 8, and Best comparing tries by percent, are the build's rules.

1. A suggestion is not a grade until the teacher confirms it, in every class, even one that returns every save at once. Picking a level in the card saves it at once. Confirm asks first, names what moves and offers Undo.
2. A competency needs three questions before a level is suggested. A 0-point question is no evidence and doesn't count toward the three. A points quiz suggests its total however many questions it has.
3. A quiz can suggest Extending, by the class's Points to Proficiency table.
4. A question may count toward no competency, and says so.
5. **A student's own total.** When a question doesn't count for one student, their score is out of what still counts: 8 / 9, never 8.889 / 10. Every grade worked out from the score uses that total. A class average is all points earned over all points possible. Confirm writes the own total, Undo puts back what was there, and a typed score keeps it.
6. Dropping a question for everyone lowers the quiz's total for everyone.
7. The first of these that applies decides an answer's points: Doesn't Count; Change Points; Count As Right or Full Points; points given to a Text answer; Points for This Answer; the key. Points never pass what the question is worth now.
8. Complete/Incomplete suggests Complete when nothing that counts was left blank.
9. Confirm again replaces only a score an earlier Confirm wrote and nobody has touched. It never replaces one set by hand.
10. A student's marking is stored only beside a score it agrees with. Otherwise the earlier marking stays, and the results say Changed Since Confirmed.
11. The Score on a points quiz can be typed in the card. Confirm and Update then leave it alone.
12. Excused and Late are on every quiz that was sent.
13. A change that moves a returned student's score sends them back to To Return.
14. A quiz stays in To Grade, and in the app icon's count, until every sent answer is assessed and its levels are confirmed.

### Text Assessed by Level (waits on Colin)

1. The question is worth 0 points and never touches a score or a percent. Points overrides don't reach it; Doesn't Count and Drop This Question do. It is offered in Competencies scoring, not in Letter classes.
2. The suggestion is the average of the pieces, a half rounding up. Each question assessed by level is one piece. The points questions together are one more piece, if there are three or more.
3. One question assessed by level is enough for a suggestion. A blank is no evidence, not Emerging. An answer not yet given a level waits, and counts in To Grade. A new answer from the student clears its level.
4. The student sees the level's name and descriptor after Return, never a figure.

Open: the average, or by hand; a blank as Emerging; Letter classes. The rules are written into `layer/grades/quiz.ts` and `quiz-scores.ts`, and are switches in `QUIZ_LEVEL_RULES` (`shared/calc.ts`). Change both.

## What the Student Sees

1. The answer key never reaches a student's device before Return.
2. See Your Quiz is on the returned piece's card and on Your Feedback, only once the server says it is returned. The grade shown is the page's own Your Result.
3. In a class that holds grades, the student sees the quiz exactly as last returned: the try, its marking and its notes. Any change waits as a draft, and putting it back ends the draft. A note removed since stays with the student until Return **(waits on Colin)**.
4. What the student can't see is no change: the same marking confirmed again, a review of an answer, or an Only Me comment makes no draft.
5. In a class that returns every save at once, a changed marking or note returns the piece again and shows as New.
6. Each comment on an answer is For the Student (the default) or Only Me. An Only Me comment never reaches a student.
7. Right and wrong carry a word and a mark as well as a colour: Right, Partly Right, Not Right, Not Assessed Yet.
8. On a real sign-in, nothing of a returned quiz is kept on the student's device.
9. Preview as Student follows the server's rules and writes nothing.

**For Colin:** Your Plan From Last Time goes on the next piece to do, which can be a quiz, where there is no Hand In Work. Which piece should a plan belong on?

## Kinds of Question

Choice (one or several right), True or False, Number (with a tolerance), Text, Short Answer, Fill in the Blanks, Matching, Ordering, and Passage, which groups questions.

1. **Short Answer:** 1 to 20 accepted answers, with Ignore Capitals, Spaces and Accents. Any other answer goes To Assess (the default) or counts wrong. An answer is up to 200 characters.
2. **Fill in the Blanks:** 1 to 20 blanks and an optional Word Bank.
3. **Matching:** extra matches and repeats are allowed. Partial Credit or All or Nothing.
4. **Ordering:** every item is placed once, marked by steps or all at once. It never starts in the right order, and an order left untouched is Not Answered.
5. **Number With a Unit:** fractions can be allowed, and the box opens the full keyboard. With Unit Required the student isn't shown the unit, and a missing or different one counts wrong or goes To Assess.
6. **Passage:** its questions stay together and in order, even when shuffled. A question added under it after a try started is listed under it.
7. Matches and ordering items are always shuffled, even with Shuffle Choices off. One added after a try started takes a fair place, and the rest keep their order. A choice added to a Choice question comes last.
8. Spaces are trimmed from the ends of every typed answer. Spaces alone are not an answer.
9. Once a question is answered, its kind is locked. Its parts can be reworded or moved, not added or removed.
10. The marking rules are part of the key and are never sent to a student.
11. Count As Right is on every kind but Text.
12. While an answer waits to be assessed, Return All leaves that student out and says who and why. Returning just that student asks first. A Short Answer the key doesn't take, or a number with its unit missing or different set To Assess, waits the same way.

### Pictures

1. One picture on any question, up to 2 MB and 1600 px. It is kept in Canada, never public, and a student reaches it by a link that works for 10 minutes.
2. It is resized on the teacher's device, with its location removed. One still over the size is refused in plain words **(waits on Colin)**.
3. A HEIC picture works where the browser opens it. Elsewhere the page asks for a JPEG or PNG. No HEIC decoder is added.
4. A Description for Screen Readers, up to 300 characters, is required to save **(waits on Colin)**.
5. A picture goes when no question names it, and with its quiz, assessment or class. One never saved with its quiz is never sent. One taken off a question is deleted for good after a day **(waits on Colin)**. One that a question of its quiz names is never deleted.
6. A copied quiz gets its own copy of each picture.
7. One that can't be shown says "The picture can't be shown."

## Changed While Students Write

Points 2 to 4 and 6 were the build's calls, not Colin's.

1. No answer is ever discarded silently, and nothing of the key is sent to a student.
2. Only a change the student can see counts. A change to points or the key gives no notice, because a notice would give the key change away. Nor does a new order of choices.
3. The answer is kept, and the student is asked to check it. Keep My Answer, a new answer or sending clears the notice.
4. An open page learns of the change at its next save. Added or removed questions wait for the next open.
5. A question left out of a quiz is kept while a returned note names it.
6. The teacher sees "Answered Before the Change" only for a change made while that try was open and not checked since.

## Writes Later

Points 2, 3, 5 and 6 **wait on Colin**.

1. A student who hasn't sent a quiz can be given a day of their own, today or later, on the quiz's card.
2. Missing or Excused wins over the day. The ruling was that taking the status off brings the day back; since December 29 the app erases the day instead (`layer/marks.ts`). Giving a day on the card takes Missing or Excused off.
3. The quiz opens to that student on the day, by the class's own rule, and is closed to them before it. Their day takes the place of the due date.
4. Their answers are graded and returned like anyone's.
5. They aren't Missing until the day has passed, and Mark Missing passes over them until then.
6. Classmates get back only the grade and their own answers until the late writer is done: a confirmed try, no try left, or the window closed. A reopened try not yet sent is never done. A quiz that shows the grade only is unchanged.
7. The day isn't copied with a quiz or kept in a backup.

## Corrections

Points 3, 5, 8 and 9 **wait on Colin**.

1. A switch on each quiz. Points Back is None, Half or All, and starts at Half. Corrections need Right and Wrong in Shown on Return: turning Corrections on turns it on, and turning it off turns Corrections off.
2. Students fix once, all together, with an optional What Went Wrong of up to 500 characters.
3. Only an answer the key marks Not Right can be fixed, and only on Choice, True or False, Number and Short Answer. Not Partly Right, a 0-point question, or one the teacher decided, dropped or gave full points. A quiz that shows the grade only, or whose answers wait for a late writer, offers no fixes.
4. Right answers stay hidden until the fixes are sent. With nothing to fix, they show as the quiz shows them.
5. A right fix earns that share of what was missed, never more than the question is worth. A wrong fix changes nothing. Under Best, each try is compared with its own fixes.
6. A fix moves the suggestion only. The grade moves at Update and Return, and a level picked by hand never moves.
7. The teacher sees every fix on the quiz's card, and how it went.
8. Fixes belong to the returned try. A reopened try returned again can be fixed again. Deleting a question deletes its fixes.
9. Show Answers to Everyone ends fixing for good, and asks first. Fixes already sent keep counting. Turning Corrections off and on doesn't reopen it.

## Files This Page Replaced

Code comments still name these. Read one with `git log -p --diff-filter=D -- docs/decisions/<name>`.

| File                                          | Section                                                                     |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| `2026-12-05-quiz-board-calls.md`              | What a Quiz Is; From Answers to a Grade; What the Student Sees; Corrections |
| `2026-12-05-quiz-comments-wait-for-return.md` | What the Student Sees                                                       |
| `2026-12-05-quiz-grading-math.md`             | From Answers to a Grade; Tries and Settings; What the Student Sees          |
| `2026-12-05-quiz-no-linked-blocks.md`         | What a Quiz Is; Corrections                                                 |
| `2026-12-05-quiz-returned-copy.md`            | What the Student Sees; Changed While Students Write                         |
| `2026-12-05-quiz-type-storage.md`             | Kinds of Question; Text Assessed by Level; Pictures                         |
| `2026-12-07-quiz-added-items-and-trim.md`     | Kinds of Question                                                           |
| `2026-12-08-quiz-corrections.md`              | Corrections                                                                 |
| `2026-12-08-quiz-picture-sweep.md`            | Pictures                                                                    |
| `2026-12-08-quiz-pictures.md`                 | Pictures                                                                    |
| `2026-12-08-quiz-text-by-level.md`            | Text Assessed by Level                                                      |
| `2026-12-08-quiz-types-finish.md`             | Kinds of Question                                                           |
| `2026-12-08-quiz-writes-later.md`             | Writes Later                                                                |
| `2026-12-09-quiz-changed-while-writing.md`    | Changed While Students Write                                                |
