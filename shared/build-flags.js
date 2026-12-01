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
   groups) and writingMarks (highlight, superscript, subscript and symbols in
   Write It Here) are off: docs/plans/audio-submissions-plan.md. Each turns on
   in its own pull request, after its migration is applied and the flow is
   checked on production.

   keepFile (a .pages or older .doc file kept for the teacher as a download,
   and Send Just the File on its card; docs/plans/word-files-plan.md,
   migrations/2026120106_keep_pages_doc.sql) is off until that migration is
   applied and the edge function deployed.

   A device can also turn a flag on from the address: ?fv-build=recordings
   (several with commas) sets 'fv-build-recordings' to '1' on that browser, so
   a phone with no developer tools can try unfinished work. ?fv-build-off=
   clears it. Only names in DEFAULTS are taken. */
(function () {
  /** @type {Record<string, boolean>} */
  var DEFAULTS = {
    dashRow: true,
    bulletins: true,
    quizzes: true,
    inboxStacks: true,
    phoneLook: true,
    commentBank: true,
    studentWriting: true,
    recordings: false,
    workTogether: false,
    writingMarks: false,
    keepFile: false,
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
        if (value === null) localStorage.removeItem('fv-build-' + name);
        else localStorage.setItem('fv-build-' + name, value);
      } catch (e) {
        /* private browsing: the flag stays off */
      }
    });
  }
  fromAddress('fv-build', '1');
  fromAddress('fv-build-off', null);

  /** @param {string} name */
  function on(name) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, name)) return false;
    if (DEFAULTS[name] === true) return true;
    try {
      return localStorage.getItem('fv-build-' + name) === '1';
    } catch (e) {
      return false;
    }
  }

  window.BuildFlags = { on: on };
})();
