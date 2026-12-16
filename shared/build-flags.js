// @ts-check
/* Build flags: unfinished work stays behind a flag so a release never shows
   it. A flag is off until its default here turns true (the slice that ships
   it), or until localStorage 'fv-build-<name>' is '1' on that browser, which
   is how tests and reviewers see it. Unknown names are off.

   dashRow (the Dashboard's middle row) is on since D9, bulletins
   (Bulletins, stage 1) since B1g, quizzes (Quizzes) since Q6 and inboxStacks
   (the Inbox redrawn, docs/plans/inbox-redesign-plan.md) since I5; nothing
   asks for any of them any more. The names stay so a browser that still has
   'fv-build-dashRow', 'fv-build-bulletins', 'fv-build-quizzes' or
   'fv-build-inboxStacks' set, to '1' or '0', changes nothing: a default that
   is on wins over what the device has.

   phoneLook (the phone's new look, docs/plans/phone-look-plan.md) is on
   since Nov 25 and nothing asks for it any more: the phone draws the new
   look and nothing else. The name stays for the same reason as the
   others.

   commentBank (the Comment Bank per rubric, docs/plans/comment-bank-plan.md)
   is on since Nov 25 2026; the rubric editor and the grader still ask for
   it.

   studentWriting (Write Your Work, docs/plans/student-writing-plan.md) is
   on since W9 (Nov 30 2026). The screens still ask for it; a default that is
   on wins over what a device has, as for the others.

   recordings (audio submissions), workTogether (students make their own
   groups), writingMarks (highlight, superscript, subscript and symbols in
   Write It Here) and keepFile (a .pages or older .doc file kept for the
   teacher as a download, and Send Just the File on its card) are on by
   default since Dec 1 2026, the day the owner said to flip them on
   (docs/plans/audio-submissions-plan.md, docs/plans/word-files-plan.md,
   docs/status/audio-submissions.md). Their code paths and off branches
   stay: these four are the ones a device can still turn OFF, as the escape
   hatch if one misbehaves in a classroom.

   assignCalendar (the Assignments calendar, docs/plans/assignments-calendar-plan.md)
   is on since B4 (Dec 2 2026) and nothing asks for it any more; the name
   stays for the same reason as the others.

   quizCard (Quiz Answers Board, Stage 1: grading in the quiz's own card,
   docs/plans/quiz-board-build-plan.md) is on since slice G8 (Dec 8 2026) and
   nothing asks for it any more: a quiz counts in To Grade, the Inbox draws
   its stack, and Demo Mode makes its sample quizzes with overrides and
   returns two of them. The name stays for the same reason as the others.

   quizCreator2 (the Quiz Creator redrawn, docs/plans/quiz-board-build-plan.md
   Stage 2) is on since C2. Like the four above, a device can still turn
   it OFF ('fv-build-quizCreator2' is '0'), which draws the Quiz card as
   before: the escape hatch, and how today's card keeps its tests.

   quizTypes (More Question Types, docs/plans/quiz-board-build-plan.md
   Stage 4: Short Answer, Fill in the Blanks, Matching, Ordering, Number
   With a Unit, a picture on a question, Passages and Text Assessed by
   Level) is on since Dec 8 2026, after T8 and the review's fixes. Like
   quizCreator2, a device can still turn it OFF ('fv-build-quizTypes' is
   '0'): Stage 4's escape hatch, which also keeps the first four kinds'
   tests.

   quizBlocks (Late Writers and Corrections, docs/plans/quiz-board-build-plan.md
   Stage 3) is on since H3, the stage's last slice: a quiz's card offers
   Writes Later (H2), and the Quiz Creator Corrections (H3), only behind it
   and behind quizCard (on since G8), so nothing of Stage 3 shows without
   the card. Demo Mode's returned sample has Corrections on. Like
   quizCreator2, a device can still turn it OFF ('fv-build-quizBlocks' is
   '0'): Stage 3's escape hatch.

   outboxIdb (the outbox of unsent saves in IndexedDB,
   docs/plans/outbox-indexeddb-plan.md slice 2) is on since that slice. Like
   quizCreator2, a device can turn it OFF ('fv-build-outboxIdb' is '0'): its
   pages keep the outbox in localStorage again, after moving back what
   IndexedDB holds (shared/outbox-store.js).

   classCopiesIdb (the saved class copies in IndexedDB, docs/plans/class-copies-indexeddb-plan.md, slice B) is off:
   a signed-in device keeps the 14 parts of each class in localStorage, as before, until its default here turns true
   (the release that ships it) or 'fv-build-classCopiesIdb' is '1' on that browser. Read once, when a signed-in page
   starts (ClassCopies.enable).

   A device can turn a flag on from the address: ?fv-build=recordings
   (several with commas) sets 'fv-build-recordings' to '1' on that browser, so
   a phone with no developer tools can try unfinished work. ?fv-build-off=
   turns it off again. For a flag that is off by default that clears the
   key; for those eight it sets the key to '0', and '0' wins over their
   default. For every other flag a default that is on wins over the device,
   so '0' changes nothing. Only names in DEFAULTS are taken. */
export const BuildFlags = (function () {
  /** @type {Record<string, boolean>} */
  var DEFAULTS = {
    dashRow: true,
    bulletins: true,
    quizzes: true,
    inboxStacks: true,
    phoneLook: true,
    commentBank: true,
    studentWriting: true,
    recordings: true,
    workTogether: true,
    writingMarks: true,
    keepFile: true,
    assignCalendar: true,
    quizCard: true,
    quizCreator2: true,
    quizTypes: true,
    quizBlocks: true,
    outboxIdb: true,
    classCopiesIdb: false,
  };

  /** The flags a device can still turn off ('fv-build-<name>' is '0'). */
  /** @type {Record<string, boolean>} */
  const DEVICE_OFF = {
    recordings: true,
    workTogether: true,
    writingMarks: true,
    keepFile: true,
    quizCreator2: true,
    quizTypes: true,
    quizBlocks: true,
    outboxIdb: true,
  };

  /** Flags named in the address are kept on this browser. @param {string} key @param {string | null} value */
  function fromAddress(key, value) {
    var names = '';
    try {
      names = new URLSearchParams(location.search).get(key) || '';
    } catch (e) {
      return;
    }
    names.split(',').forEach(function (name) {
      if (!Object.prototype.hasOwnProperty.call(DEFAULTS, name)) return;
      try {
        if (value === null && DEVICE_OFF[name]) localStorage.setItem('fv-build-' + name, '0');
        else if (value === null) localStorage.removeItem('fv-build-' + name);
        else localStorage.setItem('fv-build-' + name, value);
      } catch (e) {
        /* private browsing: the flag keeps its default */
      }
    });
  }
  fromAddress('fv-build', '1');
  fromAddress('fv-build-off', null);

  /** @param {string} name */
  function on(name) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, name)) return false;
    if (DEFAULTS[name] === true && !DEVICE_OFF[name]) return true;
    /** @type {string | null} */
    var kept = null;
    try {
      kept = localStorage.getItem('fv-build-' + name);
    } catch (e) {
      /* no storage: a flag that is on stays on, one that is off stays off */
    }
    return DEFAULTS[name] === true ? kept !== '0' : kept === '1';
  }

  return { on: on };
})();

window.BuildFlags = BuildFlags; // bridge until the classic files that read it import it
