// The new app's browser tests that don't pass yet on the live data layer (docs/testing.md). Every other one runs on it, on a pull
// request on it alone. Run these: FV_LAYER=new FV_WAITING=1 npx playwright test. One that passes comes off the list, and
// none may go on it: scripts/waiting-shrinks.mjs.
//
// By file, then by title ("group › title" inside a describe): [why, about, match].
//   why    fake    it answers for the old server, or swaps out a function of the old app
//          store   it looks in, or fills, a place only the old app kept things
//          fault   the live app is wrong here, and it is being put right
//          wanted  the live app rightly does otherwise, by a decision, and the test still asks for the old way
//          never   what it starts from can't come about on the live layer, or no server ever held it
//          carry   e2e/translate/ can't carry the class it starts from
//          slow    it passes only on a faster machine
//          being sorted since <day>    it failed, and nobody has said why yet: it may be a fault in the live app
//   about  grade, save or access. Left out for anything else.
//   match  for those three, what guards the same on the live layer: 'file: its test's full title', or 'none: what is missing'
/** @type {Record<string, Record<string, readonly [why: string, about?: 'grade' | 'save' | 'access', match?: string]>>} */
export const WAITING = {
  'new-add-work.spec.js': {
    'in Demo Mode › a sticker names its piece and says so, and two on one page name no one (N3 N8)': [
      'store',
      'access',
      'database/tests/students.test.mjs: a sticker names the same student on every device, and one from a sheet that was replaced still says whose it was',
    ],
    'in Demo Mode › one pile, two classes: each file goes to its own class, and a name in both waits (P1 P4 P6 P7 P10 P12)':
      [
        'carry',
        'access',
        'tests/pile-of-two-classes-door.test.js: each file goes to its own student in their own class, and a name in both waits and is not sent',
      ],
    'in Demo Mode › a student the server names meanwhile keeps their file, what is said of it, and the keyboard’s place':
      ['never'],
    'pages refused after the page was left are back on the student next time, and gone once taken off (E10 R3 U8)': [
      'fake',
      'save',
      'e2e-saves/add-work.spec.js: photos turned down after the teacher ${how} are back on their student, still there after a reload, and go in when added again',
    ],
    'a class that didn’t load is not called one with no students, and Try Again brings it': ['fake'],
  },
  'new-app-demo-left-early.spec.js': {
    'the new app: a quick click away from Demo Mode still gives the whole class': ['fake'],
  },
  'new-app-errors.spec.js': {
    'a student who came in the wrong shape shows as a blank, and is told by the field alone': ['never'],
  },
  'new-assessment.spec.js': {
    'a link to a class made on another device waits for the server’s list': ['fake'],
    'when that list can’t be read it says so, and opens the class once it is': ['fake'],
    'a class that fails on its way is not said to be deleted, nor the internet to be out': ['fake'],
    'a class that didn’t load says so, with Try Again and no form': ['fake'],
    'an address that comes to name another class opens a form for it, and asks before what is typed goes': ['fake'],
    'says another class was opened, when one is while this one is on its way': ['fake'],
    'pressed twice with no internet it makes one, sent once and before its first score (K8)': [
      'fake',
      'save',
      'e2e-saves/offline.spec.js: an assignment made with no internet lands with the scores typed on it',
    ],
  },
  'new-assignments-grading.spec.js': {
    'the + on a student’s work takes files and a link as that student’s work, and nobody else’s (G38)': ['wanted'],
  },
  'new-assignments.spec.js': {
    'counts work sent since the class was read once a card is pressed (D14)': ['fake'],
    'asks for a quiz’s answers once its class has come, though the page was open before it (D14)': ['fake'],
    'says aloud that the class is being checked, then what came, each once (D26)': ['wanted'],
    'a folder closed is saved with the teacher’s settings, for every device (F9)': [
      'fake',
      'save',
      'database/tests/notes.test.mjs: a teacher’s own starters, sentences, wording and choices are on every device, whatever class is open',
    ],
  },
  'new-bulletins-following.spec.js': {
    'asks once on opening and once each turn, and for the new class alone once another is opened': ['fake'],
    'asks for nothing once the page is left, and once again on coming back': ['fake'],
    'asks for nothing while the page is locked, and once when it opens': [
      'fake',
      'access',
      "e2e-saves/start-up-checked.spec.js: Bulletins asks the server for nothing of the class before the sign-in is checked, ${isGood ? 'and for it once that passes' : 'nor once it is turned down'}",
    ],
  },
  'new-bulletins-write.spec.js': {
    'in Demo Mode › an open list is read again when a student opens the bulletin (W10)': ['carry'],
    'signed in › one the server turns down comes back into the empty box with why, or waits under a full one (R7 R9 R10 R11)':
      [
        'fake',
        'save',
        'database/tests/bulletins.test.mjs: one the server turns down keeps its words on the device until the teacher has dealt with it',
      ],
    'signed in › with no internet, words wait as Not Sent Yet and can be taken back (R3 R4)': [
      'fake',
      'save',
      'database/tests/bulletins.test.mjs: a bulletin posted with no internet is posted once, and nobody sees it before every page of its file is stored',
    ],
    'signed in › with no internet a file is refused, and the draft is kept (R5)': [
      'wanted',
      'save',
      'database/tests/bulletins.test.mjs: a bulletin posted with no internet is posted once, and nobody sees it before every page of its file is stored',
    ],
    'signed in › a refused edit is back in the box with why, and what was there is back too (V9 V11)': [
      'fake',
      'save',
      'database/tests/bulletins.test.mjs: one the server turns down keeps its words on the device until the teacher has dealt with it',
    ],
    'signed in › goes to the class that is open, and no other (P9)': [
      'fake',
      'access',
      'e2e-saves/bulletins.spec.js: a bulletin goes to the class that is open, and what was half written for another stays there',
    ],
    'signed in › with a file the box waits until every page is up, and only then is it finished for students (R2)': [
      'wanted',
      'save',
      'database/tests/bulletins.test.mjs: a bulletin posted with no internet is posted once, and nobody sees it before every page of its file is stored',
    ],
    'signed in › a page that never goes up is tried again, then nothing is posted and the draft stays (R6)': [
      'wanted',
      'save',
      'database/tests/bulletins.test.mjs: a bulletin posted with no internet is posted once, and nobody sees it before every page of its file is stored',
    ],
    'signed in › a refused pin goes back by itself, before the server says anything more (U9 T12)': [
      'wanted',
      'save',
      'database/tests/access.test.mjs: a setting that is not possible is refused, and the one before it stays',
    ],
    'signed in › Pin and Delete show at once with no internet and go later (U9)': [
      'fake',
      'save',
      'database/tests/bulletins.test.mjs: an edit made on one device and a pin on another are both kept, and work still a Draft is not named to students',
    ],
    'signed in › says when who has seen it could not be read, and one deleted elsewhere goes when Remind is pressed (W11 W12)':
      ['fake'],
  },
  'new-bulletins.spec.js': {
    'in Demo Mode › leads to the linked work, the link and each picture, and to the student’s own Bulletins (N4 T3 T5 T6 T10)':
      ['wanted'],
    'signed in › never calls bulletins that did not load none, and Try Again brings them (M9)': ['fake'],
    'signed in › offers nothing to write with where the server has no bulletins (M10)': ['fake'],
    'signed in › offers no View as Student in a class with no students (N4)': ['fake'],
    'signed in › shows View as Student beside the notice when another device has turned the Student Page off, as today’s page does':
      ['fake'],
    'signed in › reading only: never shows one class’s bulletin on another’s page, though its answer comes late': [
      'fake',
      'access',
      'tests/late-answers-stay-in-their-class-door.test.js: a class’s bulletins that come late are not on the page of the class picked since',
    ],
  },
  'new-class-settings-grading.spec.js': {
    'counts the year so far, though a report was in view (A9 S21)': ['fake'],
  },
  'new-class-settings-student-page.spec.js': {
    // The locks: e2e-saves/card-unlock.spec.js.
    'one press makes one set, ticked students are replaced once asked, and locks come off (I11 I14 J9)': [
      'store',
      'access',
      'tests/student-cards-made.test.js: makes one for each student with none in hand, in place of the card the list shows, and prints what opens',
    ],
    'each student has a sheet of stickers, and one keeps the same code (I21, I24)': [
      'store',
      'access',
      'database/tests/students.test.mjs: a sticker names the same student on every device, and one from a sheet that was replaced still says whose it was',
    ],
  },
  'new-class-settings-students.spec.js': {
    'what is typed for a new student stays, and saves, when the server names them': ['never'],
    'a change made offline is kept, and only the sync dot says so': [
      'carry',
      'save',
      'database/tests/device.test.mjs: a level given offline shows at once, outlives closing the app, and is stored when the internet is back',
    ],
    'a change that is refused says so in its row, and the words stay until they are saved': [
      'fake',
      'save',
      'tests/student-boxes-door.test.js: a change that is refused says so in its row and is not kept, and the words stay until they are saved',
    ],
    'another device’s change takes the place of refused words, and the row says no more of them': [
      'fake',
      'save',
      'tests/student-boxes-door.test.js: another device’s name takes the place of refused words, and the row says no more of them',
    ],
    'leaving one box for another in one step keeps the refusal of the box left': [
      'fake',
      'save',
      'tests/student-boxes-door.test.js: going from one box to the next keeps what was said of the box left',
    ],
    'a teacher who can only view the class changes nothing': [
      'fake',
      'access',
      'database/tests/access.test.mjs: an adult who may only view a class reads its marks and changes none',
    ],
    'a box saves when it is left; Enter and the arrows go down and up its column (D4, D5)': [
      'fake',
      'save',
      'tests/student-boxes-door.test.js: a box saves as it is left, once, trimmed, and one left as it was sends nothing',
    ],
    'Add Student saves one and starts the next, and a blank first name is refused (C5, C6, C8, C9)': [
      'fake',
      'save',
      'e2e-saves/class-list.spec.js: a class list adds, renames and withdraws who is ticked, every score stays with its student, and a save sent twice adds one student (G14-G18)',
    ],
  },
  'new-class-settings.spec.js': {
    'looking at a class, an archived one too, makes it the open one nowhere, and is noted once a day (A8, A10)': [
      'fake',
    ],
    'a class the address names is read before the others, and one that arrives later is read too (B5, B7)': ['fake'],
    'a class made a moment ago keeps what is being typed as the server names it (A17)': ['never'],
    'a class picked before it is read says it is loading, with nothing to edit (B5, B7)': ['fake'],
    'the name, block and late work policy save as they are left, and the list follows (O3, O7-O11)': [
      'fake',
      'save',
      'tests/class-details-door.test.js: each saves as it is left, trimmed, as one change of its own',
    ],
    'changes the description on leaving it (O6)': [
      'fake',
      'save',
      'tests/class-details-door.test.js: the description is sent once, and not again when it is left as it was, whatever spaces it has',
    ],
    'what is typed is saved by every way out, and stays while the list redraws (A16, A17, AB2)': [
      'fake',
      'save',
      'tests/class-details-door.test.js: what is typed is saved when the teacher goes to %s with the cursor still in the box',
    ],
    'words saved on another device replace those being typed over, for good (A18)': [
      'fake',
      'save',
      'e2e-saves/newer-copy.spec.js: words typed in Class Settings give way to newer ones for the same box, and stay when another box changes',
    ],
    'offline, a change shows at once and is sent later (A23)': [
      'fake',
      'save',
      'tests/class-details-door.test.js: with no internet a change shows at once, says nothing of it, and goes when there is some',
    ],
    'the Student Page stays off when the server says no, and the tab says so (H3)': [
      'wanted',
      'access',
      'database/tests/access.test.mjs: a setting that is not possible is refused, and the one before it stays',
    ],
    'a reflection that can’t be saved stays as it was typed (M20)': [
      'fake',
      'save',
      'tests/reflection-not-saved-door.test.js: one that can’t be saved says so and stays as it was typed, and nothing of it is made',
    ],
    'a backup makes a new class, and a wrong file says so (Q1, Q5, Q7, Q8, Q11, Q18)': [
      'fake',
      'save',
      'e2e-saves/class-again.spec.js: Restore Class from Backup makes a class with the same students, marks and grades, and leaves the first alone',
    ],
  },
  'new-dashboard-inbox.spec.js': {
    'a picture that could not load is asked for again by itself at the next change (E10)': ['fake'],
    'files held over Roll Call: where they go, or that nothing takes them, and never that when others do (N5 N6)': [
      'fake',
      'save',
      'e2e-saves/add-work.spec.js: a pile of files goes to the students it names, its pages in order, once each though the connection drops (F11 R2 U3 U5)',
    ],
    'a folder dropped on Roll Call brings all its files, and nothing is saved before Add Work is pressed there (N8)': [
      'fake',
      'save',
      'e2e-saves/roll-call.spec.js: a photo dropped on Roll Call goes in for the assessment shown and the student it names',
    ],
    'with only a question waiting, files are chosen for one of three, the next one due picked (M6 M7)': ['fake'],
    'Handed In on Paper from an open stack takes the name out of Not In and adds a page (G11)': [
      'fake',
      'save',
      'database/tests/work.test.mjs: Handed In on Paper is only for those with nothing in',
    ],
    'Cards or Grid goes to the account, and a flag is saved with one press (X2 Y9)': [
      'fake',
      'save',
      'database/tests/notes.test.mjs: a teacher’s own starters, sentences, wording and choices are on every device, whatever class is open',
    ],
  },
  'new-dashboard-many-quizzes.spec.js': {
    'it asks about 20 pieces in the first minute, whatever happens': ['fake'],
    'left alone it asks about the next 20 each minute, and stops when none are left': ['fake'],
    'once the page is left it asks about no more': ['fake'],
    'with pieces left to ask about it never says All Caught Up, Send Work off': ['fake'],
    'with pieces left to ask about it never says All Caught Up, Send Work on': ['fake'],
    'a quiz found waiting shows with Send Work off while other pieces are left to ask about': ['fake'],
    'Try Again waits for the next minute when 20 have been asked about already': ['fake'],
  },
  'new-dashboard-quizzes.spec.js': {
    'left open, it counts a quiz answered since as the class changes (C8)': ['fake'],
    'left open, it asks about quizzes no more often than today’s, however often the class changes': ['fake'],
    'a quiz answer waiting on its own is asked for and counted, never All Caught Up (C8 C9)': ['fake'],
    'with Send Work off a quiz answer waiting is counted, alone, and nothing shows before it': ['fake'],
    'with Send Work off, To Grade still says how many grades in the class are not returned': ['fake'],
    'with Send Work off and no quiz answer waiting there is no To Grade, until one comes': ['fake'],
    'with Send Work off, quizzes that don’t load say so and can be tried again': ['fake'],
    'with Send Work off, a class known to have no quizzes says nothing when they don’t load': ['fake'],
  },
  'new-dashboard-signed-in.spec.js': {
    'shows a class from its saved copy at once, while the server says nothing (A8)': ['fake'],
    'a class whose load is refused says it didn’t load, and comes once it is asked for again': ['fake'],
    'Send Work turned on shows To Grade, never as work that didn’t load (C1 C9)': ['fake'],
    'signed in: says the work didn’t load, never All Caught Up, and tries again (A11 A12 C9)': ['fake'],
    'one quiz that never loads leaves the count so far, says so, and can be tried again (C8 C9)': ['fake'],
    'of classes picked quickly the last is shown: its own first load comes late (A8)': [
      'fake',
      'access',
      'e2e-saves/picked-quickly.spec.js: a class that arrives late never shows over the one picked after it',
    ],
    'of classes picked quickly the last is shown: the one before it comes after (A8)': [
      'fake',
      'access',
      'e2e-saves/picked-quickly.spec.js: a class that arrives late never shows over the one picked after it',
    ],
    'of classes picked quickly the last is shown: the one before it comes first (A8)': [
      'fake',
      'access',
      'e2e-saves/opening.spec.js: of two classes picked quickly the last is shown, and only its students: the first ${how}',
    ],
    'of classes picked quickly the last is shown: the one before it fails after (A8)': [
      'fake',
      'access',
      'e2e-saves/opening.spec.js: of two classes picked quickly the last is shown, and only its students: the first ${how}',
    ],
  },
  'new-dashboard.spec.js': {
    'the class menu is there only while the student list is shut, and an archived class gives way (A5 A7 A8)': ['fake'],
    'while a class is on its way its list does nothing to the one before, and another can be picked (A8)': ['fake'],
    'a class with nothing to show stays as it was until the next has loaded (A8)': ['fake'],
    'a page left while its class loads is not pulled back, and says it is loading (A3)': ['fake'],
  },
  'new-download-all-my-data.spec.js': {
    'saves the file today’s app saves, cell for cell (E1 E2 E3 E4 E5 E6 E7 E8 E9)': [
      'carry',
      'save',
      'tests/all-my-data-kept-answers-door.test.js: %s holds the same rows',
    ],
  },
  'new-expired-sign-in.spec.js': {
    'on a plane: their class, their name, and a mark that is sent once back': [
      'fake',
      'save',
      'e2e-saves/offline.spec.js: marks made with no internet all land, though the app was closed before it came back',
    ],
    'on Wi-Fi that answers nothing: their class': ['fake'],
    'never another teacher’s class': [
      'fake',
      'access',
      'e2e-saves/one-computer.spec.js: after Sign Out Anyway nothing of the first teacher is on the computer, for the next to see or send',
    ],
    'a class never opened here says it needs a connection, not that it has no students': ['fake'],
    'a class first opened while a mark was being sent opens on a plane too, once the mark has gone': [
      'fake',
      'save',
      'database/tests/device.test.mjs: a level given offline shows at once, outlives closing the app, and is stored when the internet is back',
    ],
    'a sign-in the server refuses shows on the sync dot alone, whose click goes to sign in': [
      'fake',
      'save',
      'e2e-saves/ended-sign-in.spec.js: one that can’t be renewed is said on the dot, and the mark waits for its teacher',
    ],
    'too old to save: a card says so, Later puts it away, and the dot still brings the new one (J5)': ['never'],
    'too old to save, with a note half written: Reload asks for it to be finished first (J5)': ['never'],
    'long writing is never lost when the sign-in ends: it is sent after signing in again (J6)': [
      'fake',
      'save',
      'e2e-saves/ended-sign-in.spec.js: no class stays on the computer, and a mark not sent yet goes at the next sign-in',
    ],
    'what was half-typed as the sign-in ended is what Copy Draft gives back, for the page it was typed on (J6 C11)': [
      'wanted',
      'save',
      'none: the box that gave them back is gone, by decision (S10)',
    ],
  },
  'new-frame-keys.spec.js': {
    'a problem with the saves is spoken once, and again only to answer a press; so is its end': ['fake'],
    'a problem heard on one page is not said again on the next, and its end is': ['fake'],
    'a page opened with a problem nobody has heard says it': ['fake'],
    'with forced colours the dot keeps its own, and a problem’s is not the one for saved': ['fake'],
    'the keyboard stays on the dot as it tries again, and it is no Tab stop when all is well': ['fake'],
  },
  'new-gradebook-names.spec.js': {
    'Show Only This Student keeps the student once the server names them (B19)': ['never'],
    'a link holds its student and its competency through a reload once the server names them (B19)': ['never'],
  },
  'new-gradebook-opening.spec.js': {
    'a class not on this device is loading until the server answers, not empty (A8)': [
      'fake',
      'access',
      'tests/returned-grades-on-their-way-door.test.js: is on its way, not empty, and Return gives nobody anything',
    ],
    'Try Again brings a class that didn’t load, asks once, and keeps the keyboard (A8)': ['fake'],
    'Try Again that fails too says so again, and can be pressed again (A8)': ['fake'],
    'an answer to Try Again that comes after another class was picked leaves that class alone (A8)': [
      'fake',
      'access',
      'tests/try-again-late-door.test.js: a class that comes late from Try Again leaves the one picked since open, with its own students',
    ],
    'a signed-in teacher’s score is sent, and one typed offline is kept and sent later (A11)': [
      'fake',
      'save',
      'e2e-saves/offline.spec.js: marks made with no internet all land, though the app was closed before it came back',
    ],
    'a quiz’s answers are counted once its class is here, and new ones at the next change (B13)': ['fake'],
  },
  'new-gradebook-rules.spec.js': {
    'work with no date is scored on the class’s own today (I7)': [
      'wanted',
      'grade',
      'database/tests/assessments.test.mjs: a grade on work with no date counts from the day it was first given, whatever is typed later',
    ],
  },
  'new-grader-comment.spec.js': {
    'one status at a time, and Missing or Excused takes no level by key or click (M1 M4 M5 M6)': [
      'store',
      'grade',
      'database/tests/marks.test.mjs: Missing work takes no score and says why, while the rest of the press lands; it can still be cleared',
    ],
  },
  'new-grader-levels.spec.js': {
    'picking and pointing at a level moves nothing else on KMT & States of Matter Lab beside the work (L32)': ['fault'],
    'picking and pointing at a level moves nothing else on Mid-Year Lab Skills Check (L32)': ['fault'],
  },
  'new-grader-opening.spec.js': {
    'the Grader asks for quiz answers again once more of the class has arrived': ['fake'],
  },
  'new-grader-points.spec.js': {
    'with work to show it fills the window, for students with nothing in too, on Data Reading Quiz': ['carry'],
    'with work to show it fills the window, for students with nothing in too, on Periodic Table Scavenger Hunt': [
      'carry',
    ],
  },
  'new-grader-recording.spec.js': {
    'sent again, it opens on the new one, with what changed, the comments moved once and the first levels outlined (J35–J38)':
      ['carry', 'save', 'e2e-saves/recordings.spec.js: comments on a recording sent again'],
  },
  'new-grader-revision.spec.js': {
    'one that fails says so, and keeps what was typed (R3)': [
      'fake',
      'save',
      'tests/return-for-revision-door.test.js: one that can’t be made says so, keeps the words, and asks for nothing',
    ],
  },
  'new-grader-work-signed-in.spec.js': {
    'asks for the newest hand-ins as it opens (A8)': ['fake'],
    'asks for the hand-ins once, however long it is open with nothing touched': ['fake'],
    'a page is a grey box, then its small picture, then the whole one, and never a broken picture (D18)': ['fake'],
    'a picture that comes after › is never under the next name (D20)': [
      'fake',
      'access',
      'tests/late-answers-stay-in-their-class-door.test.js: in the Grader, a picture that comes after the next student is opened is not under their name',
    ],
    'typed writing says it is opening, then that it didn’t, and opens on Try Again (F3)': ['fake'],
    'work that didn’t load says so beside the rubric or, where the class takes none, over it, and comes with Try Again':
      ['fake'],
    'opened before the list of work comes, the page keeps its height and says nothing was handed in when none is': [
      'fake',
    ],
    'work that comes after the page opened has its chip open it, and moves nothing until then (A6 B9)': ['fake'],
    'the chip opens nothing where nothing is in, or where the work already has its half': ['fake'],
    'in the wide font too › on a phone the chip that opens work covers nothing beside it, and nothing covers it': [
      'fake',
    ],
    'at 600 px the chip that says what came in stays, and Late goes (B23)': ['fake'],
    'Enter on the chip opens the work too': ['fake'],
    'Space on the chip opens the work too': ['fake'],
    'by finger › one tap on the chip opens the work, and leaves no line over it': ['fake'],
  },
  'new-icon-count.spec.js': {
    'signed in, it counts every class, is kept, and turning it off or signing out stops it (I2 I4 I5)': ['fake'],
  },
  'new-import-roster.spec.js': {
    'keeps and sends nothing from the file until it is saved, and never an email (F14, G1, G5)': [
      'store',
      'access',
      'tests/import-sends-nothing-early-door.test.js: nothing of it leaves the page before Add is pressed, and Cancel leaves nothing',
    ],
    'a withdrawn student is offered Re-enrol, and the same name with a different number is asked about (G15)': [
      'carry',
      'save',
      'database/tests/students.test.mjs: a withdrawn person added again comes back to their place and marks, not to a second one',
    ],
  },
  'new-kept-copy-safe.spec.js': {
    'nothing in a kept copy loads, runs, leads away or covers the page, with the site’s rules off': [
      'store',
      'access',
      'e2e-saves/kept-copy.spec.js: a printed copy from the database shows the report, and nothing in it loads or runs',
    ],
    'nothing in a kept copy loads, runs, leads away or covers the page, with the site’s rules on': [
      'store',
      'access',
      'e2e-saves/kept-copy.spec.js: a printed copy from the database shows the report, and nothing in it loads or runs',
    ],
    'copies already kept show every part, word and style they went home with': [
      'store',
      'access',
      'database/tests/reports.test.mjs: a printed report stays as it was printed when a mark changes, and opens on another device',
    ],
  },
  'new-observations-filters.spec.js': {
    'a card’s linked work says its whole name when it is cut short (F7)': ['store'],
  },
  'new-observations.spec.js': {
    'signed in › asks once each visit for older notes a saved class may lack, until they are in (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'signed in › opened with no internet, asks for them when it comes back, with the page still open (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'signed in › back online, asks for them itself when the class has not changed (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'signed in › back online, the class brings them when it comes again, with this page not open (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'signed in › having asked before the internet went, asks again at the next visit (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'signed in › a private note being shown stays shown when its save finishes': ['never'],
    'signed in › a student picked before the server names them stays picked once it has (B9)': ['never'],
  },
  'new-print-reports-saves.spec.js': {
    'Print without the drafts leaves them waiting, a Return that fails prints nothing, and words being typed print (Z15 Z16 W28 T21)':
      [
        'fake',
        'grade',
        'tests/print-and-a-return-door.test.js: a Return the server refuses prints nothing, keeps no copy and says so',
      ],
    'a class that can’t be checked is printed only on a yes, and a No keeps no copy (Z18)': [
      'fake',
      'save',
      'e2e-saves/print-unchecked.spec.js: a class that can’t be checked is printed only on a Yes, and a No keeps no copy',
    ],
  },
  'new-print-reports.spec.js': {
    'with every part on, nothing a teacher or student said in private is on paper, and no code but the page’s own (AB11 U10 U21 U24 U25 Y15 Y16 Y20 Y21)':
      [
        'carry',
        'access',
        'tests/private-words-off-the-paper-door.test.js: in a %s class with every part on, the report and its feedback pages have what is open and nothing private',
      ],
    'each report prints its own term’s observations, comment, attendance, habits, focus area and student’s words, and no other’s':
      [
        'never',
        'access',
        'tests/report-has-its-own-terms-words-door.test.js: %s’s report has its own, and nothing of the other’s',
      ],
    'Print Reports, opened by its address, waits to hear which grades are returned': [
      'fake',
      'access',
      'tests/returned-grades-on-their-way-door.test.js: once it has come, every page has it right, and no draft is on paper',
    ],
    'Write Comments, opened by its address, waits to hear which grades are returned': [
      'fake',
      'access',
      'tests/returned-grades-on-their-way-door.test.js: once it has come, every page has it right, and no draft is on paper',
    ],
  },
  'new-quiz-making.spec.js': {
    'signed in, New Quiz makes the form a quiz when the class’s answer comes, but not after 5 seconds (A4)': [
      'fake',
      'save',
      'tests/new-quiz-link-door.test.js: makes a new assessment’s form a quiz',
    ],
    'signed in, an assessment already made is never a quiz, one that can’t be read is left alone, and a quiz waits for the class’s scores (A10 B15 B17)':
      [
        'fake',
        'save',
        'tests/new-quiz-link-door.test.js: never makes one already made a quiz, and saving that one saves no quiz',
      ],
  },
  'new-quizzes.spec.js': {
    'in Demo Mode › a click of its own on a level already saved clears it': [
      'store',
      'grade',
      'tests/quiz-level-pressed-again-door.test.js: a level pressed again comes off, and the student has no grade',
    ],
    'in Demo Mode › too few questions suggest no level, but one can be picked; an answer from before a change says so (K11 N9)':
      [
        'carry',
        'grade',
        'tests/new-quiz-scores-same-as-today.test.js: a quiz’s answers come to the same marks and the same scores as in today’s app',
      ],
    'signed in › answers that arrive late never show under another quiz, nor in another class (M5 X3)': [
      'fake',
      'access',
      'tests/late-answers-stay-in-their-class-door.test.js: a quiz’s answers that come late are not under the next quiz, nor under one asked for in another class',
    ],
    'signed in › says so when the answers can’t be read, and Try Again brings them (X3)': ['fake'],
    'signed in › sends the points for a written answer once, for that try and question (O3 O5)': [
      'fake',
      'grade',
      'e2e-saves/quiz.spec.js: a quiz is made, taken, marked, returned, read by each student and printed',
    ],
  },
  'new-reporting.spec.js': {
    // Its match holds the class. Nothing holds the student or the report on the live layer.
    'signed in › never shows another class’s, student’s or report’s words while one is loading': [
      'fake',
      'access',
      'e2e-saves/picked-quickly.spec.js: a class that arrives late never shows over the one picked after it',
    ],
    'signed in › says nothing of a comment the server has not told of yet, after the page unlocks too': ['wanted'],
    'signed in › with no internet, counts what this device has, beside the line that says so': ['fake'],
    'signed in › says a class did not load, never that a comment was not written, and Try Again brings it': ['fake'],
  },
  'new-settings.spec.js': {
    'a teacher with no classes and no password is sent a link to choose one': [
      'fake',
      'access',
      'tests/password-link-door.test.js: a teacher with no classes is sent a link to choose a password, at their own address',
    ],
  },
  'new-sign-in.spec.js': {
    'never says No Classes when the classes could not be read': ['fake'],
  },
  'new-starters.spec.js': {
    'in Demo Mode › says where starters are used, and each row says what it sets and its Times Used (K3, K4, K6, K8)': [
      'store',
    ],
    'in Demo Mode › says so when this device is full, until a save is kept (K15)': [
      'wanted',
      'save',
      'database/tests/device.test.mjs: a mark there was no room to keep on the device still reaches the database',
    ],
    'signed in › a new starter keeps its open form, its words and the keyboard when the server names it': ['never'],
  },
  'new-student-newer-copy.spec.js': {
    'a goal and a reflection being typed stay when a newer one comes, and are what is saved': [
      'fake',
      'save',
      'e2e-saves/newer-copy.spec.js: a ${name} being typed stays when a newer one comes, and is what is saved',
    ],
    'a goal box opened and saved with nothing typed leaves the newer goal, there before or not': [
      'fake',
      'save',
      'e2e-saves/newer-copy.spec.js: a ${name} opened and saved with nothing typed leaves the other device’s newer one',
    ],
    'a reflection box opened and saved with nothing typed leaves the newer one': [
      'fake',
      'save',
      'e2e-saves/newer-copy.spec.js: a ${name} opened and saved with nothing typed leaves the other device’s newer one',
    ],
    'an override opened and saved with nothing changed leaves the newer level, reason and day': [
      'fake',
      'save',
      'e2e-saves/newer-copy.spec.js: a ${name} opened and saved with nothing typed leaves the other device’s newer one',
    ],
    'a self-assessment opened and saved with nothing changed leaves the newer one': [
      'fake',
      'save',
      'e2e-saves/newer-copy.spec.js: a ${name} opened and saved with nothing typed leaves the other device’s newer one',
    ],
    'Edit Student saves only what was changed in it, over a newer copy': [
      'fake',
      'save',
      'e2e-saves/newer-copy.spec.js: Edit Student saves only what was changed in it, over the other device’s newer copy',
    ],
    'a follow-up opened and saved with nothing changed leaves the newer one': [
      'fake',
      'save',
      'e2e-saves/newer-copy.spec.js: a follow-up opened and saved with nothing changed leaves the other device’s newer one',
    ],
  },
  'new-student-tabs.spec.js': {
    'View as Student closes when the Student Page goes off, or another class is opened (AA9)': ['fake'],
  },
  'new-student.spec.js': {
    'an archived class’s student has that class’s marks, and changes save to it alone (A1)': [
      'carry',
      'grade',
      'tests/archived-student-door.test.js: has that class’s marks, and a level set by hand there is kept in that class alone',
    ],
    'offers View as Student only with the Student Page on (B3)': ['fake'],
    'Work shows while the class takes work, and Overview opens when it goes (D7 D8 D9)': ['fake'],
    'says a student isn’t in the class only once the class is known to be whole (A5)': ['fake'],
    'signed in, a tab press asks again for what students sent, once it is old (A10 D7)': ['fake'],
  },
  'new-whole-app.spec.js': {
    'view choices come back after signing out, from what the server was sent (J2)': [
      'fake',
      'save',
      'database/tests/notes.test.mjs: a teacher’s own starters, sentences, wording and choices are on every device, whatever class is open',
    ],
  },
};

const plain = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Playwright matches a test by its project, file and titles, a space between each. A title may have a › of its own. */
const said = title => title.split(' › ').map(plain).join('(?: › | )');
export const waitingTests = Object.entries(WAITING).flatMap(([file, titles]) =>
  Object.keys(titles).map(title => new RegExp(`(?:^| )${plain(file)} ${said(title)}$`)),
);
/** The rest of a file's tests: those that run on the live layer. @param {string} file */
export const runningTests = file =>
  new RegExp(
    `(?:^| )${plain(file)} (?!(?:${Object.keys(WAITING[file] ?? {})
      .map(said)
      .join('|')})$)`,
  );
