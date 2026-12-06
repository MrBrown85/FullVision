// @ts-check
/* A student card on the student page (docs/plans/student-page-build-plan.md,
   S0-F3; the artboard's "Scan or Type Your Card", "Is This You? Birthday or
   Student Number" and "Is This You? Card Password"): the card's code, the
   identity check, then the student's page for one class, which opens on the
   Assignments list (assignments.js).

   A card is not a slip. A slip opens one questionnaire or one report; a card
   opens the student's page for the course. A card's code is eight
   characters and a slip's six (Colin, Nov 10), but the page does not guess
   from the shape: the server tells (`kind: 'card'`).

   The card path asks the student-submit edge function six things, each
   one route (supabase/functions/student-submit/card-routes.ts):
     card      a code in; whose card, which class and which check out
     verify    the code again with what the student typed; a session out
     add-card  the same check from Add Another Card: the class joins the
               session this device has (Switching Classes)
     page      the student's page for one class of the session
     seen      the returned pieces the student has opened
     done      Done: the session ends
   `ask` is the one place they are asked. Demo Mode (#demo-card;
   #demo-card-password for the card's password; #demo-card-letter and
   #demo-card-both for a class graded by letter or both) answers all six
   on the device in the shapes the function uses, and calls nothing; every
   screen and every step after `ask` is the same code for both.

   S3-F3 adds the rest of the sign-in boards: After Done, Switching Classes
   (Your Classes and Add Another Card), and on a Chromebook Is This You? as
   one card and Scan the Code With the Camera. The locks (five wrong in a
   row, fifteen in seven days, too many wrong codes from one address) are
   the server's; this page says what the server answers.

   The session. A right answer to Is This You? starts one; the function
   gives back a token, and that token is the only thing this page keeps on
   the device (localStorage, with the time it ends, the id of the class it
   opens and the time the student last touched the page: no name, code,
   birthday or grade). It lasts until midnight where the class is, until
   Done, or until fifteen minutes pass with no activity (Colin, Nov 10).
   While it lasts, opening the page again opens the student's page without
   the card. Any card recognised on the device signs the last student out
   first (Colin, Nov 9: "start fresh"), so two students on one Chromebook
   never share a session. The card's code leaves the address as soon as
   the card is recognised.

   student.js holds the code box, the identity fields and check, and the
   lock messages, and loads first. This file adds its screens with
   StudentPage.addScreens. */
(function () {
  'use strict';

  /* What this file holds while its page is open: every variable that is
     assigned again as the teacher works. One object, so a part of this
     file that moves to its own file can be handed it once. */
  /** @typedef {{ hash: string, check: string, system: string, wrong: number, seen: Object<string, string>, classes: string[], group: boolean, revise: boolean, noLearning: boolean, feed: boolean }} StudentAppDemo */
  /** @typedef {{ token: string, expires: string, enrollment: string, active: number, kept: boolean, size?: string, badge?: boolean }} StudentAppSession */
  /**
   * @typedef {Object} StudentAppState
   * @property {StudentPageState} S
   * @property {{ stream: MediaStream | null, timer: number } | null} scanning
   * @property {StudentAppDemo} demo
   * @property {StudentAppSession | null} session
   * @property {string} ending
   * @property {{ from: string } | null} adding
   * @property {number} timer
   * @property {number} tick
   * @property {number} wrote
   * @property {{ stop: Function, lookAgain: Function, tell: Function } | null} watching
   * @property {number} logoutAt
   * @property {number} formsAsked
   * @property {number} formAsked
   * @property {number} formsAt
   * @property {Promise<void> | null} fetching
   * @property {number} gradeTries
   */
  var pageState = /** @type {StudentAppState} */ (/** @type {unknown} */ ({})); // each field is set below, before the page uses it

  if (typeof StudentPage === 'undefined' || !StudentPage.addScreens) return;

  var MESSAGES = StudentPage.MESSAGES;
  var className = StudentPage.className;
  var fmtDate = StudentPage.fmtDate;
  var header = StudentPage.header;
  var codeBox = StudentPage.codeBox;
  var cleanCode = StudentPage.cleanCode;
  var prettyCode = StudentPage.prettyCode;
  var isCode = StudentPage.isCode;
  var identityFields = StudentPage.identityFields;
  var verifyIdentity = StudentPage.verifyIdentity;
  var paint = StudentPage.paint;
  // Text Size's words, and the classes that draw the page at a size (s/settings.js).
  var sizeOf = StudentSettings.sizeOf;
  var sizeClasses = StudentSettings.apply;

  // The page's state: student.js's own, handed over by share.
  pageState.S = /** @type {StudentPageState} */ (/** @type {unknown} */ (null)); // set by share() in s/student.js at page start, before any use

  var TITLE = 'Student Page';

  /* ── Scan or Type Your Card ────────────────────────────────── */

  // A picture of a code in a camera's frame. The phone's own camera does
  // the scanning; this page has no camera.
  var SCAN_PICTURE =
    '<svg class="sp-scan" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
    '<rect width="120" height="120" rx="14" fill="#2c2c2e"/>' +
    '<rect x="30" y="30" width="60" height="60" rx="4" fill="#fff"/>' +
    '<path fill="#1d1d1f" d="M36 36h10v10H36zM48 36h10v10H48zM74 36h10v10H74zM36 48h10v10H36zM62 48h10v10H62zM48 60h10v10H48zM74 60h10v10H74zM36 74h10v10H36zM62 74h10v10H62zM74 74h10v10H74z"/>' +
    '<path fill="none" stroke="#ffd60a" stroke-width="3" stroke-linecap="round" d="M12 26V16a4 4 0 0 1 4-4h10M94 12h10a4 4 0 0 1 4 4v10M108 94v10a4 4 0 0 1-4 4H94M26 108H16a4 4 0 0 1-4-4V94"/>' +
    '</svg>';

  function demoNote(state, text) {
    return state.demo && text ? '<p class="sp-fine sp-demo-note">' + esc(text) + '</p>' : '';
  }

  /* The card's first screen, and Add Another Card (Switching Classes),
     which is the same screen for a student who is signed in. Adding, the
     phone's own camera is not offered: a code it scans opens the page from
     the start, which signs the student out first (Colin, Nov 9). So the
     code is typed, or on a Chromebook scanned with this page's camera. */
  function renderCardStart(state) {
    var add = !!pageState.adding;
    return (
      '<main class="sp-main sp-main-center sp-card-start' +
      (add ? ' sp-card-add' : '') +
      '">' +
      '<div class="sp-brand">FullVision</div>' +
      (add
        ? '<h1 class="sp-big" tabindex="-1">Add Another Card</h1>' +
          '<p class="sp-lead">Type the code on the card for your other class.</p>'
        : '<h1 class="sp-big"><span class="sp-narrow">Scan the code on your card</span>' +
          '<span class="sp-wide">Type the code on your card</span></h1>' +
          '<div class="sp-narrow">' +
          SCAN_PICTURE +
          '</div>') +
      '<form class="sp-card-form" data-form="card" novalidate>' +
      (add ? '' : '<div class="sp-or sp-narrow">or type it</div>') +
      '<label class="sp-sub-label sp-card-label" for="sp-code">Card Code</label>' +
      '<input id="sp-code" class="sp-input sp-card-code" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" value="' +
      esc(state.typed) +
      '">' +
      (state.message
        ? state.calm
          ? '<p class="sp-msg sp-msg-calm" role="status">' + esc(state.message) + '</p>'
          : '<p class="sp-msg" role="alert">' + esc(state.message) + '</p>'
        : '') +
      demoNote(
        state,
        add
          ? 'This is Demo Mode. Any code adds a second sample class.'
          : 'This is Demo Mode. Any code opens the sample card.',
      ) +
      '<button type="submit" class="sp-btn sp-btn-primary">Continue</button>' +
      '</form>' +
      (canScan()
        ? '<div class="sp-or-line sp-wide-block" aria-hidden="true">or</div>' +
          '<button type="button" class="sp-btn sp-btn-tint sp-wide-block" data-act="card-camera">Scan the Code With the Camera</button>'
        : '') +
      (add ? '<button type="button" class="sp-btn sp-btn-line" data-act="card-back">Back to Your Page</button>' : '') +
      '</main>'
    );
  }

  /* ── Scan the Code With the Camera (a Chromebook) ──────────── */

  /* A phone scans a card with its own camera app, which opens this page at
     the card's address. A Chromebook has a camera but no such app, so on a
     wide screen this page offers its own: the camera's picture, read for a
     QR code by the browser's own reader (BarcodeDetector, which Chrome has
     on a Chromebook). A browser without that reader is not offered it. The
     picture never leaves the device: it is read in the browser and nothing
     of it is kept or sent. */
  function canScan() {
    return (
      typeof BarcodeDetector === 'function' &&
      typeof navigator !== 'undefined' &&
      !!navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );
  }

  function renderCardScan() {
    return (
      '<main class="sp-main sp-main-center sp-card-start sp-card-scan">' +
      '<div class="sp-brand">FullVision</div>' +
      '<h1 class="sp-big" tabindex="-1">Scan the code on your card</h1>' +
      '<p class="sp-lead">Hold your card up to the camera.</p>' +
      '<div class="sp-scan-frame"><video class="sp-scan-video" autoplay muted playsinline aria-hidden="true"></video></div>' +
      '<button type="button" class="sp-btn sp-btn-line" data-act="card-type">Type the Code Instead</button>' +
      '</main>'
    );
  }

  var CAMERA_FAILED = 'The camera didn’t open. Type the code on your card instead.';
  var SCAN_EVERY_MS = 250;
  // The camera that is on: { stream, timer }. Null when it is off.
  pageState.scanning = null;

  function stopCamera() {
    var s = pageState.scanning;
    pageState.scanning = null;
    if (!s) return;
    if (s.timer) clearTimeout(s.timer);
    if (s.stream && typeof s.stream.getTracks === 'function') {
      s.stream.getTracks().forEach(function (t) {
        t.stop();
      });
    }
  }

  // Back to the code box, saying `message` if there is one.
  function cameraOff(message) {
    stopCamera();
    pageState.S.screen = 'cardstart';
    pageState.S.message = message || '';
    pageState.S.calm = false;
    paint('#sp-code');
  }

  /* A code from what the camera read: a card's address
     (fullvision.ca/s/#P3R8WDK4) or the code alone. */
  function codeFrom(raw) {
    var text = String(raw || '');
    var at = text.indexOf('#');
    var c = cleanCode(at >= 0 ? decodeURIComponent(text.slice(at + 1)) : text);
    return isCode(c) ? c : '';
  }

  /* The camera starts. Every answer from it (the camera opening, a frame
     read) checks that this is still the camera on screen before it does
     anything: Type the Code Instead, a hidden tab or a new screen turns it
     off, and whatever arrives after that is dropped. */
  function startCamera() {
    stopCamera();
    var mine = { stream: /** @type {MediaStream | null} */ (null), timer: 0 };
    pageState.scanning = mine;
    pageState.S.message = '';
    pageState.S.screen = 'cardscan';
    paint('.sp-big');
    var detector;
    try {
      detector = new BarcodeDetector({ formats: ['qr_code'] });
    } catch (e) {
      cameraOff(CAMERA_FAILED);
      return Promise.resolve();
    }
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then(
      function (stream) {
        if (pageState.scanning !== mine || pageState.S.screen !== 'cardscan') {
          stream.getTracks().forEach(function (t) {
            t.stop();
          });
          return;
        }
        mine.stream = stream;
        var video = /** @type {HTMLVideoElement | null} */ (
          typeof document !== 'undefined' ? document.querySelector('.sp-scan-video') : null
        );
        if (!video) return cameraOff(CAMERA_FAILED);
        video.srcObject = stream;
        if (typeof video.play === 'function') {
          var played = video.play();
          if (played && typeof played.catch === 'function') played.catch(function () {});
        }
        read(mine, detector, video);
      },
      function () {
        if (pageState.scanning === mine) cameraOff(CAMERA_FAILED);
      },
    );
  }

  // One look at the picture, then the next, until a code is found.
  function read(mine, detector, video) {
    mine.timer = setTimeout(function () {
      mine.timer = 0;
      if (pageState.scanning !== mine) return;
      Promise.resolve()
        .then(function () {
          return detector.detect(video);
        })
        .then(
          function (found) {
            if (pageState.scanning !== mine || pageState.S.screen !== 'cardscan') return;
            var c = '';
            (found || []).some(function (b) {
              c = codeFrom(b && b.rawValue);
              return !!c;
            });
            if (!c) return read(mine, detector, video);
            stopCamera();
            return openCard(c);
          },
          function () {
            // The picture was not ready yet: look again.
            if (pageState.scanning === mine) read(mine, detector, video);
          },
        );
    }, SCAN_EVERY_MS);
  }

  /* ── Is This You? ──────────────────────────────────────────── */

  function demoHint(state) {
    if (!state.demo || !pageState.demo) return '';
    if (state.data.check === 'password')
      return 'This is Demo Mode. The password on the sample card is ' + DEMO.password + '.';
    return (
      'This is Demo Mode. Tap Yes to go in, or try Cece’s birthday, ' +
      fmtDate(demoBirthday(), { month: 'long', day: 'numeric', year: 'numeric' }) +
      ', or her student number, ' +
      DEMO.number +
      '.'
    );
  }

  /* Is This You? On a phone, as the phone board draws it: the class at the
     top, the student's card, the two buttons under it. On a Chromebook, as
     the Chromebook board's step 2: one card in the middle holding the
     class, the student, the check and both buttons. The code box under it
     is the phone's ("No camera?"); a Chromebook typed its code already. */
  function renderCardCheck(state) {
    var d = state.data;
    var first = (d.student && d.student.first_name) || '';
    return (
      '<div class="sp-narrow-block">' +
      header(className(d.course), TITLE) +
      '</div>' +
      '<main class="sp-main sp-main-center sp-card-check">' +
      '<div class="sp-check-box">' +
      '<p class="sp-check-class sp-wide-block">' +
      esc(className(d.course)) +
      '</p>' +
      '<section class="sp-card sp-hello">' +
      '<div class="sp-hello-who">' +
      '<div class="sp-avatar" aria-hidden="true">' +
      esc(first.charAt(0).toUpperCase()) +
      '</div>' +
      '<h1 class="sp-big">' +
      esc('Is this you, ' + first + '?') +
      '</h1>' +
      '</div>' +
      '<p class="sp-lead">This page is just for you.</p>' +
      (d.check ? '<div class="sp-ident sp-ident-card">' + identityFields(state) + '</div>' : '') +
      '</section>' +
      '<button type="button" class="sp-btn sp-btn-primary" data-act="card-yes"' +
      (state.sending ? ' disabled' : '') +
      '>' +
      (state.sending ? 'Checking…' : 'Yes, That’s Me') +
      '</button>' +
      '<button type="button" class="sp-btn sp-btn-line" data-act="card-notme">No, That’s Not Me</button>' +
      '</div>' +
      demoNote(state, demoHint(state)) +
      (pageState.adding
        ? '<button type="button" class="sp-btn sp-btn-line" data-act="card-back">Back to Your Page</button>'
        : '<div class="sp-narrow-block">' +
          codeBox(state, 'No camera? Type the code on your card', false, 'card') +
          '</div>') +
      '</main>'
    );
  }

  /* A screen's way out. Adding a card, the student is still signed in, so
     a different code goes back to Add Another Card and the page is one
     press away; from the start screen, back to the start. */
  function wayOut() {
    return pageState.adding
      ? '<button type="button" class="sp-btn sp-btn-line" data-act="card-add">Type a Different Code</button>' +
          '<button type="button" class="sp-btn sp-btn-line" data-act="card-back">Back to Your Page</button>'
      : '<button type="button" class="sp-btn sp-btn-line" data-act="card-restart">Type a Different Code</button>';
  }

  function renderCardNotMe(state) {
    return (
      header((state.data && className(state.data.course)) || TITLE, state.data ? TITLE : 'FullVision') +
      '<main class="sp-main sp-main-center sp-main-middle">' +
      '<section class="sp-card sp-hello"><h1 class="sp-big">Give This Card Back</h1>' +
      '<p class="sp-lead">This card is for someone else. Give it back to your teacher and ask for your own.</p></section>' +
      wayOut() +
      '</main>'
    );
  }

  function renderCardMessage(state) {
    return (
      header(TITLE, 'FullVision') +
      '<main class="sp-main sp-main-center">' +
      '<section class="sp-card sp-hello"><p class="sp-lead" role="alert">' +
      esc(state.message) +
      '</p></section>' +
      (state.again
        ? '<button type="button" class="sp-btn sp-btn-primary" data-act="page-retry"' +
          (state.sending ? ' disabled' : '') +
          '>' +
          (state.sending ? 'Loading…' : 'Try Again') +
          '</button>'
        : '') +
      wayOut() +
      '</main>'
    );
  }

  /* After Done (the artboard's "After Done"). Nothing of the student is on
     it. A phone and a Chromebook each say what they are. */
  var CHECK_MARK =
    '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function renderSignedOut() {
    return (
      '<main class="sp-main sp-main-center sp-main-middle sp-signed-out">' +
      '<span class="sp-out-mark">' +
      CHECK_MARK +
      '</span>' +
      '<h1 class="sp-big" tabindex="-1">You’re signed out</h1>' +
      '<p class="sp-lead"><span class="sp-narrow">This phone no longer has your card.</span>' +
      '<span class="sp-wide">This computer no longer has your card.</span></p>' +
      '<button type="button" class="sp-btn sp-btn-primary" data-act="card-restart">Scan a Card</button>' +
      '</main>'
    );
  }

  /* ── The student's page for one class ──────────────────────── */

  /* The frame every tab of the page sits in: the class and the gear
     (Settings), which stay in reach as the page scrolls, then the tab's
     own body. assignments.js draws the first tab.

     Switch Class and Add Another Card (the artboard's "Switching Classes")
     are in Settings, the gear in the page's header (s/page-view.js): the
     classes this device's session has opened, the one showing ticked. The
     server sends the list with the page; it holds each class's name and
     block, the student's first name and, since S4-M1, how many pieces
     wait there (to_do), nothing else. */

  /* ── Demo Mode: the three answers, built on the device ─────── */

  // The sample card's code is a card's eight characters, shown P3R8-WDK4.
  var DEMO = { code: 'P3R8WDK4', number: '1234567', password: '4821', tries: 5 };
  /* Demo Mode stays signed in across a refresh until Log Out (Colin, Dec 5 2026: "it should stay logged in
     until we manually log out of it"): the sample’s address is kept in this tab only, and opening
     that address again goes straight to Cece's page. Only the address: what was seen, reacted or sent starts
     again, and the device's own storage keeps nothing, as Demo Mode always has. Closing the tab ends it. */
  var DEMO_IN_KEY = 'fv-s-demo-in';
  function demoKept() {
    try {
      return sessionStorage.getItem(DEMO_IN_KEY) || '';
    } catch (e) {
      return '';
    }
  }
  function keepDemo(hash) {
    try {
      if (hash) sessionStorage.setItem(DEMO_IN_KEY, hash);
      else sessionStorage.removeItem(DEMO_IN_KEY);
    } catch (e) {
      /* storage off: the sample signs in again after a refresh */
    }
  }
  // Which demo is running: { hash, check, system, wrong, seen }. Null outside Demo Mode.
  // Null outside Demo Mode; the demo routes run only after the demo address has set it.
  pageState.demo = /** @type {StudentAppDemo} */ (/** @type {unknown} */ (null));

  function isoDay(offset) {
    var t = new Date();
    t.setDate(t.getDate() + offset);
    return (
      t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0')
    );
  }

  // Cece is in Grade 8.
  function demoBirthday() {
    return new Date().getFullYear() - 13 + '-03-14';
  }

  /* The sample class as the server holds it: each piece of work with the
     teacher's working copy and its Draft or Returned record (grade_return,
     plan 1.2). Some work is returned, some is a draft, one returned grade
     has a newer draft over it, and some is not graded. */
  function demoClass() {
    var cls = demoScience();
    // #demo-card-group: one more piece, sent by Cece's group (S12-F1); every other demo is as it was.
    if (pageState.demo && pageState.demo.group) {
      cls.work.unshift(
        /** @type {(typeof cls.work)[number]} */ ({
          id: 'demo-cell-model',
          title: 'Cell Model Project',
          date: isoDay(-3),
          due_date: isoDay(5),
          tag_ids: ['demo-com'],
          unit: 'Unit 1: Cells',
          category: 'Projects',
          about: 'With your group, build a model of a plant or animal cell. Label every part.',
        }),
      );
    }
    /* #demo-card-revise (S11-F2): one more piece, whose revision has come
       back: its first version was Developing + and Proficient, the revision
       is Proficient and Proficient (s/feedback.js keeps the request and the
       first version's grade). The Cell Microscope Lab is returned for
       revision there too. */
    if (pageState.S && pageState.S.demoRec && window.RecStudent) cls.work.unshift(window.RecStudent.demoPiece(isoDay));
    // #demo-card-feed: a long list still to do, the last with a handout (s/handouts.js demoFeed).
    if (pageState.demo && pageState.demo.feed && StudentPage.demoFeed)
      cls.work = cls.work.concat(StudentPage.demoFeed(isoDay));
    // The sample quiz (s/quiz.js), only with the quizzes switch on.
    if (StudentPage.demoQuiz) cls.work = cls.work.concat(StudentPage.demoQuiz(isoDay));
    if (pageState.demo && pageState.demo.revise) {
      cls.work.unshift({
        id: 'demo-vaccine',
        title: 'How Vaccines Work',
        date: isoDay(-15),
        due_date: isoDay(-10),
        tag_ids: ['demo-com', 'demo-qp'],
        unit: 'Unit 2: Body Systems',
        category: 'Projects',
        working: {
          score: { value: null, comment: 'Your third example makes the explainer complete.' },
          tag_scores: [
            { tag_id: 'demo-com', value: 3, modifier: 0, comment: null },
            { tag_id: 'demo-qp', value: 3, modifier: 0, comment: null },
          ],
        },
        ret: { is_draft: false, returned_at: isoDay(-2) + 'T20:15:00Z', returned_copy: null },
      });
    }
    return cls;
  }
  function demoScience() {
    function level(tagId, value, modifier) {
      return { tag_id: tagId, value: value, modifier: modifier || 0, comment: null };
    }
    function criterion(id, value, modifier, comment) {
      return { criterion_id: id, value: value, modifier: modifier || 0, comment: comment || null };
    }
    function at(offset) {
      return isoDay(offset) + 'T20:15:00Z';
    }
    return {
      student: { enrollment_id: 'demo-cece', first_name: 'Cece' },
      // teacher_name as the server sends it: named over bulletins (Dec 5 2026).
      course: { id: 'demo-science-8', name: 'Science 8', block: 'B', grading_scale: null, teacher_name: 'Ms. Rivera' },
      // The class's categories and what each weighs (category_percent is worked out from them as the server does).
      categories: [
        { name: 'Labs and Investigations', weight: 50 },
        { name: 'Quizzes', weight: 30 },
        { name: 'Projects', weight: 20 },
        { name: 'Practice', weight: 0 },
      ],
      rubrics: [
        {
          id: 'demo-rubric-lab',
          name: 'Lab Report',
          style: 'simple',
          // What each level asks, as the teacher wrote it: Your Feedback and The Whole Rubric show it.
          criteria: [
            demoCriterion(
              'demo-crit-method',
              'Method',
              ['demo-pc'],
              [
                'Lists a few of the steps.',
                'Lists the steps, with some out of order.',
                'Lists every step in order, so someone else could repeat it.',
                'Lists every step in order and says why each one matters.',
              ],
            ),
            demoCriterion(
              'demo-crit-drawing',
              'Labelled Drawing',
              ['demo-com'],
              [
                'Draws the cell.',
                'Draws the cell and labels some of its parts.',
                'Draws the cell and labels every part.',
                'Draws the cell to scale and labels every part.',
              ],
            ),
          ],
        },
      ],
      work: [
        {
          id: 'demo-fair',
          title: 'Science Fair Proposal',
          date: isoDay(-1),
          due_date: isoDay(4),
          tag_ids: ['demo-qp', 'demo-pc'],
          unit: 'Unit 2: Body Systems',
          category: 'Projects',
          about:
            'Choose a question you can test. Write your question, what you predict, and the steps you will follow.',
          core: ['CT', 'CRT'],
          // Two handouts, so the card's carousel shows one after the other (s/page-carousel.js);
          // their pages are the site's own pictures (s/handouts.js). No link: the sample names no other host.
          resources: [
            { id: 'demo-res-planner', kind: 'pdf', title: 'Proposal Planner', url: null, page_count: 2 },
            { id: 'demo-res-safety', kind: 'pdf', title: 'Lab Safety Checklist', url: null, page_count: 1 },
          ],
        },
        {
          // A draft, never returned: the student sees the piece and its date only.
          id: 'demo-poster',
          title: 'Disease Research Poster',
          date: isoDay(-9),
          due_date: isoDay(-2),
          tag_ids: ['demo-pa', 'demo-com'],
          unit: 'Unit 2: Body Systems',
          category: 'Projects',
          about: 'Make a poster about one disease: what causes it, how it spreads, and how the body fights it.',
          core: ['COM', 'CRT'],
          // A handout the teacher attached (Handouts and Links): its pages are the site's own pictures (s/handouts.js).
          resources: [{ id: 'demo-res-checklist', kind: 'pdf', title: 'Poster Checklist', url: null, page_count: 2 }],
          working: {
            score: { value: null, comment: 'Draft: two of your sources are missing.' },
            tag_scores: [level('demo-pa', 1), level('demo-com', 1)],
          },
          ret: { is_draft: true, returned_at: null, returned_copy: null },
        },
        {
          id: 'demo-quick',
          title: 'Immune System Quick Check',
          date: isoDay(-7),
          due_date: isoDay(-5),
          unit: 'Unit 2: Body Systems',
          category: 'Quizzes',
          score_mode: 'points',
          max_points: 12,
          status: 'NS',
          // Missing, with the teacher's handout: its pages show on the card to swipe through.
          resources: [{ id: 'demo-res-study', kind: 'pdf', title: 'Study Guide', url: null, page_count: 2 }],
        },
        {
          id: 'demo-energy',
          title: 'Energy Transfer Investigation',
          date: isoDay(-13),
          due_date: isoDay(-8),
          tag_ids: ['demo-pa'],
          unit: 'Unit 1: Cells',
          category: 'Labs and Investigations',
          working: {
            score: { value: null, comment: 'Your data table shows every transfer. Well done.' },
            tag_scores: [level('demo-pa', 4)],
          },
          ret: { is_draft: false, returned_at: at(-6), returned_copy: null },
        },
        {
          id: 'demo-quiz',
          title: 'Cell Structure Quiz',
          date: isoDay(-11),
          due_date: isoDay(-11),
          unit: 'Unit 1: Cells',
          category: 'Quizzes',
          score_mode: 'points',
          max_points: 10,
          working: { score: { value: 8, comment: '' } },
          ret: { is_draft: false, returned_at: at(-9), returned_copy: null },
        },
        {
          id: 'demo-lab',
          title: 'Cell Microscope Lab',
          date: isoDay(-18),
          due_date: isoDay(-14),
          rubric_id: 'demo-rubric-lab',
          tag_ids: ['demo-qp', 'demo-pc'],
          unit: 'Unit 1: Cells',
          category: 'Labs and Investigations',
          working: {
            score: { value: null, comment: 'Careful focusing. Label the nucleus next time.' },
            // The teacher's comment on each criterion, as Your Rubric shows it under the level.
            rubric_scores: [
              criterion('demo-crit-method', 3, 0, 'Every step is there, in order.'),
              criterion('demo-crit-drawing', 2, 1, 'Label the nucleus and the cell wall.'),
            ],
          },
          ret: { is_draft: false, returned_at: at(-10), returned_copy: null },
        },
        {
          // Returned, then changed: the change waits as a draft and the
          // student keeps the grade that was returned.
          id: 'demo-essay',
          title: 'Ecosystem Connections Essay',
          date: isoDay(-24),
          due_date: isoDay(-17),
          tag_ids: ['demo-com'],
          category: 'Projects',
          working: {
            score: { value: null, comment: 'Draft: much clearer after your rewrite.' },
            tag_scores: [level('demo-com', 3, 1)],
          },
          ret: {
            is_draft: true,
            returned_at: at(-14),
            returned_copy: {
              score: { value: null, comment: 'Explain how the food web changes when one species goes.' },
              tag_scores: [level('demo-com', 2)],
            },
          },
        },
        {
          id: 'demo-kmt',
          title: 'KMT & States of Matter Lab',
          date: isoDay(-27),
          due_date: isoDay(-22),
          tag_ids: ['demo-pc'],
          category: 'Labs and Investigations',
          status: 'LATE',
          working: { score: { value: null, comment: '' }, tag_scores: [level('demo-pc', 3)] },
          ret: { is_draft: false, returned_at: at(-19), returned_copy: null },
        },
        {
          // Returned as Incomplete, then changed and returned again: Updated,
          // until the student has opened it.
          id: 'demo-contract',
          title: 'Lab Safety Contract',
          date: isoDay(-32),
          due_date: isoDay(-30),
          category: 'Practice',
          score_mode: 'complete',
          working: { score: { value: 1, comment: '' } },
          ret: {
            is_draft: false,
            returned_at: at(-3),
            returned_copy: null,
            previous_copy: { score: { value: 0, comment: '' } },
            updated_at: at(-3),
            seen_at: at(-20),
          },
        },
      ],
    };
  }

  // One criterion of a sample rubric, in the server's shape, with what each of its four levels asks.
  function demoCriterion(id, name, tagIds, words) {
    var c = { id: id, name: name, weight: 1, tag_ids: tagIds, checks: [] };
    words.forEach(function (w, i) {
      c['level_' + (i + 1) + '_value'] = i + 1;
      c['level_' + (i + 1) + '_descriptor'] = w;
    });
    return c;
  }

  var DEMO_TAGS = {
    'demo-qp': {
      label: 'Questioning and Predicting',
      code: 'QP',
      i_can: ['I can ask a question that can be tested and say what I expect to happen.'],
    },
    'demo-pc': {
      label: 'Planning and Conducting',
      code: 'PC',
      i_can: ['I can plan a fair test and carry it out safely.'],
    },
    'demo-pa': {
      label: 'Processing and Analyzing Data',
      code: 'PA',
      i_can: ['I can find patterns in my data and explain what they show.'],
    },
    'demo-com': { label: 'Communicating', code: 'COM', i_can: ['I can share what I found in words and diagrams.'] },
    'demo-hum-evidence': {
      label: 'Evidence',
      code: 'EV',
      i_can: ['I can use evidence from sources to back up what I say.'],
    },
  };

  // The Core Competencies by the names the server sends (shared/constants.js's labels, in its order).
  var DEMO_CORE = [
    ['COM', 'Communicating'],
    ['COL', 'Collaborating'],
    ['CT', 'Creative Thinking'],
    ['CRT', 'Critical & Reflective Thinking'],
    ['PPI', 'Personal & Cultural Identity'],
    ['PAR', 'Personal Awareness & Responsibility'],
    ['SAR', 'Social Awareness & Responsibility'],
  ];
  function demoCore(ids) {
    return DEMO_CORE.filter(function (c) {
      return (ids || []).indexOf(c[0]) >= 0;
    }).map(function (c) {
      return { id: c[0], name: c[1] };
    });
  }

  /* What a sample piece's category counts, by the server's rule
     (migrations/local-test/s4-m1-contract.md, "category_percent"). */
  function demoPercent(cls, w, system) {
    var cats = cls.categories || [];
    var k = cats.filter(function (c) {
      return c.name === w.category;
    })[0];
    if (!k || w.score_mode === 'dibels') return null;
    if (k.weight === 0) return 0;
    var total = cats.reduce(function (sum, c) {
      return sum + c.weight;
    }, 0);
    return system !== 'proficiency' && total === 100 ? k.weight : null;
  }

  /* How many pieces wait for the student in a sample class, by the
     server's rule (to_do): not a reading benchmark, and Missing, or not
     Excused and never returned. */
  function demoToDo(cls) {
    return cls.work.filter(function (w) {
      if (w.score_mode === 'dibels') return false;
      return w.status === 'NS' || (w.status !== 'EXC' && !returnedGrade(w));
    }).length;
  }

  /* The second sample class, for Add Another Card (Switching Classes): one
     piece returned, one a draft, one not graded yet. */
  var DEMO_SECOND = 'demo-cece-hum';
  function demoSecondClass() {
    return {
      student: { enrollment_id: DEMO_SECOND, first_name: 'Cece' },
      course: {
        id: 'demo-humanities-8',
        name: 'Humanities 8',
        block: 'A',
        grading_scale: null,
        teacher_name: 'Mr. Okafor',
      },
      rubrics: [],
      work: [
        {
          id: 'demo-hum-worldview',
          title: 'Thinking It Through: A Changing Worldview',
          date: isoDay(-2),
          due_date: isoDay(3),
          tag_ids: ['demo-hum-evidence'],
          unit: 'Unit 1: Medieval Europe',
        },
        {
          // A draft, never returned: the date only.
          id: 'demo-hum-feudal',
          title: 'Feudalism Paragraph',
          date: isoDay(-8),
          due_date: isoDay(-4),
          tag_ids: ['demo-hum-evidence'],
          working: {
            score: { value: null, comment: 'Draft: add one more piece of evidence.' },
            tag_scores: [{ tag_id: 'demo-hum-evidence', value: 2, modifier: 0, comment: null }],
          },
          ret: { is_draft: true, returned_at: null, returned_copy: null },
        },
        {
          id: 'demo-hum-map',
          title: 'Medieval Europe Map',
          date: isoDay(-15),
          due_date: isoDay(-12),
          tag_ids: ['demo-hum-evidence'],
          working: {
            score: { value: null, comment: 'Clear labels and a careful key.' },
            tag_scores: [{ tag_id: 'demo-hum-evidence', value: 3, modifier: 0, comment: null }],
          },
          ret: { is_draft: false, returned_at: isoDay(-10) + 'T20:15:00Z', returned_copy: null },
        },
      ],
    };
  }

  // The sample class an enrollment opens.
  function demoClassFor(enrollment) {
    return enrollment === DEMO_SECOND ? demoSecondClass() : demoClass();
  }

  /* Demo Mode's stand-in for the server's one reader of a student's grade
     (student_submit._returned_grade, plan 1.2): nothing for a grade never
     returned, the returned copy while a newer draft waits, the working copy
     otherwise. */
  function returnedGrade(work) {
    var ret = work.ret;
    if (!ret || !ret.returned_at || !work.working) return null;
    var grade = ret.is_draft ? ret.returned_copy : work.working;
    if (!grade) return null;
    return demoRows(grade);
  }

  /* A grade's rows as the copy the server sends (migrations/
     2026110902_grade_return.sql, 3): the score, its + or −, the Overall
     Comment, a level per competency, a level per criterion, the ticks. */
  function copyOf(rows) {
    if (!rows) return null;
    var score = rows.score || {};
    function level(r, criterion) {
      var out = { value: r.value, modifier: r.modifier || 0, comment: r.comment || null };
      if (criterion) out.beyond = r.beyond || null;
      // The line for this student alone on group work, only when there is one.
      if (criterion && r.own) out.own = r.own;
      return out;
    }
    var copy = {
      v: 1,
      value: score.value == null ? null : score.value,
      modifier: score.value == null ? 0 : score.modifier || 0,
      comment: score.comment || null,
      tags: {},
      criteria: {},
      checks: [],
    };
    (rows.tag_scores || []).forEach(function (r) {
      copy.tags[r.tag_id] = level(r, false);
    });
    (rows.rubric_scores || []).forEach(function (r) {
      copy.criteria[r.criterion_id] = level(r, true);
    });
    return copy;
  }

  function demoRows(grade) {
    return {
      score: grade.score || { value: null, comment: '' },
      tag_scores: grade.tag_scores || [],
      rubric_scores: grade.rubric_scores || [],
    };
  }

  function demoKlass(cls) {
    return {
      enrollment_id: cls.student.enrollment_id,
      student: { first_name: cls.student.first_name },
      course: { name: cls.course.name, block: cls.course.block },
      to_do: demoToDo(cls),
    };
  }

  // The next midnight on this device: when a session ends.
  function nextMidnight() {
    var t = new Date();
    t.setHours(24, 0, 0, 0);
    return t.toISOString();
  }

  // A sample category's id, from its name: "Labs and Investigations" is demo-cat-labs-and-investigations.
  function demoCategoryId(name) {
    return (
      'demo-cat-' +
      String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
    );
  }

  /* The Next Step sentences of the sample's competencies, as the class's
     comment bank holds them (learning.next_steps). */
  var DEMO_STEPS = {
    'demo-qp': {
      Emerging: 'write one question you could test with a simple experiment',
      Developing: 'say what you think will happen and why before you start',
      Proficient: 'change one thing at a time so your test is fair',
    },
    'demo-pc': {
      Emerging: 'list the steps of your test in order',
      Developing: 'check your steps would let someone else repeat your test',
      Proficient: 'plan how many times to repeat each trial',
    },
    'demo-pa': {
      Emerging: 'put your results in a table',
      Developing: 'look for a pattern in your table and name it',
      Proficient: 'explain what the pattern in your data shows',
    },
    'demo-com': {
      Emerging: 'label every part of your diagrams',
      Developing: 'use a diagram and words together to explain one idea',
      Proficient: 'explain your results to someone who was not there',
    },
    'demo-hum-evidence': {
      Emerging: 'name one source that backs up your idea',
      Developing: 'quote or point to the part of the source you mean',
      Proficient: 'explain how your evidence supports your point',
    },
  };

  function deviceZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Vancouver';
    } catch (e) {
      return 'America/Vancouver';
    }
  }

  /* What My Learning needs for a sample class (Batch E E9,
     my-learning-contract.md): the class's calculation settings, its
     categories, and its learning map, in get_class_bundle's own shapes,
     as the server sends them when Show My Learning is on. */
  function demoLearning(cls, system) {
    var tagIds = [];
    cls.work.forEach(function (w) {
      (w.tag_ids || []).forEach(function (id) {
        if (DEMO_TAGS[id] && tagIds.indexOf(id) < 0) tagIds.push(id);
      });
    });
    var steps = {};
    tagIds.forEach(function (id) {
      if (DEMO_STEPS[id]) steps['bank-' + id] = DEMO_STEPS[id];
    });
    return {
      course: {
        grading_system: system,
        calc_method: 'mostRecent',
        decay_weight: 0.65,
        recent_score_limit: null,
        grading_scale: null,
        category_weights: null,
        round_percent: true,
        level_order: 'desc',
        reporting_terms: [],
        // The device's own zone: the samples are dated from this device's today (isoDay), so the
        // page's today is the same day wherever the device is (a test runner on UTC included).
        timezone: deviceZone(),
        folders_count_as_one: false,
        courses_count_equally: false,
        grade_level: '8',
      },
      categories: (cls.categories || []).map(function (c, i) {
        return { id: demoCategoryId(c.name), name: c.name, weight: c.weight, display_order: i, calc_mode: 'points' };
      }),
      competency_groups: [],
      subjects: [
        {
          id: 'demo-subject-' + cls.course.id,
          name: cls.course.name,
          display_order: 0,
          sections: tagIds.map(function (id, i) {
            return {
              id: 'demo-sec-' + id,
              name: DEMO_TAGS[id].label,
              display_order: i,
              competency_group_id: null,
              tags: [
                {
                  id: id,
                  code: DEMO_TAGS[id].code,
                  label: DEMO_TAGS[id].label,
                  i_can_text: '',
                  i_can_statements: DEMO_TAGS[id].i_can,
                  bank_id: DEMO_STEPS[id] ? 'bank-' + id : null,
                  display_order: 0,
                },
              ],
            };
          }),
        },
      ],
      section_overrides: {},
      next_steps: steps,
      rubric_tags: {},
    };
  }

  /* The `page` reply for the sample class, in the server's shape
     (student_submit.page). A draft is in none of it. `system`:
     proficiency, letter or both. The one thing here the server does not
     send is the class's id; the page needs none and gives a real class a
     key of its own. */
  function demoPage(system, enrollment) {
    if (enrollment !== DEMO_SECOND && StudentData.demoPaused(localStorage)) return { ok: false, error: 'closed' };
    var cls = demoClassFor(enrollment);
    var seen = (pageState.demo && pageState.demo.seen) || {};
    var learning = StudentData.demoShowsGrade(
      !(pageState.demo && pageState.demo.noLearning),
      enrollment === DEMO_SECOND,
      localStorage,
    );
    return {
      ok: true,
      v: 1,
      // Show My Learning is on in Demo Mode (#demo-card-no-learning: off), so My Learning shows the grade.
      show_my_learning: learning,
      learning: learning ? demoLearning(cls, system || 'proficiency') : null,
      expires_at: nextMidnight(),
      student: cls.student,
      course: Object.assign({}, cls.course, {
        grading_system: system || 'proficiency',
        level_order: 'desc',
        round_percent: null,
      }),
      classes: demoClasses(),
      // The sample classes' competencies, by the names a card shows beside each level.
      tags: DEMO_TAGS,
      rubrics: cls.rubrics,
      assessments: cls.work.map(function (w) {
        var rows = returnedGrade(w);
        // Missing and Excused win at once: no grade is sent under either.
        var hidden = w.status === 'NS' || w.status === 'EXC';
        var back = rows ? w.ret : null;
        return {
          id: w.id,
          title: w.title,
          date: w.date,
          due_date: w.due_date || null,
          // When the teacher made it: the morning of its date.
          created_at: w.date + 'T16:00:00+00:00',
          score_mode: w.score_mode || 'proficiency',
          max_points: w.max_points || null,
          weight: 1,
          rubric_id: w.rubric_id || null,
          tag_ids: w.tag_ids || [],
          description: w.about || null,
          module_name: w.unit || null,
          category_name: w.category || null,
          // My Learning's What Makes Up Your Grade groups pieces by it.
          category_id: w.category ? demoCategoryId(w.category) : null,
          category_percent: demoPercent(cls, w, system || 'proficiency'),
          core_competencies: demoCore(w.core),
          resources: w.resources || [],
          // Missing, Excused and Late are never drafts: they show at once.
          status: w.status || null,
          returned_at: back ? back.returned_at : null,
          updated_at: (back && back.updated_at) || null,
          seen_at: seen[w.id] || (back && back.seen_at) || null,
          grade: hidden ? null : copyOf(rows),
          previous: hidden || !back || !back.previous_copy ? null : copyOf(demoRows(back.previous_copy)),
        };
      }),
    };
  }

  // The classes the sample session has opened, as the server lists them.
  function demoClasses() {
    var opened =
      pageState.demo && pageState.demo.classes && pageState.demo.classes.length
        ? pageState.demo.classes
        : [demoClass().student.enrollment_id];
    return opened.map(function (e) {
      return demoKlass(demoClassFor(e));
    });
  }

  /* The sample card, or, while a card is being added, the second sample
     class's card: any code opens it. */
  function demoCard() {
    if (pageState.demo.wrong >= DEMO.tries) return { ok: false, error: 'card_locked' };
    if (!pageState.adding && StudentData.demoPaused(localStorage)) return { ok: false, error: 'closed' }; // paused by the teacher
    var cls = pageState.adding ? demoSecondClass() : demoClass();
    return {
      ok: true,
      kind: 'card',
      student: { first_name: 'Cece' },
      course: { name: cls.course.name, block: cls.course.block },
      check: pageState.demo.check,
      also_password: false,
    };
  }

  /* Nothing typed goes in: Demo Mode skips the check. Five wrong tries
     lock the card, as the server does. From the start
     screen a right answer starts a new session; Add Another Card (`add`)
     joins the one sent and gives back no new token. */
  function demoVerify(body, add) {
    var right =
      pageState.demo.check === 'password'
        ? body.password === DEMO.password
        : (!body.birthday && !body.student_number) ||
          body.birthday === demoBirthday() ||
          body.student_number === DEMO.number;
    if (right) {
      var cls = add ? demoSecondClass() : demoClass();
      var e = cls.student.enrollment_id;
      if (!add) pageState.demo.classes = [];
      if (pageState.demo.classes.indexOf(e) < 0) pageState.demo.classes.push(e);
      return {
        ok: true,
        session_token: add ? null : 'demo',
        expires_at: nextMidnight(),
        enrollment_id: e,
        classes: demoClasses(),
      };
    }
    pageState.demo.wrong += 1;
    if (pageState.demo.wrong >= DEMO.tries) return { ok: false, error: 'card_locked' };
    return { ok: false, error: 'wrong_identity', tries_left: DEMO.tries - pageState.demo.wrong };
  }

  var DEMO_ANSWERS = {
    card: demoCard,
    verify: function (body) {
      return demoVerify(body, false);
    },
    'add-card': function (body) {
      return demoVerify(body, true);
    },
    page: function (body) {
      // Only a class the sample session has opened, as the server answers.
      if (pageState.demo.classes.indexOf(body.enrollment_id) < 0) return { ok: false, error: 'not_found' };
      return window.RowOwnerDemo.page(demoPage(pageState.demo.system, body.enrollment_id), pageState.demo);
    },
    seen: function (body) {
      var ids = body.assessment_ids || [];
      ids.forEach(function (id) {
        pageState.demo.seen[id] = new Date().toISOString();
      });
      return { ok: true, seen: ids.length };
    },
    done: function () {
      return { ok: true };
    },
  };

  /* ── Asking ────────────────────────────────────────────────── */

  /* The card path's five questions (the top of this file). Demo Mode
     answers on the device and nothing is sent; a real card asks the edge
     function, the way a slip does (student.js's `call`: pinned to
     ca-central-1, no key, nothing in the address). A failed call comes back
     as { ok: false, error: 'network' }.
     The page's reply comes back once calc.js is in, so the list is drawn
     once, with its results.
     Every answer, Demo Mode's too, goes through student.js's one guard
     (`whileCurrent`): an answer that lands after the page has moved on to
     another code or session is dropped, and nothing below sees it. */
  function ask(route, body) {
    var reply = fromFunction(route, body);
    if (route === 'page') {
      reply = Promise.all([reply, whenGradesAreIn()]).then(function (both) {
        return both[0];
      });
    }
    return StudentPage.whileCurrent(reply);
  }

  function fromFunction(route, body) {
    if (pageState.S.demo) {
      var answer = pageState.demo ? DEMO_ANSWERS[route] : null;
      return Promise.resolve(answer ? answer(body || {}) : { ok: false, error: 'not_found' });
    }
    return StudentPage.call(Object.assign({ route: route }, body));
  }

  /* A refusal's words. A card that won't open says why (Colin, Nov 9). A
     call that never arrived, or an answer this page has no words for, says
     to check the internet and try again. */
  var CARD_WORDS = {
    not_found: 'card_not_found',
    closed: 'card_closed',
    card_locked: 'card_locked',
    card_expired: 'card_expired',
    reprint: 'card_reprint',
    card_stopped: 'card_stopped',
    locked: 'locked',
    signed_out: 'signed_out',
  };
  function has(map, key) {
    return typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key);
  }
  function cardMessage(res) {
    var e = res && !res.ok ? res.error : '';
    return MESSAGES[has(CARD_WORDS, e) ? CARD_WORDS[e] : 'card_network'];
  }
  // Whether the function itself refused (true), or the call never arrived.
  function refusedByFunction(res) {
    return !!(res && !res.ok && has(CARD_WORDS, res.error));
  }

  function setTitle() {
    if (typeof document !== 'undefined') document.title = TITLE + ' — FullVision';
  }

  /* ── The session on this device ────────────────────────────── */

  /* { token, expires, enrollment, active, size, badge, kept }: the session this tab is showing. `active`
     is when the student last touched the page; `size` the Text Size and `badge` the App Icon Count chosen
     in Settings, which go with the session. `kept` is true once it is in localStorage, where the next
     visit and the device's other tabs read it. Nothing else of the card path is stored. */
  var SESSION_KEY = 'fv-s-session';
  // No touch, key, pointer or scroll for this long ends the session, as Done does (Colin, Nov 10).
  var IDLE_MS = 15 * 60 * 1000;
  pageState.session = null;
  // The last student's token: sent with the next check, so the server ends it.
  pageState.ending = '';
  /* Add Another Card is under way (Switching Classes): the student is
     signed in and is typing another card's code. Null otherwise. While it
     is set, a card that is recognised signs nobody out, and its check
     joins this session (`add-card`) instead of starting a new one. */
  pageState.adding = null;
  pageState.timer = 0;
  /* A timer counts time the device was awake. A Chromebook that slept with
     the list open wakes with its timer still far from done, and nothing
     tells the page it slept. So beside the timer there is a tick: once a
     second, while a card's page is up, the real time is compared with the
     session's end and with the last activity, and the list comes down the
     moment either has passed, with nobody touching anything. */
  var TICK_MS = 1000;
  pageState.tick = 0;
  // When this tab last wrote the time of the last activity.
  pageState.wrote = 0;

  function clock(now) {
    return now == null ? Date.now() : now;
  }

  function readStored() {
    try {
      var v = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (!v || !/^[0-9a-f]{64}$/.test(String(v.t || '')) || typeof v.e !== 'string' || !v.e) return null;
      var stored = { token: v.t, expires: String(v.x || ''), enrollment: v.e, active: Number(v.a) || 0, kept: true };
      stored.size = sizeOf(v.z);
      stored.badge = typeof v.b === 'boolean' ? v.b : undefined;
      return endsAt(stored) == null ? null : stored;
    } catch (e) {
      return null; // no storage (a private window): the session lasts while this tab is open
    }
  }

  // When a session ends (its midnight), in milliseconds, or null if unreadable.
  function endsAt(s) {
    var t = Date.parse(String(s.expires).replace(/(\.\d{3})\d+/, '$1'));
    return isFinite(t) ? t : null;
  }

  /* When the student last touched the page: in this tab, or in another tab
     on this device showing the same session. */
  function lastActive(s, now) {
    var stored = s.kept ? readStored() : null;
    // A time ahead of the clock (the clock was set back, or the entry was
    // edited) is not believed: it counts as no activity at all.
    function believed(t) {
      return t > clock(now) + 60 * 1000 ? 0 : t || 0;
    }
    return Math.max(believed(s.active), stored && stored.token === s.token ? believed(stored.active) : 0);
  }

  /* Why a session is over at `now`: 'ended' (its midnight has come), 'idle'
     (fifteen minutes with no activity), or '' while it is live. The one
     place that decides it: the timer, the page being shown again and the
     page being opened again all ask here. */
  function over(s, now) {
    var end = endsAt(s);
    if (end != null && end <= clock(now)) return 'ended';
    return clock(now) - lastActive(s, now) >= IDLE_MS ? 'idle' : '';
  }

  // Kept only with an end this page can read, so nothing stays past its midnight.
  function keep(s) {
    var end = endsAt(s);
    s.kept = false;
    if (end == null || end <= Date.now()) return;
    try {
      write(s);
      s.kept = !!readStored();
    } catch (e) {
      /* a private window: this tab only */
    }
  }

  // The one thing this page writes to the device, and the one place it does.
  function write(s) {
    // Normal is no entry at all: a session at Normal is kept exactly as before Text Size.
    var z = sizeOf(s.size) || undefined;
    var kept = { t: s.token, x: s.expires, e: s.enrollment, a: s.active, z: z, b: s.badge };
    localStorage.setItem(SESSION_KEY, JSON.stringify(kept));
    pageState.wrote = s.active || 0;
  }

  // `stored` false leaves another student's session, kept by another tab, where it is.
  function forget(stored) {
    // A questionnaire's draft from a card's page goes too (student.js): it is this tab's student's.
    StudentPage.wipeCardDrafts();
    // Quiz answers still waiting to be saved are this student's too, and their savers stop (s/quiz.js).
    if (typeof StudentPage.quizLetGo === 'function') StudentPage.quizLetGo();
    pageState.session = null;
    pageState.adding = null;
    // The Text Size went with the session: the page is at Normal again, whatever is drawn next.
    if (pageState.S) pageState.S.textSize = '';
    sizeClasses('');
    stopCamera();
    stopClocks();
    stopWatchingRows();
    if (stored === false) return;
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {
      /* nothing kept */
    }
  }

  // Done on the server: the session's row is deleted. Nothing waits on it.
  function endOnServer(token) {
    if (token) ask('done', { session: token });
  }

  /* Done on the server, told once however many tabs have the page open.
     Two tabs that go idle do so at the same moment, and each would tell the
     server. The browser's own lock decides between them: the first tab to
     ask for the session's lock tells the server and keeps the lock, and
     the others, finding it taken, say nothing. A browser without locks
     tells the server from each tab, which the server takes as one. */
  function endOnce(token) {
    var locks = !pageState.S.demo && typeof navigator !== 'undefined' && navigator.locks;
    if (!token || !locks || typeof locks.request !== 'function') {
      endOnServer(token);
      return;
    }
    // Named by a part of the token, not the token: a lock's name can be read by this site's pages.
    locks.request('fv-s-done-' + token.slice(0, 16), { ifAvailable: true }, function (lock) {
      if (!lock) return undefined;
      endOnServer(token);
      // Kept for as long as this tab lives.
      return new Promise(function () {});
    });
  }

  /* A card was recognised: whoever was signed in on this device is signed
     out now, on the server and on the device, before anything about the
     card is drawn. It makes no difference whether the card will open: one
     that is locked, past its date, turned off or in need of reprinting is
     still someone else's card in someone else's hand (Colin, Nov 9: a card
     scanned from the start screen signs the last student out).
     A code that is no card (a slip, a mistyped code) does not do this: a
     student signed in who opens their own questionnaire slip keeps their
     page, and a typing mistake says nothing about who holds the device.
     The token also goes with the check, in case this Done never arrived. */
  function leaveLast() {
    if (pageState.S.demo) return;
    var shown = pageState.session;
    var stored = readStored();
    if (!shown && !stored) return;
    pageState.ending = /** @type {StudentAppSession} */ (stored || shown).token;
    endOnServer(pageState.ending);
    if (shown && shown.token !== pageState.ending) endOnServer(shown.token);
    forget();
    if (typeof StudentData !== 'undefined') StudentData.use(null);
    pageState.S.page = null;
    pageState.S.reply = null;
  }

  /* Signed out: the session is forgotten, the page's data is dropped and
     the card's first screen is drawn, with `message` if the student did not
     ask for it. Demo Mode starts the sample again. `done` (the student
     pressed Done) draws After Done instead, in Demo Mode too. */
  function leave(message, stored, done) {
    var hash = pageState.demo && pageState.demo.hash;
    if (pageState.S.demo) keepDemo('');
    // Demo Mode keeps nothing, and leaves a real session on the device alone.
    forget(pageState.S.demo ? false : stored);
    StudentPage.reset();
    if (typeof StudentData !== 'undefined') StudentData.use(null);
    if (done) {
      pageState.S.screen = 'signedout';
      setTitle();
      paint('.sp-big');
      return;
    }
    if (hash && startDemo(hash)) return;
    pageState.S.screen = 'cardstart';
    pageState.S.message = message || '';
    pageState.S.calm = !!message;
    setTitle();
    paint('#sp-code');
  }

  /* The session ends here, as Done ends it: the server is told, then the
     device forgets. Done and fifteen idle minutes both come this way. With
     the page open in two tabs, the tab that still finds the token on the
     device is the one that tells the server, so it is told once. */
  function signOut(message, done) {
    var s = pageState.session;
    var stored = s && s.kept ? readStored() : null;
    var others = !!(stored && stored.token !== /** @type {StudentAppSession} */ (s).token);
    if (s && (!s.kept || (stored && !others))) endOnce(s.token);
    leave(message, others ? false : undefined, done);
  }

  /* The card's own screens that show, or are opening, the session's page.
     The session is watched only while one of them is up: a questionnaire or
     a report opened in the same tab is never taken down for it. Adding a
     card, every screen of it is the signed-in student's. */
  function showing() {
    return (
      pageState.S.screen === 'assignments' ||
      // The quiz screen is the signed-in student's page too: idle, midnight and Done elsewhere end it (s/quiz.js).
      pageState.S.screen === 'quiz' ||
      (pageState.S.screen === 'cardmessage' && !!pageState.S.again) ||
      (pageState.S.screen === 'loading' && pageState.S.heading === TITLE) ||
      (!!pageState.adding && !!pageState.session && has(ADDING_SCREENS, pageState.S.screen))
    );
  }
  var ADDING_SCREENS = { cardstart: 1, cardscan: 1, cardcheck: 1, cardnotme: 1, cardmessage: 1, loading: 1 };

  /* Is the session this tab shows still the device's, and still live?
     Asked when its end or its idle limit comes due, and before the page is
     shown again (the lid opened, the tab switched to, the Back button), so
     a list whose session is over is never drawn or uncovered. */
  function checkSession(now) {
    if (!pageState.session || pageState.S.demo || !showing()) return;
    if (pageState.session.kept) {
      var stored = readStored();
      // Done in another tab, or another student signed in there.
      if (!stored) return leave(MESSAGES.signed_out);
      if (stored.token !== pageState.session.token) return leave(MESSAGES.signed_out, false);
      // A Text Size chosen in another tab of this session.
      adoptSize(stored);
    }
    var why = over(pageState.session, now);
    if (why === 'ended') return leave(MESSAGES.signed_out);
    if (why === 'idle') return signOut(MESSAGES.signed_out);
    return arm(now);
  }

  function stopClocks() {
    if (pageState.timer) clearTimeout(pageState.timer);
    pageState.timer = 0;
    if (pageState.tick && typeof clearInterval === 'function') clearInterval(pageState.tick);
    pageState.tick = 0;
  }

  /* One timer, set for whichever comes first: the session's end or the idle
     limit. And the tick, for a device whose timers stood still. */
  function arm(now) {
    if (pageState.timer) clearTimeout(pageState.timer);
    pageState.timer = 0;
    if (!pageState.session || pageState.S.demo) return;
    if (!pageState.tick && typeof setInterval === 'function') {
      pageState.tick = setInterval(function () {
        checkSession();
      }, TICK_MS);
    }
    var end = endsAt(pageState.session);
    var due = Math.min(end == null ? Infinity : end, lastActive(pageState.session, now) + IDLE_MS) - clock(now);
    pageState.timer = setTimeout(
      function () {
        pageState.timer = 0;
        checkSession();
      },
      Math.min(Math.max(due, 0) + 50, 0x7fffffff),
    );
  }

  /* The student touched the page. Counted for the card's session only, at
     most once a second; written beside the token every few seconds, so the
     device's other tabs see it. A touch after the limit does not bring the
     session back: it is checked first. */
  function active(now) {
    // Writing on the student's own form is activity too, though the form is not watched (showing): a
    // reflection opened from the page (S.back), Hand In My Work, Reflect on Feedback. It was not counted, so
    // a student who wrote for more than fifteen minutes was signed out, the answers deleted, on going back.
    // (Asked only once there is a session: before the page starts there is no S to read.)
    if (
      !pageState.session ||
      pageState.S.demo ||
      !(showing() || pageState.S.screen === 'send' || pageState.S.screen === 'reflect' || pageState.S.back)
    )
      return;
    var at = clock(now);
    if (at - (pageState.session.active || 0) < 1000) return;
    if (over(pageState.session, at)) {
      checkSession(at);
      return;
    }
    pageState.session.active = at;
    if (!pageState.session.kept || at - pageState.wrote < 5000) return;
    var stored = readStored();
    if (!stored || stored.token !== pageState.session.token) return;
    // The size as the device has it now: another tab may have chosen one since this tab read it.
    adoptSize(stored);
    try {
      write(pageState.session);
    } catch (e) {
      /* this tab only */
    }
  }

  /* While the tab is hidden the page is covered (student.css, .sp-away),
     and it is uncovered only after the session has been checked. So the
     list of a session that ended while nobody was looking is never on
     screen, not for one frame, however the browser orders its events. */
  function cover() {
    if (pageState.session && !pageState.S.demo && showing() && typeof document !== 'undefined') {
      document.documentElement.classList.add('sp-away');
    }
  }
  function uncover() {
    checkSession();
    if (typeof document === 'undefined') return;
    // Still a tab nobody is looking at (the page finished loading in the background).
    if (document.visibilityState === 'hidden') {
      cover();
      return;
    }
    document.documentElement.classList.remove('sp-away');
  }

  /* ── What the student has opened ───────────────────────────── */

  /* A returned piece counts as opened once its row has been on screen in a
     visible tab, and stayed there (Colin, Nov 10): the rule is
     s/seen-watch.js's, which bulletins use too. assignments.js marks the
     rows that could be opened (data-unseen: returned, a result drawn, not
     opened since it came back). They are watched here; the ones read are
     told to the server in one call, once each in a session whatever the
     answer; the server's own record decides what the next visit shows. A
     session that has ended signs this tab out. Nothing is watched while
     the results have not loaded. */
  pageState.watching = null; // StudentSeenWatch's watcher of the rows on screen

  function stopWatchingRows() {
    if (pageState.watching) pageState.watching.stop();
    pageState.watching = null;
  }

  function watchRows() {
    stopWatchingRows();
    if (!pageState.S.page || !pageState.session || pageState.S.screen !== 'assignments') return;
    var page = pageState.S.page;
    pageState.watching = StudentSeenWatch.watch({
      attr: 'data-unseen',
      max: 500,
      live: function () {
        return pageState.S.page === page && pageState.S.screen === 'assignments';
      },
      ready: function () {
        return pageState.S.page === page && !!pageState.session;
      },
      unseen: function () {
        return page.assessments
          .filter(function (a) {
            return a.unseen;
          })
          .map(function (a) {
            return a.id;
          });
      },
      mark: function (ids) {
        page.assessments.forEach(function (a) {
          if (ids.indexOf(a.id) >= 0) a.unseen = false;
        });
      },
      send: function (ids) {
        var body = {
          session: /** @type {StudentAppSession} */ (pageState.session).token,
          enrollment_id: /** @type {StudentAppSession} */ (pageState.session).enrollment,
          assessment_ids: ids,
        };
        return ask('seen', body).then(function (res) {
          if (res && res.error === 'signed_out' && pageState.S.page === page) leave(MESSAGES.signed_out);
        });
      },
    });
  }

  // The tab has been hidden or shown: a row's time on screen starts over.
  function lookAgain() {
    if (pageState.watching) pageState.watching.lookAgain();
  }

  // The rows on screen long enough, told now (tests; the watcher's own timer otherwise).
  function tellSeen() {
    return pageState.watching ? pageState.watching.tell() : Promise.resolve();
  }

  /* ── Flow ──────────────────────────────────────────────────── */

  /* What `card` said about a code:
       true         it is a card, and its screen is drawn (Is This You?, or
                    why the card won't open);
       false        it is not a card: the function said not_found, or it is
                    the function from before cards, which answers a route
                    it does not know with bad_request;
       'locked'     this address has made too many wrong tries;
       'unreached'  anything else (no internet, a server error, an answer
                    with no meaning here): not known. */
  // card_stopped: the card was replaced by a new one (Colin, Nov 10).
  var WONT_OPEN = { closed: 1, card_locked: 1, card_expired: 1, reprint: 1, card_stopped: 1 };
  function cardSaid(res) {
    var isCard = !!(res && res.ok === true && res.kind === 'card');
    var e = res && res.ok === false ? res.error : '';
    if (!isCard && !has(WONT_OPEN, e)) {
      if (e === 'locked') return 'locked';
      return e === 'not_found' || e === 'bad_request' ? false : 'unreached';
    }
    // A card, whether or not it will open: the last student is signed out.
    leaveLast();
    pageState.S.sending = false;
    pageState.S.again = false;
    pageState.S.typed = '';
    pageState.S.number = '';
    pageState.S.bday = { m: '', d: '', y: '' };
    if (isCard) {
      pageState.S.data = res;
      pageState.S.message = '';
      pageState.S.screen = 'cardcheck';
      whenGradesAreIn(true);
    } else {
      pageState.S.data = null;
      pageState.S.message = cardMessage(res);
      pageState.S.screen = 'cardmessage';
    }
    // The code leaves the address: it is not left in the bar or for Back.
    if (!pageState.S.demo) {
      try {
        history.replaceState(null, '', location.pathname);
      } catch (err) {
        /* fine */
      }
    }
    setTitle();
    // The keyboard and a screen reader start at the first thing to answer.
    paint(isCard ? (res.check === 'password' ? '#sp-ident' : '#sp-bm') : undefined);
    return true;
  }

  /* student.js asks this of every typed or scanned code before it opens it
     as a slip. Demo Mode's questionnaire and report pages ask nothing. */
  function card(code) {
    if (pageState.S.demo) return Promise.resolve(false);
    return ask('card', { code: code }).then(cardSaid);
  }

  /* A code typed on a card's screen that opened nothing, card or slip:
     said here, in the card's words. A slip's own answer (used, closed, not
     open yet) is left to the slip's screen. */
  function refused(res) {
    var e = (res && !res.ok && res.error) || 'network';
    if (e !== 'not_found' && e !== 'locked' && e !== 'network' && MESSAGES[e]) return false;
    pageState.S.message = cardMessage({ ok: false, error: e });
    pageState.S.calm = false;
    pageState.S.screen = 'cardstart';
    setTitle();
    paint('#sp-code');
    return true;
  }

  // The code typed (or scanned with this page's camera) on a card's screen.
  function openCard(typed) {
    stopCamera();
    var c = cleanCode(typed);
    pageState.S.typed = prettyCode(c);
    if (!isCode(c)) {
      pageState.S.message = MESSAGES.card_not_found;
      pageState.S.calm = false;
      pageState.S.screen = 'cardstart';
      paint('#sp-code');
      return Promise.resolve();
    }
    pageState.S.message = '';
    if (pageState.adding) return addCard(c);
    // A real code may be a slip's: student.js asks `card`, then `open`.
    if (!pageState.S.demo) return StudentPage.openCode(c, 'card');
    StudentPage.newTurn();
    pageState.S.code = c;
    return ask('card', { code: c }).then(function (res) {
      if (cardSaid(res) !== true) refused(res);
    });
  }

  /* ── Switching Classes ─────────────────────────────────────── */

  /* Add Another Card: a card's code typed by a student who is signed in.
     It is asked as a card only: a slip's code here is a code that didn't
     work, since a slip opens no class. A card that is recognised signs
     nobody out (Colin, Nov 9: a card joins a session only through Add
     Another Card), and one that won't open says why on this screen, with
     the student's own page one press away. */
  function addCard(c) {
    StudentPage.newTurn();
    pageState.S.code = c;
    pageState.S.sending = true;
    pageState.S.screen = 'loading';
    pageState.S.heading = TITLE;
    paint();
    return ask('card', { code: c }).then(function (res) {
      pageState.S.sending = false;
      if (!pageState.adding) return;
      if (res && res.ok === true && res.kind === 'card') {
        pageState.S.data = res;
        pageState.S.typed = '';
        pageState.S.number = '';
        pageState.S.bday = { m: '', d: '', y: '' };
        pageState.S.message = '';
        pageState.S.screen = 'cardcheck';
        whenGradesAreIn(true);
        paint(res.check === 'password' ? '#sp-ident' : '#sp-bm');
        return;
      }
      pageState.S.message = cardMessage(res && res.ok === true ? { ok: false, error: 'not_found' } : res);
      pageState.S.calm = false;
      pageState.S.screen = 'cardstart';
      paint('#sp-code');
    });
  }

  /* Add Another Card opens over the page; Back to Your Page closes it.
     The page's data is kept while a card is added, so going back draws it
     again without asking. */
  function startAdding() {
    if (!pageState.session || !pageState.S.page) return;
    StudentPage.newTurn();
    stopWatchingRows();
    pageState.adding = { from: pageState.session.enrollment };
    pageState.S.settings = false;
    pageState.S.data = null;
    pageState.S.typed = '';
    pageState.S.message = '';
    pageState.S.sending = false;
    pageState.S.screen = 'cardstart';
    paint('.sp-big');
  }

  function backToPage() {
    StudentPage.newTurn();
    stopCamera();
    pageState.adding = null;
    pageState.S.data = null;
    pageState.S.code = '';
    pageState.S.typed = '';
    pageState.S.number = '';
    pageState.S.bday = { m: '', d: '', y: '' };
    pageState.S.message = '';
    pageState.S.sending = false;
    if (!pageState.session) return leave('');
    if (!pageState.S.page) {
      pageState.S.heading = TITLE;
      pageState.S.screen = 'loading';
      return openPage();
    }
    pageState.S.screen = 'assignments';
    paint('.sp-page-title');
    arm();
    watchRows();
    return Promise.resolve();
  }

  /* Another class from Switch Class, in Settings. The device's session
     stays as it is; only which class it opens changes, here and in what
     the device keeps. The class showing closes Settings and nothing else. */
  function openClass(enrollment) {
    var known = ((pageState.S.page && pageState.S.page.classes) || []).some(function (c) {
      return c.enrollmentId === enrollment;
    });
    if (!pageState.session || !known) return Promise.resolve();
    // An answer on a quiz still waiting to be saved: asked about first (s/quiz.js).
    if (enrollment !== pageState.session.enrollment && StudentPage.quizHeld && StudentPage.quizHeld(enrollment)) {
      return Promise.resolve();
    }
    pageState.S.settings = false;
    if (enrollment === pageState.session.enrollment) {
      paint('.sp-gear');
      return Promise.resolve();
    }
    StudentPage.newTurn();
    stopWatchingRows();
    pageState.session.enrollment = enrollment;
    if (pageState.session.kept) keep(pageState.session);
    pageState.S.page = null;
    pageState.S.reply = null;
    pageState.S.realForms = null;
    if (typeof StudentData !== 'undefined') StudentData.use(null);
    pageState.S.heading = TITLE;
    pageState.S.screen = 'loading';
    return openPage();
  }

  /* A tab, one of To Do, Sent and Back, or All Assignments. The page's data
     is already here: nothing is asked. The rows on screen change, so what
     is watched for "opened" starts again. */
  /* What the student looks at on the page, as s/page-view.js reads it. */
  var UI_KEYS = [
    'tab',
    'segment',
    'pick',
    'feedback',
    // A sent piece's card open on My Learning, and Log Out? asking (Colin, 2026-11-14).
    'card',
    'logout',
    'whole',
    'form',
    'work',
    'workPage',
    'marksOff',
    'workPages',
    'compare',
    // A handout open in the page (Handouts and Links; s/handouts.js fetches its pages).
    'handout',
    'handoutPiece',
    'handoutPage',
    'handoutPages',
    // Save or Print, the sheet over an open handout (s/handouts.js).
    'handoutMenu',
    // Settings (the gear) open, and the Text Size chosen there.
    'settings',
    'textSize',
    // A bulletin's file open full size, and its page (s/bulletins-view.js).
    'bulletinFile',
    'bulletinPage',
  ];
  function uiOf() {
    var ui = {};
    UI_KEYS.forEach(function (k) {
      ui[k] = pageState.S[k];
    });
    return ui;
  }

  // The Text Size goes beside the session's token (write). Demo Mode keeps nothing on the device.
  function keepSize() {
    if (!pageState.session) return;
    pageState.session.size = sizeOf(pageState.S.textSize);
    if (pageState.S.demo || !pageState.session.kept) return;
    var stored = readStored();
    if (!stored || stored.token !== pageState.session.token) return;
    try {
      write(pageState.session);
    } catch (e) {
      /* this tab only */
    }
  }

  // A Text Size chosen in another tab of this session: taken here, so neither tab writes it away.
  function adoptSize(stored) {
    if (!pageState.session || !stored || stored.token !== pageState.session.token) return;
    pageState.session.size = stored.size;
    if (sizeOf(pageState.S.textSize) === stored.size) return;
    pageState.S.textSize = stored.size;
    sizeClasses(stored.size);
    if (pageState.S.screen === 'assignments' && pageState.S.settings) paint('.sp-set-size[aria-checked="true"]');
  }

  // Log Out? ignores presses at first: a double tap on Settings' Log Out is not a yes.
  var LOGOUT_SETTLE_MS = 400;
  pageState.logoutAt = 0;

  /* A tab, one of To Do, Sent and Back, All Assignments, a filter, or a
     piece's card. s/page-view.js says what each press changes (the preview
     answers the same presses the same way); the page's data is already
     here, so nothing is asked. The rows and cards on screen change, so
     what is watched for "opened" starts again. */
  function showPart(act, el) {
    if (!pageState.S.page || pageState.S.screen !== 'assignments' || typeof StudentPageView === 'undefined') return;
    var view = StudentPage.viewOf ? StudentPage.viewOf(pageState.S) : null;
    var out = StudentPageView.press(uiOf(), view, act, el);
    if (!out) return;
    var was = StudentPage.listScroll.before(pageState.S);
    UI_KEYS.forEach(function (k) {
      pageState.S[k] = out.ui[k];
    });
    if (act === 'text-size') keepSize();
    if (act === 'logout-ask') pageState.logoutAt = Date.now();
    stopWatchingRows();
    paint(out.focus);
    // Settings slides in on the drawing that opens it (page-view.js).
    if (out.slide && typeof document !== 'undefined') StudentPageView.slideIn(document);
    // To the top for a move; something closed goes back to where its list was (s/student.js).
    StudentPage.listScroll.after(was, pageState.S, !out.piece && !out.stay);
    watchRows();
  }

  /* ── Reflections (S4-F4; the Questionnaires tab until 2026-11-14) ── */

  /* Demo Mode's samples, in the shape the server's page is to send them
     (s/questionnaire.js, demoFormList; shared/student-view.js reads them). */
  function demoForms() {
    return StudentPage.demoFormList(isoDay);
  }

  /* Start, from the card's page. It opens on the slip's own screens, with
     the student already known: in Demo Mode the sample questionnaire, for
     a real card what `form` answers (openRealForm). */
  function openForm(act, id) {
    if (!pageState.S.page || pageState.S.screen !== 'assignments') return;
    var forms = pageState.S.demo ? demoForms() : formsOf(pageState.S);
    if (!forms || act !== 'q-start') return;
    var known = forms.questionnaires.some(function (x) {
      return x && x.id === id;
    });
    if (!known) return;
    if (!pageState.S.demo) return openRealForm(act, id);
    StudentPage.newTurn();
    stopWatchingRows();
    pageState.S.back = pageState.S.tab;
    pageState.S.settings = false;
    pageState.S.screen = 'loading';
    paint();
    var mine = pageState.S;
    StudentPage.loadDemoTemplates(function () {
      if (pageState.S !== mine || pageState.S.screen !== 'loading' || !pageState.S.back) return;
      pageState.S.data = StudentPage.demoData(StudentPage.demoFormKind(id));
      pageState.S.part = 0;
      pageState.S.answers = {};
      pageState.S.screen = 'part';
      paint('h1');
    });
  }

  /* ── A real card's questionnaires (S4-F4) ──────────
     The routes of supabase/functions/student-submit/forms-routes.ts, through
     askClass: `forms` once the page is up (Reflections' list), `form` to
     open one, `answer` to send (questionnaire.js).
     What `forms` answers is kept on the page's state with the student it is for, so
     Done, another student or another class leaves nothing behind. A
     function without these routes (bad_request) or a failed ask leaves the
     page as it was drawn: Reflections says its empty line. */
  pageState.formsAsked = 0; // each `forms` ask, so an older answer never replaces a newer one
  pageState.formAsked = 0; // each `form` ask, so only the last one opens
  pageState.formsAt = 0; // when `forms` was last asked (Reflect asks again 20 s after)

  function listOf(v) {
    return Array.isArray(v) ? v : [];
  }

  // The `forms` lists for the page showing, or null.
  function formsOf(state) {
    var f = state && state.realForms;
    return f && state.page && f.student === state.page.student.id ? { questionnaires: f.questionnaires } : null;
  }

  // The page drawn again where the student is, the focus kept on what had it: a sheet's heading too, and the same
  // one of its kind (a sheet's backdrop shares its Cancel's data-act, and comes first).
  function repaintPage() {
    if (!pageState.S || pageState.S.screen !== 'assignments' || pageState.S.sendAsk || StudentPage.later(repaintPage))
      return;
    var el = /** @type {HTMLElement | null} */ (typeof document !== 'undefined' ? document.activeElement : null);
    var title = !!el && !!el.classList && /\bsp-(page|sheet)-title\b/.test(el.className);
    var sel = title
      ? /** @type {HTMLElement} */ (el).id
        ? '#' + /** @type {HTMLElement} */ (el).id
        : '.sp-page-title'
      : '';
    if (el && el.getAttribute && el.getAttribute('data-act')) {
      var form = el.getAttribute('data-form-id');
      sel =
        '[data-act="' +
        String(el.getAttribute('data-act')).replace(/["\\]/g, '') +
        '"]' +
        (form ? '[data-form-id="' + String(form).replace(/["\\]/g, '') + '"]' : '');
    }
    var nth = sel ? Array.prototype.indexOf.call(document.querySelectorAll('#app ' + sel), el) : -1;
    paint();
    if (sel)
      /** @type {HTMLElement | undefined} */ (document.querySelectorAll('#app ' + sel)[Math.max(0, nth)])?.focus({
        preventScroll: true,
      });
  }

  function loadForms() {
    var state = pageState.S;
    if (!state || state.demo || !state.page) return Promise.resolve();
    var student = state.page.student.id;
    var mine = ++pageState.formsAsked;
    pageState.formsAt = Date.now();
    return askClass('forms', {}, student).then(function (res) {
      if (pageState.S !== state || mine !== pageState.formsAsked || !state.page || state.page.student.id !== student)
        return;
      if (!(res && res.ok === true && Array.isArray(res.questionnaires))) return;
      state.realForms = {
        student: student,
        questionnaires: listOf(res.questionnaires),
      };
      repaintPage();
    });
  }

  /* A questionnaire sent (or already in): its row reads Sent at once, and
     `forms` is asked again for the server's own list. */
  function formSent(form, res) {
    var f = pageState.S && pageState.S.realForms;
    if (f && form && f.student === form.student) {
      f.questionnaires.forEach(function (q) {
        if (q && q.id === form.id && q.state !== 'sent') {
          q.state = 'sent';
          q.sent_at =
            (res && res.ok && typeof res.submitted_at === 'string' && res.submitted_at) || new Date().toISOString();
        }
      });
    }
    return loadForms();
  }

  /* What `form` and `answer` refuse with, in words. The slip's
     words where they fit (MESSAGES); a card has no slip or link, so the
     rest say it plainly. `answer` keeps the answers on screen, and says so. */
  var FORM_WORDS = {
    already_sent: 'You already sent your answers to these questions.',
    not_found: 'These questions aren\u2019t open for you any more. Ask your teacher.',
    bad_request: 'Something went wrong. Try again later, or ask your teacher.',
  };
  var FORM_SLIP_WORDS = { closed: 1, not_open_yet: 1, invalid: 1, empty: 1 };
  function formMessage(route, res) {
    var e = res && res.ok === false && typeof res.error === 'string' ? res.error : 'network';
    if (has(FORM_SLIP_WORDS, e)) return StudentPage.messageFor(res);
    if (e === 'card_locked') return MESSAGES.card_locked;
    if (e === 'too_many') {
      var mins = Math.max(1, Math.ceil((Number(res.retry_after_s) || 60) / 60));
      return 'You\u2019ve sent a lot this hour. Try again in ' + mins + ' ' + (mins === 1 ? 'minute' : 'minutes') + '.';
    }
    if (has(FORM_WORDS, e)) return FORM_WORDS[e];
    return route === 'answer' ? MESSAGES.network : MESSAGES.card_network;
  }

  /* A refusal that says the session is over, as `page` saying it. `form`
     and `answer` say `closed` of the questionnaire, not of the class. */
  function formSessionOver(route, res) {
    var e = res && res.ok === false ? res.error : '';
    return e === 'signed_out' || e === 'card_stopped' || e === 'card_expired';
  }

  // A questionnaire that would not open: why, and the way back to the page.
  function renderFormMessage(state) {
    return (
      header(TITLE, (state.page && className(state.page.course)) || 'FullVision') +
      '<main class="sp-main sp-main-center">' +
      '<section class="sp-card sp-hello"><p class="sp-lead" role="alert">' +
      esc(state.message) +
      '</p></section>' +
      '<button type="button" class="sp-btn sp-btn-primary" data-act="page-back">Back to Your Page</button>' +
      '</main>'
    );
  }

  /* Start, for a real card: `form`, then the slip's screens with what it
     answered. The page's other asks
     (`work`, `feedback`) are left to land: nothing here starts a new turn. */
  function openRealForm(act, id) {
    var state = pageState.S;
    var student = pageState.S.page.student.id;
    var route = 'form';
    var mine = ++pageState.formAsked;
    stopWatchingRows();
    pageState.S.back = pageState.S.tab;
    pageState.S.settings = false;
    pageState.S.message = '';
    pageState.S.heading = TITLE;
    pageState.S.screen = 'loading';
    paint();
    var body = { questionnaire_id: id };
    return askClass(route, body, student).then(function (res) {
      if (
        pageState.S !== state ||
        mine !== pageState.formAsked ||
        pageState.S.screen !== 'loading' ||
        !pageState.S.back
      )
        return;
      if (!pageState.S.page || pageState.S.page.student.id !== student) return;
      if (formSessionOver(route, res)) return pageRefused(res);
      var course = { name: pageState.S.page.course.name, block: pageState.S.page.course.block };
      var who = { first_name: pageState.S.page.student.firstName };
      if (route === 'form' && res && res.ok === true && Array.isArray(res.parts) && res.parts.length) {
        pageState.S.data = {
          ok: true,
          kind: 'questionnaire',
          student: who,
          course: course,
          parts: res.parts,
          context: res.context && typeof res.context === 'object' ? res.context : {},
        };
        pageState.S.cardForm = { student: student, id: id };
        pageState.S.part = 0;
        pageState.S.answers = {};
        StudentPage.loadDraft();
        pageState.S.screen = 'part';
        paint('h1');
        return;
      }
      var refused = res && res.ok === false ? res : { ok: false, error: 'network' };
      pageState.S.message = formMessage(route, refused);
      pageState.S.screen = 'formmessage';
      paint('[data-act="page-back"]');
      // The list may have changed under it (sent elsewhere, closed, taken back).
      if (/^(already_sent|closed|not_found)$/.test(refused.error)) loadForms();
    });
  }

  // Back to Your Page from a questionnaire sent: the tab it was opened from.
  function pageBack() {
    if (!pageState.S.back || !pageState.S.page) return;
    StudentPage.newTurn();
    pageState.S.tab = pageState.S.back;
    pageState.S.back = '';
    pageState.S.data = null;
    pageState.S.cardForm = null;
    pageState.S.answers = {};
    pageState.S.part = 0;
    pageState.S.message = '';
    pageState.S.sending = false;
    pageState.S.screen = 'assignments';
    setTitle();
    paint('.sp-page-title');
    arm();
    watchRows();
  }

  /* shared/constants.js and shared/calc.js work out and word a result. They
     are fetched here, when a screen that shows a grade is about to open, so
     a questionnaire or report slip never loads them (plan, section 5: the
     page stays light on a school Chromebook). A file already in is not
     fetched again; one that failed is tried again on the next call.
     whenGradesAreIn(true), on a card's Is This You?, only preloads them:
     they come down while the student types, and nothing runs them until
     the student is in (the <script> added then finds them here).
     student-data.js comes with the page; it is fetched here only for a copy
     of index.html from before student cards. */
  /** @type {Array<[string, () => boolean]>} */
  var GRADE_FILES = [
    [
      'student-data.js',
      function () {
        return typeof StudentData !== 'undefined';
      },
    ],
    [
      '../shared/constants.js',
      function () {
        return typeof PROF_LABELS !== 'undefined';
      },
    ],
    [
      '../shared/calc.js',
      function () {
        return typeof assessmentCellValue === 'function';
      },
    ],
    // What the page draws from (S4-F1); index.html names it, so it is fetched only for an older copy.
    [
      '../shared/student-view.js',
      function () {
        return typeof StudentView !== 'undefined';
      },
    ],
    [
      'page-view.js',
      function () {
        return typeof StudentPageView !== 'undefined';
      },
    ],
  ];
  pageState.fetching = null;
  // Each try after the first asks for a new address (?retry=1): WebKit reuses a failed load of the same one.
  pageState.gradeTries = 0;

  function whenGradesAreIn(warm) {
    if (pageState.fetching) return pageState.fetching;
    var need = GRADE_FILES.filter(function (f) {
      return !f[1]();
    });
    if (!need.length || typeof document === 'undefined') return Promise.resolve();
    if (warm) return Promise.resolve(need.forEach(preload));
    var tries = pageState.gradeTries++;
    pageState.fetching = new Promise(function (done) {
      var left = need.length;
      need.forEach(function (f) {
        var s = document.createElement('script');
        s.src = f[0] + (tries ? '?retry=' + tries : '');
        s.async = false; // run in this order
        s.onload = s.onerror = function () {
          left -= 1;
          if (left) return;
          pageState.fetching = null;
          done();
        };
        document.head.appendChild(s);
      });
    });
    return pageState.fetching;
  }

  function preload(f) {
    if (document.querySelector('link[rel="preload"][href="' + f[0] + '"]')) return;
    var link = document.createElement('link');
    link.setAttribute('rel', 'preload');
    link.setAttribute('as', 'script');
    link.setAttribute('href', f[0]);
    document.head.appendChild(link);
  }

  /* `page` would not open. A session that has ended goes back to the card's
     first screen; a card or class that can no longer open says why, and the
     session is dropped; a call that never arrived keeps the session and
     offers Try Again. */
  var PAGE_WORDS = {
    not_found: 'card_gone',
    card_stopped: 'card_stopped',
    card_expired: 'card_expired',
    closed: 'card_closed',
  };
  function pageRefused(res) {
    var e = res && !res.ok ? res.error : '';
    if (e === 'signed_out') {
      leave(MESSAGES.signed_out);
      return;
    }
    var words = has(PAGE_WORDS, e) ? PAGE_WORDS[e] : '';
    if (words && pageState.session) {
      endOnServer(pageState.session.token);
      forget();
    }
    pageState.S.page = null;
    pageState.S.reply = null;
    if (typeof StudentData !== 'undefined') StudentData.use(null);
    pageState.S.message = MESSAGES[words || 'card_network'];
    pageState.S.again = !words;
    pageState.S.screen = 'cardmessage';
    paint();
  }

  /* The student's page for the session's class. The screen that asked stays
     up (Is This You? with its button reading Checking, or the loading
     screen) until the page's data and calc.js are both in (`ask` waits for
     both), so the list is drawn once, with its results. If calc.js can't be
     fetched the list still opens, without results (assignments.js says so
     and offers Try Again). */
  function openPage() {
    if (!pageState.session) {
      leave('');
      return Promise.resolve();
    }
    var mine = pageState.session;
    pageState.S.sending = true;
    pageState.S.message = '';
    paint();
    var asked = ask('page', { session: mine.token, enrollment_id: mine.enrollment });
    // With Bulletins on, `bulletins` is asked beside it and waited for a second at most (s/bulletins.js).
    if (StudentPage.bulletinsWith) asked = StudentPage.bulletinsWith(mine, asked);
    // With Quizzes on, `quiz-list` is asked beside it, once (s/quiz.js).
    if (StudentPage.quizzesWith) asked = StudentPage.quizzesWith(mine, asked);
    return asked.then(function (res) {
      pageState.S.sending = false;
      if (!(res && res.ok && typeof StudentData !== 'undefined')) {
        pageRefused(res && res.ok ? { ok: false, error: 'network' } : res);
        return;
      }
      // The session's end as the server has it now.
      if (res.expires_at && String(res.expires_at) !== mine.expires) {
        mine.expires = String(res.expires_at);
        if (mine.kept) keep(mine);
      }
      /* A class opened afresh starts on Assignments, To Do; with Bulletins on, on Bulletins when the
         class has one (s/bulletins.js, openingTab). The only place the opening tab is chosen: an answer
         that comes later never moves it, so the page never changes tab under the student's finger. */
      if (!pageState.S.page) {
        pageState.S.tab = StudentPage.openingTab ? StudentPage.openingTab(mine.enrollment) : 'assignments';
        pageState.S.segment = 'outstanding';
        pageState.S.pick = '';
        pageState.S.card = '';
        pageState.S.logout = false;
        pageState.S.feedback = '';
        pageState.S.whole = false;
        pageState.S.form = '';
      }
      // A reply the page cannot read (a list that is not a list) is a
      // failed page: the plain message with Try Again, never a throw.
      var read;
      try {
        read = StudentData.fromServer(res);
        StudentData.use(read);
      } catch (e) {
        pageRefused({ ok: false, error: 'network' });
        return;
      }
      pageState.S.reply = res;
      pageState.S.page = read;
      // What the student typed to get in is not kept once they are in.
      pageState.S.number = '';
      pageState.S.bday = { m: '', d: '', y: '' };
      pageState.S.again = false;
      pageState.S.screen = 'assignments';
      setTitle();
      paint('.sp-page-title');
      window.scrollTo(0, 0);
      if (StudentPage.bulletinsPlace) StudentPage.bulletinsPlace(); // Bulletins opens at its New line
      // Drawn in a tab nobody is looking at: covered until it is shown.
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') cover();
      arm();
      watchRows();
      // What the class takes, asked once the page is up (s/send.js): a class that takes no work stays as drawn.
      if (!pageState.S.demo && typeof StudentPage.pageOpened === 'function') StudentPage.pageOpened();
      // The handouts on the student's cards, fetched ahead so a tap opens them at once (s/handouts.js).
      if (!pageState.S.demo && typeof StudentPage.warmHandouts === 'function') StudentPage.warmHandouts();
      // Its questionnaires (S4-F4): a function without the route leaves Reflections as drawn.
      if (!pageState.S.demo) loadForms();
    });
  }

  /* Every route a screen asks for the class on screen; any other is refused here as signed_out. The session is
     added here and goes nowhere else. A real card only. A call that names its student (`enrollment`) asks
     nothing when someone else is signed in now (tests/student-class-routes.test.js holds the list whole). */
  var CLASS_ROUTES = Object.assign({}, /** @type {any} */ (window).RecDataLive?.ROUTES, {
    page: 1, // read again when the student looks back (s/page-reread.js); its first read is openPage's
    work: 1,
    'send-start': 1,
    replace: 1,
    'send-finish': 1,
    unsend: 1,
    'file-links': 1,
    // Mark Up and Reflect on Feedback (S9-W1, S10-W1; s/feedback.js).
    feedback: 1,
    markup: 1,
    reflect: 1,
    reply: 1,
    'answer-seen': 1,
    // Questionnaires from the card (S4-F4; supabase/functions/student-submit/forms-routes.ts).
    forms: 1,
    form: 1,
    answer: 1,
    // Revisions and group work (S11-W1, S12-W1; s/send.js and s/feedback.js).
    'revise-start': 1,
    'revise-finish': 1,
    'revise-unsend': 1,
    'group-work': 1,
    'group-links': 1,
    // Handouts (s/handouts.js): a handout's pages, a file or web page (2026111706), a PDF's original (2026112408).
    'handout-links': 1,
    'handout-file': 1,
    'handout-original': 1,
    // Bulletins: the class's feed, Seen, a reaction, a file's pages (docs/plans/bulletins-plan.md B1d; s/bulletins.js).
    bulletins: 1,
    'bulletin-seen': 1,
    'bulletin-react': 1,
    'bulletin-files': 1,
    // Quizzes: which are quizzes, open, save, send (quizzes-plan.md Q3b; s/quiz.js), and once returned what came back (Q5b).
    quiz: 1,
    'quiz-save': 1,
    'quiz-send': 1,
    'quiz-list': 1,
    'quiz-result': 1,
    // Write Your Work (2026112702; s/writing-drafts.js, s/send-writing.js): missing until Dec 1 2026.
    writing: 1,
    'writing-save': 1,
    'writing-send': 1,
    'original-start': 1, // the Word file the writing came from, kept for the teacher (2026113001; s/send-word-keep.js)
    'original-finish': 1,
  });
  Object.assign(CLASS_ROUTES, (window.TeamDataLive || {}).ROUTES, (window.SendKept || {}).ROUTES); // their own lists
  function askClass(route, body, enrollment) {
    if (pageState.S.demo || !pageState.session || !has(CLASS_ROUTES, route))
      return Promise.resolve({ ok: false, error: 'signed_out' });
    if (enrollment && enrollment !== pageState.session.enrollment)
      return Promise.resolve({ ok: false, error: 'other_student' });
    return ask(
      route,
      Object.assign({}, body, { session: pageState.session.token, enrollment_id: pageState.session.enrollment }),
    );
  }

  // Try Again on a list whose results didn't load.
  function fetchGradesAgain() {
    pageState.S.sending = true;
    paint();
    // Drawn only if the page that asked is still the one showing (not after Done).
    return StudentPage.whileCurrent(whenGradesAreIn()).then(function () {
      pageState.S.sending = false;
      paint();
      watchRows();
    });
  }

  /* The check passed: the function has started a session for this device
     and ended the last one. Its token is kept, then the page opens. */
  function signedIn(res) {
    pageState.ending = '';
    if (pageState.adding) return added(res);
    pageState.session = {
      token: String(res.session_token || ''),
      expires: String(res.expires_at || ''),
      enrollment: String(res.enrollment_id || ''),
      active: Date.now(),
      kept: false,
    };
    // A new session starts at Normal: a Text Size chosen before is the last student's.
    pageState.S.textSize = '';
    if (!pageState.session.token || !pageState.session.enrollment) {
      pageState.session = null;
      pageRefused({ ok: false, error: 'network' });
      return Promise.resolve();
    }
    if (!pageState.S.demo) keep(pageState.session);
    else if (pageState.demo) keepDemo(pageState.demo.hash);
    return openPage();
  }

  /* Add Another Card passed its check: the class joined this device's
     session, and the page opens on it. The server gives back no token for
     a joined session; if the session had ended meanwhile it started a new
     one, and gives back that one's token. */
  function added(res) {
    var e = String(res.enrollment_id || '');
    if (!pageState.session || !e) {
      pageState.adding = null;
      pageRefused({ ok: false, error: 'network' });
      return Promise.resolve();
    }
    pageState.adding = null;
    if (res.session_token) {
      // The same student, so the Text Size and the App Icon Count they chose stay.
      var chose = { size: pageState.session.size, badge: pageState.session.badge };
      pageState.session = {
        token: String(res.session_token),
        expires: '',
        enrollment: e,
        active: Date.now(),
        kept: false,
      };
      Object.assign(pageState.session, chose);
    }
    pageState.session.enrollment = e;
    if (res.expires_at) pageState.session.expires = String(res.expires_at);
    pageState.session.active = Date.now();
    if (!pageState.S.demo) keep(pageState.session);
    pageState.S.page = null;
    pageState.S.reply = null;
    if (typeof StudentData !== 'undefined') StudentData.use(null);
    return openPage();
  }

  /* Is This You? The code goes again with what the student typed; there is
     no token between `card` and `verify`. Adding a card, it goes to
     `add-card` with this device's session, which the class joins. */
  function checkCard() {
    var code = pageState.S.code;
    return verifyIdentity({
      send: function (ident) {
        var body = Object.assign({ code: code }, ident);
        if (pageState.adding && pageState.session)
          return ask('add-card', Object.assign(body, { session: pageState.session.token }));
        if (pageState.ending) body.session = pageState.ending;
        return ask('verify', body);
      },
      ok: signedIn,
      messageScreen: 'cardmessage',
      message: cardMessage,
      stops: refusedByFunction,
    });
  }

  function startDemo(hash) {
    // #demo-card and #demo-card-send: the sample class with Send Work on (S5-F2; Colin, Dec 5 2026: the plain
    // demo shows Hand In too). #demo-card-no-send: the same with Send Work off, as every class starts; the other
    // samples keep it off too.
    // #demo-card-reflect: Send Work and Reflect on Feedback both on (S10).
    // #demo-card-group: Send Work on, and a piece sent as One per Group (S12-F1).
    // #demo-card-revise: Send Work on, a piece returned for revision and a revision returned (S11-F2),
    // in a class graded by both, so Before and After shows the board's "2.7 · 67%" and "3.0 · 75%".
    // #demo-card-no-learning: Show My Learning off, so My Learning lists the work without the grade.
    // #demo-card-feed: a long list still to do, the last card with a handout (s/page-carousel.js).
    // #demo-card-split: one more piece, a returned pair piece whose rows say You or Your Group (s/row-owner-demo.js).
    var m =
      /^demo-card(?:-(password|letter|both|no-send|send|reflect|group|revise|no-learning|feed|split|rec(?:-[a-z]+)?))?$/i.exec(
        hash || '',
      );
    if (!m) return false;
    var kind = (m[1] || '').toLowerCase();
    pageState.demo = {
      hash: hash,
      check: kind === 'password' ? 'password' : 'identity',
      system: kind === 'letter' || kind === 'both' ? kind : kind === 'revise' ? 'both' : 'proficiency',
      wrong: 0,
      seen: {},
      classes: [],
      group: kind === 'group',
      revise: kind === 'revise',
      noLearning: kind === 'no-learning',
      feed: kind === 'feed',
    };
    pageState.adding = null;
    pageState.S.demo = true;
    pageState.S.demoSend = !kind || kind === 'send' || kind === 'reflect' || kind === 'group' || kind === 'revise';
    // #demo-card-rec[-preset]: one more piece that takes a recording, Send Work on (s/rec.js).
    if (window.RecStudent)
      pageState.S.demoSend = window.RecStudent.demoStart(pageState.S, kind) || pageState.S.demoSend;
    pageState.S.demoGroup = kind === 'group';
    pageState.S.demoReflect = kind === 'reflect';
    pageState.S.demoRevise = kind === 'revise';
    pageState.S.demoRevisions = null;
    pageState.S.typed = prettyCode(DEMO.code);
    pageState.S.screen = 'cardstart';
    setTitle();
    // Signed in to this sample before, and not logged out: back to the page, past the card's screens.
    if (hash && demoKept() === hash && !StudentData.demoPaused(localStorage)) {
      pageState.S.data = demoCard();
      signedIn(demoVerify({}, false));
      return true;
    }
    paint();
    return true;
  }

  /* The page opened with no code in its address. A device that is signed
     in opens the student's page again; one whose session is over (its
     midnight has passed, or nobody touched it for fifteen minutes) says so
     on the card's first screen, and the list is never drawn. Opening the
     page is not activity. Anything else is left to student.js (the slip's
     first screen). */
  function resume() {
    var stored = readStored();
    if (!stored) {
      // No session on the device: a card's draft left in this tab (a tab reopened) is nobody's now.
      StudentPage.wipeCardDrafts();
      return false;
    }
    setTitle();
    var why = over(stored);
    if (why) {
      // Idle ends it as Done does: the server is told first.
      if (why === 'idle') endOnce(stored.token);
      leave(MESSAGES.signed_out);
      return true;
    }
    pageState.session = stored;
    // The Text Size the student chose, kept with the session.
    pageState.S.textSize = stored.size;
    pageState.S.heading = TITLE;
    pageState.S.screen = 'loading';
    openPage();
    return true;
  }

  // Back to the card's code, with nothing kept from the last student.
  function restartCard() {
    var hash = pageState.demo && pageState.demo.hash;
    pageState.adding = null;
    stopCamera();
    StudentPage.reset();
    if (typeof StudentData !== 'undefined') StudentData.use(null);
    stopWatchingRows();
    if (hash && startDemo(hash)) return;
    pageState.S.screen = 'cardstart';
    setTitle();
    paint('#sp-code');
  }

  function onClick(act, el) {
    var since = Date.now() - pageState.logoutAt;
    var settling = pageState.S.logout && pageState.S.screen === 'assignments' && since >= 0 && since < LOGOUT_SETTLE_MS;
    if (settling && (act === 'card-done' || act === 'logout-cancel')) return;
    if (act === 'card-yes') {
      checkCard();
    } else if (act === 'card-notme') {
      // An answer still on its way is for a card this student has handed back.
      StudentPage.newTurn();
      // The check may already have passed and kept a session (its page
      // still on the way): that student is signed out, as Done does, so
      // the next person on this device never opens their page. Adding a
      // card, the session is the student already signed in, and stays.
      if (pageState.session && !pageState.adding) {
        endOnServer(pageState.session.token);
        forget();
      }
      pageState.S.sending = false;
      pageState.S.message = '';
      pageState.S.screen = 'cardnotme';
      paint();
    } else if (act === 'card-restart') {
      restartCard();
    } else if (act === 'card-done') {
      signOut('', true);
    } else if (act === 'card-camera') {
      startCamera();
    } else if (act === 'card-type') {
      cameraOff('');
    } else if (act === 'class-open') {
      openClass(el.getAttribute('data-enrollment') || '');
    } else if (act === 'card-add') {
      if (pageState.adding) {
        // Type a Different Code, while adding: back to Add Another Card.
        StudentPage.newTurn();
        pageState.S.data = null;
        pageState.S.message = '';
        pageState.S.sending = false;
        pageState.S.screen = 'cardstart';
        paint('#sp-code');
      } else {
        startAdding();
      }
    } else if (act === 'card-back') {
      backToPage();
    } else if (
      /^(tab|segment|pick|open-piece|card-close|settings-open|settings-close|text-size|logout-ask|logout-cancel|feedback|feedback-close|whole|whole-close|form-pick|work|work-close|work-page|work-marks|compare|handout|handout-close|handout-page|bulletin-page|bulletin-page-close|bulletin-turn|bulletin-pin)$/.test(
        act,
      )
    ) {
      showPart(act, el);
    } else if (act === 'q-start') {
      openForm(act, el.getAttribute('data-form-id') || '');
    } else if (act === 'page-back') {
      pageBack();
    } else if (act === 'page-retry') {
      openPage();
    } else if (act === 'grades-retry') {
      fetchGradesAgain();
    }
  }

  function onSubmit(name, form) {
    if (name !== 'card') return;
    var input = form.querySelector('#sp-code');
    openCard(input ? input.value : '');
  }

  /* The window's events. A tab shown again may be showing a session that
     has since ended: after midnight, after fifteen idle minutes, after Done
     in another tab, or brought back by the Back button. Each of these
     checks the session before the page is uncovered. */
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        // The camera is never left on in a tab nobody is looking at.
        if (pageState.scanning) cameraOff('');
        cover();
        lookAgain();
        return;
      }
      uncover();
      lookAgain();
    });
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    ['pageshow', 'focus'].forEach(function (name) {
      window.addEventListener(name, uncover);
    });
    window.addEventListener('pagehide', cover);
    window.addEventListener('storage', function () {
      checkSession();
    });
    // Escape and Tab over Settings and Log Out? (s/settings.js).
    StudentSettings.keys(
      function () {
        return pageState.S;
      },
      function (act) {
        showPart(act, null);
      },
    );
    // What counts as activity: a touch, a key, the pointer, a scroll.
    ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel', 'scroll'].forEach(function (name) {
      window.addEventListener(
        name,
        function () {
          active();
        },
        { capture: true, passive: true },
      );
    });
  }

  StudentPage.demoForms = demoForms;
  StudentPage.pageBack = pageBack;
  StudentPage.askClass = askClass;
  StudentPage.formsOf = formsOf;
  StudentPage.formSent = formSent;
  StudentPage.formMessage = formMessage;
  StudentPage.formSessionOver = formSessionOver;
  // A send route that says the session or the class is over: as `page` saying it.
  StudentPage.sessionRefused = pageRefused;
  /** @type {any} */ (StudentPage).reread = { rows: watchRows, forms: loadForms, formsAt: () => pageState.formsAt };
  // The App Icon Count's switch as set in this session (s/icon-count.js): true, false, undefined if not; null with nobody.
  StudentPage.iconCount = function (/** @type {boolean | undefined} */ on) {
    if (pageState.session && typeof on === 'boolean') {
      pageState.session.badge = on;
      keepSize();
    }
    return pageState.session ? pageState.session.badge : null;
  };

  StudentPage.addScreens({
    file: 'app',
    render: {
      cardstart: renderCardStart,
      cardcheck: renderCardCheck,
      cardnotme: renderCardNotMe,
      cardmessage: renderCardMessage,
      cardscan: renderCardScan,
      signedout: renderSignedOut,
      formmessage: renderFormMessage,
    },
    click: onClick,
    submit: onSubmit,
    /* Every screen of a card's page at the Text Size chosen in Settings (student.css,
       html.sp-size-large and html.sp-size-larger). Signed out, the state is new: Normal. */
    drawn: function (root, state) {
      sizeClasses(sizeOf(state && state.textSize));
    },
    start: function (hash) {
      // Null until the demo address sets it (Demo Mode only).
      pageState.demo = /** @type {StudentAppDemo} */ (/** @type {unknown} */ (null));
      /* The page is starting over. Whatever this tab was showing, it is not
         showing the session now: the device's copy stays where it is, for a
         card to end or the page to open again. */
      pageState.session = null;
      pageState.adding = null;
      stopCamera();
      stopClocks();
      stopWatchingRows();
      if (typeof document !== 'undefined') document.documentElement.classList.remove('sp-away');
      if (startDemo(window.TeamSend ? window.TeamSend.demoHash(hash) : hash)) return true;
      // A demo address, or a code to open, is student.js's.
      return hash ? false : resume();
    },
    card: card,
    refused: refused,
    share: function (state) {
      pageState.S = state;
    },
    test: {
      demoClass: demoClass,
      demoPage: demoPage,
      demoBirthday: demoBirthday,
      returnedGrade: returnedGrade,
      whenGradesAreIn: whenGradesAreIn,
      openCard: openCard,
      checkCard: checkCard,
      checkSession: checkSession,
      active: active,
      tellSeen: tellSeen,
      loadForms: loadForms,
      formsOf: formsOf,
      codeFrom: codeFrom,
      adding: function () {
        return pageState.adding;
      },
      camera: function () {
        return pageState.scanning;
      },
      SCAN_EVERY_MS: SCAN_EVERY_MS,
      SESSION_KEY: SESSION_KEY,
      IDLE_MS: IDLE_MS,
      DEMO: DEMO,
    },
  });
})();
