// The new app's browser tests that don't pass yet on the live data layer (docs/testing.md). Every other one runs on it after each
// merge to main and nightly. Run these: FV_LAYER=new FV_WAITING=1 npx playwright test. One that passes comes off the list, and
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
//   match  for those three, what guards the same on the live layer: 'file: words from its title', or 'none: what is missing'
/** @type {Record<string, Record<string, readonly [why: string, about?: 'grade' | 'save' | 'access', match?: string]>>} */
export const WAITING = {
  'new-add-work.spec.js': {
    'in Demo Mode › a sticker names its piece and says so, and two on one page name no one (N3 N8)': [
      'being sorted since 2026-12-29',
    ],
    'pages refused after the page was left are back on the student next time, and gone once taken off (E10 R3 U8)': [
      'fake',
      'save',
      'none: a photo’s place taken off before it is sent',
    ],
    'a class that didn’t load is not called one with no students, and Try Again brings it': ['fake'],
    'in Demo Mode › a student the server names meanwhile keeps their file, what is said of it, and the keyboard’s place':
      ['never'],
    'in Demo Mode › one pile, two classes: each file goes to its own class, and a name in both waits (P1 P4 P6 P7 P10 P12)':
      ['being sorted since 2026-12-29'],
  },
  'new-app-demo-left-early.spec.js': {
    'the new app: a quick click away from Demo Mode still gives the whole class': ['fake'],
  },
  'new-app-errors.spec.js': {
    'a student who came in the wrong shape shows as a blank, and is told by the field alone': [
      'being sorted since 2026-12-29',
    ],
  },
  'new-assessment.spec.js': {
    'says another class was opened, when one is while this one is on its way': ['fake'],
    'a class that fails on its way is not said to be deleted, nor the internet to be out': ['fake'],
    'a class that didn’t load says so, with Try Again and no form': ['fake'],
    'an address that comes to name another class opens a form for it, and asks before what is typed goes': ['fake'],
    'when that list can’t be read it says so, and opens the class once it is': ['fake'],
    'pressed twice with no internet it makes one, sent once and before its first score (K8)': [
      'fake',
      'save',
      'e2e-saves/offline.spec.js: an assignment made with no internet lands with the scores typed on it',
    ],
    'a link to a class made on another device waits for the server’s list': ['fake'],
  },
  'new-assignments-grading.spec.js': {
    'the + on a student’s work takes files and a link as that student’s work, and nobody else’s (G38)': ['wanted'],
  },
  'new-assignments.spec.js': {
    'asks for a quiz’s answers once its class has come, though the page was open before it (D14)': ['fake'],
    'counts work sent since the class was read once a card is pressed (D14)': ['fake'],
    'a folder closed is saved with the teacher’s settings, for every device (F9)': [
      'fake',
      'save',
      'database/tests/notes.test.mjs: starters, sentences, wording and choices are on every device, whatever class is open',
    ],
    'says aloud that the class is being checked, then what came, each once (D26)': ['wanted'],
  },
  'new-bulletins-following.spec.js': {
    'asks for nothing once the page is left, and once again on coming back': ['fake'],
    'asks once on opening and once each turn, and for the new class alone once another is opened': ['fake'],
    'asks for nothing while the page is locked, and once when it opens': [
      'fault',
      'access',
      'none: the page while the sign-in check is on its way (LB1)',
    ],
  },
  'new-bulletins-write.spec.js': {
    'signed in › goes to the class that is open, and no other (P9)': [
      'fake',
      'access',
      'none: a bulletin going to the open class and no other, on the computer',
    ],
    'in Demo Mode › links from the Dashboard open the box, a bulletin, or who has seen it, once (M3 M4 M5 M6)': [
      'fault',
    ],
    'signed in › with no internet, words wait as Not Sent Yet and can be taken back (R3 R4)': [
      'fake',
      'save',
      'database/tests/bulletins.test.mjs: a bulletin posted with no internet is posted once, and nobody sees it before every page',
    ],
    'signed in › says when who has seen it could not be read, and one deleted elsewhere goes when Remind is pressed (W11 W12)':
      ['fake'],
    'signed in › with no internet a file is refused, and the draft is kept (R5)': [
      'wanted',
      'save',
      'database/tests/bulletins.test.mjs: a bulletin posted with no internet is posted once, and nobody sees it before every page',
    ],
    'signed in › a refused edit is back in the box with why, and what was there is back too (V9 V11)': [
      'fake',
      'save',
      'database/tests/bulletins.test.mjs: one the server turns down keeps its words on the device',
    ],
    'signed in › Pin and Delete show at once with no internet and go later (U9)': [
      'fake',
      'save',
      'database/tests/bulletins.test.mjs: an edit made on one device and a pin on another are both kept',
    ],
    'in Demo Mode › an open list is read again when a student opens the bulletin (W10)': [
      'being sorted since 2026-12-29',
    ],
    'signed in › a page that never goes up is tried again, then nothing is posted and the draft stays (R6)': [
      'wanted',
      'save',
      'database/tests/bulletins.test.mjs: a bulletin posted with no internet is posted once, and nobody sees it before every page',
    ],
    'signed in › one the server turns down comes back into the empty box with why, or waits under a full one (R7 R9 R10 R11)':
      ['fake', 'save', 'database/tests/bulletins.test.mjs: one the server turns down keeps its words on the device'],
    'signed in › a refused pin goes back by itself, before the server says anything more (U9 T12)': [
      'wanted',
      'save',
      'database/tests/bulletins.test.mjs: an edit made on one device and a pin on another are both kept',
    ],
    'signed in › with a file the box waits until every page is up, and only then is it finished for students (R2)': [
      'wanted',
      'save',
      'database/tests/bulletins.test.mjs: a bulletin posted with no internet is posted once, and nobody sees it before every page',
    ],
  },
  'new-bulletins.spec.js': {
    'signed in › offers no View as Student in a class with no students (N4)': ['fake'],
    'signed in › shows View as Student beside the notice when another device has turned the Student Page off, as today’s page does':
      ['fake'],
    'signed in › reading only: never shows one class’s bulletin on another’s page, though its answer comes late': [
      'fake',
      'access',
      'none: one class’s bulletin on another’s page when its answer comes late',
    ],
    'signed in › offers nothing to write with where the server has no bulletins (M10)': ['fake'],
    'signed in › never calls bulletins that did not load none, and Try Again brings them (M9)': ['fake'],
    'in Demo Mode › leads to the linked work, the link and each picture, and to the student’s own Bulletins (N4 T3 T5 T6 T10)':
      ['wanted'],
    'in Demo Mode › says none are posted, and that the Student Page is off (M11 N1)': ['being sorted since 2026-12-29'],
  },
  'new-class-results-look.spec.js': {
    'in High Contrast another class’s average shows how full it is (C8, light)': ['being sorted since 2026-12-29'],
  },
  'new-class-results.spec.js': {
    'the same work in other classes, and another class opens its Gradebook (B9 C8)': ['being sorted since 2026-12-29'],
  },
  'new-class-settings-grading.spec.js': {
    'counts the year so far, though a report was in view (A9 S21)': ['fake'],
  },
  'new-class-settings-student-page.spec.js': {
    'each student has a sheet of stickers, and one keeps the same code (I21, I24)': [
      'store',
      'access',
      'database/tests/students.test.mjs: a sticker names the same student on every device',
    ],
    'one press makes one set, ticked students are replaced once asked, and locks come off (I11 I14 J9)': [
      'store',
      'access',
      "database/tests/people.test.mjs: only a class's own adults see, unlock or make its cards",
    ],
  },
  'new-class-settings-students.spec.js': {
    'what is typed for a new student stays, and saves, when the server names them': ['never'],
    'Add Student saves one and starts the next, and a blank first name is refused (C5, C6, C8, C9)': [
      'fake',
      'save',
      'e2e-saves/class-list.spec.js: a class list adds, renames and withdraws who is ticked',
    ],
    'a box saves when it is left; Enter and the arrows go down and up its column (D4, D5)': [
      'fake',
      'save',
      'none: a student’s box saved as it is left',
    ],
    'a teacher who can only view the class changes nothing': [
      'fake',
      'access',
      'database/tests/access.test.mjs: an adult who may only view a class reads its marks and changes none',
    ],
    'another device’s change takes the place of refused words, and the row says no more of them': [
      'fake',
      'save',
      'none: a student’s box when the server refuses the change',
    ],
    'leaving one box for another in one step keeps the refusal of the box left': [
      'fake',
      'save',
      'none: a student’s box when the server refuses the change',
    ],
    'a change that is refused says so in its row, and the words stay until they are saved': [
      'fake',
      'save',
      'none: a student’s box when the server refuses the change',
    ],
  },
  'new-class-settings.spec.js': {
    'a class the address names is read before the others, and one that arrives later is read too (B5, B7)': ['fake'],
    'changes the description on leaving it (O6)': [
      'fake',
      'save',
      'none: a class’s own words saved as they are left, and another device’s change to them',
    ],
    'the Student Page stays off when the server says no, and the tab says so (H3)': [
      'wanted',
      'access',
      'database/tests/access.test.mjs: a mark the server refuses comes off, and what is stored shows again',
    ],
    'looking at a class, an archived one too, makes it the open one nowhere, and is noted once a day (A8, A10)': [
      'fake',
    ],
    'drafts the server can’t count change nothing, nor does a count that comes after the teacher has gone (H9, H10)': [
      'fault',
      'grade',
      'none: the Student Page turned off while drafts can’t be counted (LA3)',
    ],
    'a reflection that can’t be saved stays as it was typed (M20)': [
      'fake',
      'save',
      'none: a reflection the server refuses',
    ],
    'the name, block and late work policy save as they are left, and the list follows (O3, O7-O11)': [
      'fake',
      'save',
      'none: a class’s own words saved as they are left, and another device’s change to them',
    ],
    'words saved on another device replace those being typed over, for good (A18)': [
      'fake',
      'save',
      'none: a class’s own words saved as they are left, and another device’s change to them',
    ],
    'a class that did not load says so, and Try Again reads it (B5)': ['fault'],
    'offline, a change shows at once and is sent later (A23)': [
      'fake',
      'save',
      'none: a class’s own words saved as they are left, and another device’s change to them',
    ],
    'a class made a moment ago keeps what is being typed as the server names it (A17)': ['never'],
    'what is typed is saved by every way out, and stays while the list redraws (A16, A17, AB2)': [
      'fake',
      'save',
      'none: a class’s own words saved as they are left, and another device’s change to them',
    ],
    'a backup makes a new class, and a wrong file says so (Q1, Q5, Q7, Q8, Q11, Q18)': [
      'fake',
      'save',
      'none: a class restored from its backup, from the box itself',
    ],
  },
  'new-dashboard-inbox.spec.js': {
    'Cards or Grid goes to the account, and a flag is saved with one press (X2 Y9)': [
      'fake',
      'save',
      'database/tests/notes.test.mjs: starters, sentences, wording and choices are on every device, whatever class is open',
    ],
    'a folder dropped on Roll Call brings all its files, and nothing is saved before Add Work is pressed there (N8)': [
      'fake',
      'save',
      'e2e-saves/add-work.spec.js: a pile of files goes to the students it names',
    ],
    'with only a question waiting, files are chosen for one of three, the next one due picked (M6 M7)': ['fake'],
    'Handed In on Paper from an open stack takes the name out of Not In and adds a page (G11)': [
      'fake',
      'save',
      'database/tests/work.test.mjs: Handed In on Paper is only for those with nothing in',
    ],
    'files held over Roll Call: where they go, or that nothing takes them, and never that when others do (N5 N6)': [
      'fake',
      'save',
      'e2e-saves/add-work.spec.js: a pile of files goes to the students it names',
    ],
    'a picture that could not load is asked for again by itself at the next change (E10)': ['fake'],
  },
  'new-dashboard-many-quizzes.spec.js': {
    'with pieces left to ask about it never says All Caught Up, Send Work off': ['fake'],
    'with pieces left to ask about it never says All Caught Up, Send Work on': ['fake'],
    'a quiz found waiting shows with Send Work off while other pieces are left to ask about': ['fake'],
    'once the page is left it asks about no more': ['fake'],
    'it asks about 20 pieces in the first minute, whatever happens': ['fake'],
    'left alone it asks about the next 20 each minute, and stops when none are left': ['fake'],
    'Try Again waits for the next minute when 20 have been asked about already': ['fake'],
  },
  'new-dashboard-quizzes.spec.js': {
    'left open, it asks about quizzes no more often than today’s, however often the class changes': ['fake'],
    'with Send Work off and no quiz answer waiting there is no To Grade, until one comes': ['fake'],
    'with Send Work off, quizzes that don’t load say so and can be tried again': ['fake'],
    'with Send Work off, a class known to have no quizzes says nothing when they don’t load': ['fake'],
    'with Send Work off, To Grade still says how many grades in the class are not returned': ['fake'],
    'with Send Work off a quiz answer waiting is counted, alone, and nothing shows before it': ['fake'],
    'left open, it counts a quiz answered since as the class changes (C8)': ['fake'],
    'a quiz answer waiting on its own is asked for and counted, never All Caught Up (C8 C9)': ['fake'],
  },
  'new-dashboard-signed-in.spec.js': {
    'shows a class from its saved copy at once, while the server says nothing (A8)': ['fake'],
    'Send Work turned on shows To Grade, never as work that didn’t load (C1 C9)': ['fake'],
    'a class whose load is refused says it didn’t load, and comes once it is asked for again': ['fake'],
    'one quiz that never loads leaves the count so far, says so, and can be tried again (C8 C9)': ['fake'],
    'of classes picked quickly the last is shown: the one before it comes first (A8)': [
      'fake',
      'access',
      'none: which class shows when two are picked quickly',
    ],
    'of classes picked quickly the last is shown: the one before it comes after (A8)': [
      'fake',
      'access',
      'none: which class shows when two are picked quickly',
    ],
    'of classes picked quickly the last is shown: the one before it fails after (A8)': [
      'fake',
      'access',
      'none: which class shows when two are picked quickly',
    ],
    'of classes picked quickly the last is shown: its own first load comes late (A8)': [
      'fake',
      'access',
      'none: which class shows when two are picked quickly',
    ],
    'signed in: says the work didn’t load, never All Caught Up, and tries again (A11 A12 C9)': ['fake'],
  },
  'new-dashboard.spec.js': {
    'a page left while its class loads is not pulled back, and says it is loading (A3)': ['fake'],
    'while a class is on its way its list does nothing to the one before, and another can be picked (A8)': ['fake'],
    'a class with nothing to show stays as it was until the next has loaded (A8)': ['fake'],
    'the class menu is there only while the student list is shut, and an archived class gives way (A5 A7 A8)': ['fake'],
  },
  'new-download-all-my-data.spec.js': {
    'saves the file today’s app saves, cell for cell (E1 E2 E3 E4 E5 E6 E7 E8 E9)': ['being sorted since 2026-12-29'],
  },
  'new-expired-sign-in.spec.js': {
    'a class first opened while a mark was being sent opens on a plane too, once the mark has gone': [
      'fake',
      'save',
      'database/tests/device.test.mjs: a level given offline shows at once, outlives closing the app',
    ],
    'on Wi-Fi that answers nothing: their class': ['fake'],
    'what was half-typed as the sign-in ended is what Copy Draft gives back, for the page it was typed on (J6 C11)': [
      'fault',
      'save',
      'none: words half typed as the sign-in ended (S10)',
    ],
    'on a plane: their class, their name, and a mark that is sent once back': [
      'fake',
      'save',
      'e2e-saves/offline.spec.js: marks made with no internet all land, though the app was closed before it came back',
    ],
    'never another teacher’s class': [
      'fake',
      'access',
      'database/tests/browser.test.mjs: marks one teacher left waiting on a shared computer wait for them, whoever signs in next',
    ],
    'a class never opened here says it needs a connection, not that it has no students': ['fake'],
    'long writing is never lost when the sign-in ends: it is sent after signing in again (J6)': [
      'fake',
      'save',
      'e2e-saves/ended-sign-in.spec.js: no class stays on the computer, and a mark not sent yet goes at the next sign-in',
    ],
    'too old to save: a card says so, Later puts it away, and the dot still brings the new one (J5)': ['never'],
    'too old to save, with a note half written: Reload asks for it to be finished first (J5)': ['never'],
    'a sign-in the server refuses shows on the sync dot alone, whose click goes to sign in': [
      'fake',
      'save',
      'none: the dot’s words when the sign-in is refused as a mark waits (LB2)',
    ],
  },
  'new-frame-keys.spec.js': {
    'a problem with the saves is spoken once, and again only to answer a press; so is its end': ['fake'],
    'with forced colours the dot keeps its own, and a problem’s is not the one for saved': ['fake'],
    'the keyboard stays on the dot as it tries again, and it is no Tab stop when all is well': ['fake'],
    'a page opened with a problem nobody has heard says it': ['fake'],
    'a problem heard on one page is not said again on the next, and its end is': ['fake'],
  },
  'new-gradebook-names.spec.js': {
    'Show Only This Student keeps the student once the server names them (B19)': ['never'],
    'a link holds its student and its competency through a reload once the server names them (B19)': ['never'],
  },
  'new-gradebook-opening.spec.js': {
    'an answer to Try Again that comes after another class was picked leaves that class alone (A8)': ['fake'],
    'Try Again brings a class that didn’t load, asks once, and keeps the keyboard (A8)': ['fake'],
    'Try Again that fails too says so again, and can be pressed again (A8)': ['fake'],
    'Back saves the score being typed, once, and not a typo or one left with Escape (part of A6)': [
      'being sorted since 2026-12-29',
    ],
    'shows the year so far, with no term to pick and none carried over (A3)': ['being sorted since 2026-12-29'],
    'a class not on this device is loading until the server answers, not empty (A8)': ['fake'],
    'an average counts each student once, Excused never, and Missing by the grading style (L1 L2)': [
      'being sorted since 2026-12-29',
    ],
    'leaves a draft out until it is assigned (A4)': ['being sorted since 2026-12-29'],
    'a quiz’s answers are counted once its class is here, and new ones at the next change (B13)': ['fake'],
    'a signed-in teacher’s score is sent, and one typed offline is kept and sent later (A11)': [
      'fake',
      'save',
      'e2e-saves/offline.spec.js: marks made with no internet all land, though the app was closed before it came back',
    ],
  },
  'new-gradebook-rules.spec.js': {
    '⌘Z never takes back another class’s edit (J4)': ['being sorted since 2026-12-29'],
    'work with no date is scored on the class’s own today (I7)': [
      'wanted',
      'grade',
      'tests/new-grades-same-as-today.test.js: every grade is the one today’s app gives',
    ],
  },
  'new-gradebook-scores.spec.js': {
    'a title slants, and says its date, its total, Pair or Group, and Needs a Category (E1)': [
      'being sorted since 2026-12-29',
    ],
  },
  'new-grader-comment.spec.js': {
    'one status at a time, and Missing or Excused takes no level by key or click (M1 M4 M5 M6)': [
      'store',
      'grade',
      'tests/new-grades-same-as-today.test.js: every grade is the one today’s app gives',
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
    'with work to show it fills the window, for students with nothing in too, on Data Reading Quiz': [
      'being sorted since 2026-12-29',
    ],
    'with work to show it fills the window, for students with nothing in too, on Periodic Table Scavenger Hunt': [
      'being sorted since 2026-12-29',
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
      'none: a Return for Revision that fails to send',
    ],
  },
  'new-grader-work-signed-in.spec.js': {
    'at 600 px the chip that says what came in stays, and Late goes (B23)': ['fake'],
    'a page is a grey box, then its small picture, then the whole one, and never a broken picture (D18)': ['fake'],
    'work that comes after the page opened has its chip open it, and moves nothing until then (A6 B9)': ['fake'],
    'a picture that comes after › is never under the next name (D20)': [
      'fake',
      'access',
      'none: one student’s picture under another’s name',
    ],
    'the chip opens nothing where nothing is in, or where the work already has its half': ['fake'],
    'in the wide font too › on a phone the chip that opens work covers nothing beside it, and nothing covers it': [
      'fake',
    ],
    'asks for the hand-ins once, however long it is open with nothing touched': ['fake'],
    'opened before the list of work comes, the page keeps its height and says nothing was handed in when none is': [
      'fake',
    ],
    'typed writing says it is opening, then that it didn’t, and opens on Try Again (F3)': ['fake'],
    'by finger › one tap on the chip opens the work, and leaves no line over it': ['fake'],
    'asks for the newest hand-ins as it opens (A8)': ['fake'],
    'work that didn’t load says so beside the rubric or, where the class takes none, over it, and comes with Try Again':
      ['fake'],
    'Enter on the chip opens the work too': ['fake'],
    'Space on the chip opens the work too': ['fake'],
  },
  'new-icon-count.spec.js': {
    'signed in, it counts every class, is kept, and turning it off or signing out stops it (I2 I4 I5)': ['fake'],
  },
  'new-import-roster.spec.js': {
    'a withdrawn student is offered Re-enrol, and the same name with a different number is asked about (G15)': [
      'being sorted since 2026-12-29',
    ],
    'keeps and sends nothing from the file until it is saved, and never an email (F14, G1, G5)': [
      'store',
      'access',
      'none: that an email in a class list is never kept',
    ],
  },
  'new-kept-copy-safe.spec.js': {
    'copies already kept show every part, word and style they went home with': [
      'store',
      'access',
      "database/tests/access.test.mjs: a student's report and its printed pages are read by the class's adults",
    ],
    'nothing in a kept copy loads, runs, leads away or covers the page, with the site’s rules on': [
      'store',
      'access',
      "database/tests/access.test.mjs: a student's report and its printed pages are read by the class's adults",
    ],
    'nothing in a kept copy loads, runs, leads away or covers the page, with the site’s rules off': [
      'store',
      'access',
      "database/tests/access.test.mjs: a student's report and its printed pages are read by the class's adults",
    ],
  },
  'new-observations-filters.spec.js': {
    'the bar › starts with no search, no filter and nobody picked, on each visit (A4 B12)': [
      'being sorted since 2026-12-29',
    ],
    'the Filter panel › Search Tags… narrows the tags, and a heading with no match goes (D13)': [
      'being sorted since 2026-12-29',
    ],
    'the cards and the class list › a card’s type and tags are buttons that filter by them, and keep the keyboard (F9 F10)':
      ['being sorted since 2026-12-29'],
    'another class › a search still on its way when the class changes never reaches the new class (A9)': [
      'being sorted since 2026-12-29',
    ],
    'Show › counts the class’s open concerns on an amber badge, whatever the filters, and keeps its room at none (D8)':
      ['being sorted since 2026-12-29'],
    'dates and chips › This Term is offered only where the class has terms (D18)': ['being sorted since 2026-12-29'],
    'picked students and observed days › a note written up later sits under the day it was observed, and the dates go by that day (D17 D19 E4)':
      ['being sorted since 2026-12-29'],
    'Show › resting on Open Concerns, or reaching it by keyboard, fades the cards that are not open concerns (D9)': [
      'being sorted since 2026-12-29',
    ],
    'dates and chips › each kind that is on has one chip, and its × takes it off and goes to Filter (D22 D24 D25)': [
      'being sorted since 2026-12-29',
    ],
    'another class › empties the search, the filters and the students, shuts the panel, and shows only its own notes (A9)':
      ['being sorted since 2026-12-29'],
    'the Filter panel › opens under Search with Tag, Type, then Date over Context, in rows 34 px tall (D11 D13 D14 D15 D16 L4)':
      ['being sorted since 2026-12-29'],
    'dates and chips › Clear Filters takes off the filters and the students, keeps the search and Open Concerns, and is grey at none (D26)':
      ['being sorted since 2026-12-29'],
    'another class › never shows one class’s picked students in the next, even for a moment (A9)': [
      'being sorted since 2026-12-29',
    ],
    'Show › has All and Open Concerns, one on at a time, and says what each press will do (D5 D6 D7 L4)': [
      'being sorted since 2026-12-29',
    ],
    'dates and chips › one date at a time: This Week, This Term or Custom Dates with From and To (D16 D17 D18 D19 D23)':
      ['being sorted since 2026-12-29'],
    'picked students and observed days › the box takes the students picked in the class list, keeps the feed on them after Add, and keeps them when the chip goes (B9 B11 C7 D24)':
      ['being sorted since 2026-12-29'],
    'passes the accessibility check with the panel open and filters on, but for the colours that wait on the owner': [
      'being sorted since 2026-12-29',
    ],
    'search › follows an eighth of a second after typing stops (D3)': ['being sorted since 2026-12-29'],
    'the Filter panel › ↑ and ↓ go round a column, Escape shuts it and goes back to Filter, and so does a click elsewhere (D27 D28)':
      ['being sorted since 2026-12-29'],
    'the cards and the class list › a name in the class list narrows the page to that student, Shift adds or takes off, and each looks picked (B9 B10 B11)':
      ['being sorted since 2026-12-29'],
    'a card’s linked work says its whole name when it is cut short (F7)': ['being sorted since 2026-12-29'],
    'the bar › is one row of Search, Show and chips, each the size it should be, and a press moves nothing (D1 D4 D10)':
      ['being sorted since 2026-12-29'],
    'search › does not find a private note by words still hidden, nor say that it did; Show lets it (D2 F5 F6)': [
      'being sorted since 2026-12-29',
    ],
    'the Filter panel › stays inside the window, and scrolls inside itself when the window is short (D12)': [
      'being sorted since 2026-12-29',
    ],
    'search › looks in the note, the name, the tags, the context and the linked work, whatever the capitals (D2 E7)': [
      'being sorted since 2026-12-29',
    ],
    'the Filter panel › a note needs one choice of each kind that is on; a tick keeps the panel open and the keyboard there (D20 D21)':
      ['being sorted since 2026-12-29'],
  },
  'new-observations.spec.js': {
    'in Demo Mode › draws what goes with a note, and the reports that quote it (F7 F8)': [
      'being sorted since 2026-12-29',
    ],
    'signed in › has the class’s own day for a note, whatever the device’s (E4 F2)': ['being sorted since 2026-12-29'],
    'signed in › a private note being shown stays shown when its save finishes': ['never'],
    'signed in › asks once each visit for older notes a saved class may lack, until they are in (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'signed in › a student picked before the server names them stays picked once it has (B9)': ['never'],
    'signed in › having asked before the internet went, asks again at the next visit (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'signed in › back online, asks for them itself when the class has not changed (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'in Demo Mode › Class Results keeps private words off the page until Show too (F5 F6)': [
      'being sorted since 2026-12-29',
    ],
    'signed in › back online, the class brings them when it comes again, with this page not open (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
    'signed in › opened with no internet, asks for them when it comes back, with the page still open (E1 E6)': [
      'fake',
      'save',
      'database/tests/exchange.test.mjs: a device that was away gets everything it missed and nothing it has',
    ],
  },
  'new-print-reports-saves.spec.js': {
    'Print without the drafts leaves them waiting, a Return that fails prints nothing, and words being typed print (Z15 Z16 W28 T21)':
      ['fake', 'grade', 'none: Print when a Return didn’t go through'],
    'a class that can’t be checked is printed only on a yes, and a No keeps no copy (Z18)': [
      'fake',
      'save',
      'none: printing a class that can’t be checked',
    ],
  },
  'new-print-reports.spec.js': {
    'Print Reports, opened by its address, waits to hear which grades are returned': ['fake'],
    'Write Comments, opened by its address, waits to hear which grades are returned': ['fake'],
    'each report prints its own term’s observations, comment, attendance, habits, focus area and student’s words, and no other’s':
      ['being sorted since 2026-12-29'],
    'with every part on, nothing a teacher or student said in private is on paper, and no code but the page’s own (AB11 U10 U21 U24 U25 Y15 Y16 Y20 Y21)':
      ['being sorted since 2026-12-29'],
  },
  'new-quiz-making.spec.js': {
    'signed in, an assessment already made is never a quiz, one that can’t be read is left alone, and a quiz waits for the class’s scores (A10 B15 B17)':
      ['fake', 'save', 'none: an assessment already made is never turned into a quiz by a link'],
    'signed in, New Quiz makes the form a quiz when the class’s answer comes, but not after 5 seconds (A4)': [
      'fake',
      'save',
      'none: an assessment already made is never turned into a quiz by a link',
    ],
  },
  'new-quizzes.spec.js': {
    'signed in › sends the points for a written answer once, for that try and question (O3 O5)': [
      'fake',
      'grade',
      'e2e-saves/quiz.spec.js: a quiz is made, taken, marked, returned, read by each student and printed',
    ],
    'signed in › answers that arrive late never show under another quiz, nor in another class (M5 X3)': [
      'fake',
      'access',
      'none: another class’s answers while one loads',
    ],
    'signed in › says so when the answers can’t be read, and Try Again brings them (X3)': ['fake'],
    'in Demo Mode › a click of its own on a level already saved clears it': [
      'store',
      'grade',
      'e2e-saves/quiz.spec.js: a quiz is made, taken, marked, returned, read by each student and printed',
    ],
    'in Demo Mode › too few questions suggest no level, but one can be picked; an answer from before a change says so (K11 N9)':
      ['carry'],
  },
  'new-report.spec.js': {
    'with no internet it is kept here, and goes when there is some (F5)': [
      'fault',
      'save',
      'none: a problem report waiting, counted by the dot (LA4)',
    ],
  },
  'new-reporting.spec.js': {
    'signed in › with no internet, counts what this device has, beside the line that says so': ['fake'],
    'signed in › says a class did not load, never that a comment was not written, and Try Again brings it': ['fake'],
    'signed in › says nothing of a comment the server has not told of yet, after the page unlocks too': ['wanted'],
    'signed in › never shows another class’s, student’s or report’s words while one is loading': [
      'fake',
      'access',
      'none: another class’s words while one loads',
    ],
  },
  'new-settings.spec.js': {
    'a teacher with no classes and no password is sent a link to choose one': [
      'fake',
      'access',
      'e2e-saves/new-teacher.spec.js: a new account makes its first class, and a score in it is stored',
    ],
  },
  'new-sign-in.spec.js': {
    'never says No Classes when the classes could not be read': ['fake'],
  },
  'new-start-up.spec.js': {
    'is locked until the check passes': [
      'fault',
      'access',
      'none: a mark made before the sign-in check has failed (LB1)',
    ],
  },
  'new-starters.spec.js': {
    'in Demo Mode › passes the accessibility check, with a form open': ['being sorted since 2026-12-29'],
    'in Demo Mode › the keyboard follows the row that moved, and takes the other arrow at an end (K7)': [
      'being sorted since 2026-12-29',
    ],
    'in Demo Mode › Add Starter opens a form at the top, off until there are words; Enter saves, Escape cancels (K9, K10)':
      ['being sorted since 2026-12-29'],
    'in Demo Mode › says so when this device is full, until a save is kept (K15)': [
      'wanted',
      'save',
      'database/tests/device.test.mjs: a mark there was no room to keep on the device still reaches the database',
    ],
    'in Demo Mode › fits, with a form open and a very long starter, at every width and in the wide font': [
      'being sorted since 2026-12-29',
    ],
    'in Demo Mode › says where starters are used, and each row says what it sets and its Times Used (K3, K4, K6, K8)': [
      'being sorted since 2026-12-29',
    ],
    'in Demo Mode › ✕ asks first: Cancel keeps it, Delete takes it off the list (K11)': [
      'being sorted since 2026-12-29',
    ],
    'signed in › a new starter keeps its open form, its words and the keyboard when the server names it': ['never'],
    'in Demo Mode › is a page under Observations, with no class list, and an old link comes to it (K1, K2)': [
      'being sorted since 2026-12-29',
    ],
    'in Demo Mode › Edit opens in the row, one at a time, and drops what was not saved (K9, K16)': [
      'being sorted since 2026-12-29',
    ],
  },
  'new-student-newer-copy.spec.js': {
    'a self-assessment opened and saved with nothing changed leaves the newer one': [
      'fake',
      'save',
      'none: an old value never going back over a newer one from another device',
    ],
    'a reflection box opened and saved with nothing typed leaves the newer one': [
      'fake',
      'save',
      'none: an old value never going back over a newer one from another device',
    ],
    'an override opened and saved with nothing changed leaves the newer level, reason and day': [
      'fake',
      'save',
      'none: an old value never going back over a newer one from another device',
    ],
    'a goal box opened and saved with nothing typed leaves the newer goal, there before or not': [
      'fake',
      'save',
      'none: an old value never going back over a newer one from another device',
    ],
    'a follow-up opened and saved with nothing changed leaves the newer one': [
      'fake',
      'save',
      'none: an old value never going back over a newer one from another device',
    ],
    'a goal and a reflection being typed stay when a newer one comes, and are what is saved': [
      'fake',
      'save',
      'none: an old value never going back over a newer one from another device',
    ],
    'Edit Student saves only what was changed in it, over a newer copy': [
      'fake',
      'save',
      'none: an old value never going back over a newer one from another device',
    ],
  },
  'new-student-tabs.spec.js': {
    'View as Student closes when the Student Page goes off, or another class is opened (AA9)': ['fake'],
  },
  'new-student.spec.js': {
    'an archived class’s student has that class’s marks, and changes save to it alone (A1)': [
      'being sorted since 2026-12-29',
    ],
    'offers View as Student only with the Student Page on (B3)': ['fake'],
    'says a student isn’t in the class only once the class is known to be whole (A5)': ['fake'],
    'a save the server refuses shows on the sync dot and nowhere else, and stays on the page (AC4)': [
      'fault',
      'save',
      'none: what the dot says when the server refuses a save (LA2)',
    ],
    'Work shows while the class takes work, and Overview opens when it goes (D7 D8 D9)': ['fake'],
    'signed in, a tab press asks again for what students sent, once it is old (A10 D7)': ['fake'],
  },
  'new-whole-app.spec.js': {
    'view choices come back after signing out, from what the server was sent (J2)': [
      'fake',
      'save',
      'database/tests/notes.test.mjs: starters, sentences, wording and choices are on every device, whatever class is open',
    ],
  },
};

const plain = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Playwright matches a test by its project, file and titles, a space between each. */
export const waitingTests = Object.entries(WAITING).flatMap(([file, titles]) =>
  Object.keys(titles).map(title => new RegExp(`(?:^| )${plain(`${file} ${title.replaceAll(' › ', ' ')}`)}$`)),
);
