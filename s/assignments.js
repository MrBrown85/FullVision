// @ts-check
/* The student's page for one class on the student page (S4-F1): the view
   from shared/student-view.js, drawn by s/page-view.js.

   This file is the student page's side of it: it builds the view from the
   server's `page` reply (StudentView.fromPage, with s/student-data.js's
   reading of it), says whether the results loaded, and hands both to
   StudentPageView.html with what the student chose to look at (the tab,
   To Do or Coming Up, a piece open; s/app.js keeps those). The teacher's
   Preview as Student hands StudentPageView the same kind of view, so the
   two draw the same thing.

   The line this build protects: a grade that was never returned shows
   nothing at all. The reply holds returned grades only, the view gives a
   result only to a piece that came back, and nothing here works one out.

   With calc.js or constants.js not in (app.js fetches them before this
   screen opens; the fetch can fail) the view is built with no grades, so a
   returned piece shows when it came back and no result, and the page says
   the results didn't load. A view that cannot be built shows the page's
   plain waiting line; nothing throws into a draw.

   A returned piece not opened since it came back carries its id as
   data-unseen; app.js watches those rows and tells the server (`seen`). */
(function () {
  'use strict';

  if (typeof StudentPage === 'undefined' || !StudentPage.addScreens) return;

  // calc.js and constants.js are both in: a result can be worked out and worded.
  function gradesAreIn() {
    return (
      typeof assessmentCellValue === 'function' &&
      typeof levelWord === 'function' &&
      typeof formatPoints === 'function' &&
      typeof scoreLevelText === 'function'
    );
  }

  /* The reply with no grade in it, for when calc.js or constants.js did not
     arrive: what came back still shows as back, with no result. */
  /**
   * @param {AssignmentsReply} reply
   * @returns {AssignmentsReply}
   */
  function withoutGrades(reply) {
    return Object.assign({}, reply, {
      assessments: (reply.assessments || []).map(function (a) {
        return Object.assign({}, a, { grade: null, previous: null });
      }),
    });
  }

  /* What the page draws (student-view.js's shape), or null while it cannot
     be built: no page yet, or student-view.js not in. */
  /**
   * @param {StudentPageState | null | undefined} state
   * @returns {SvView | null}
   */
  function viewOf(state) {
    if (!state || !state.page || !state.reply) return null;
    if (typeof StudentView === 'undefined' || !StudentView || typeof StudentView.fromPage !== 'function') return null;
    let reply = gradesAreIn() ? state.reply : withoutGrades(state.reply);
    // Reflections (S4-F4): Demo Mode's samples, or what a real card's `forms` answered (app.js).
    let forms = state.demo
      ? /** @type {StudentPageFull} */ (StudentPage).demoForms &&
        /** @type {StudentPageFull} */ (StudentPage).demoForms()
      : /** @type {StudentPageFull} */ (StudentPage).formsOf &&
        /** @type {StudentPageFull} */ (StudentPage).formsOf(state);
    if (forms) reply = Object.assign({}, reply, forms);
    try {
      // What the class takes and what is in (s/send.js; Demo Mode's until the `work` route exists).
      let work =
        typeof (/** @type {StudentPageFull} */ (StudentPage).workOf) === 'function'
          ? /** @type {StudentPageFull} */ (StudentPage).workOf(state)
          : null;
      // The teacher's Mark Up, and later reflections (s/feedback.js; Demo Mode's until the server sends `feedback`).
      let feedback =
        typeof (/** @type {StudentPageFull} */ (StudentPage).feedbackOf) === 'function'
          ? /** @type {StudentPageFull} */ (StudentPage).feedbackOf(state)
          : null;
      // Group work (S12-F1): counts only, Demo Mode's until the server sends `group_work`.
      let groups =
        typeof (/** @type {StudentPageFull} */ (StudentPage).groupOf) === 'function'
          ? /** @type {StudentPageFull} */ (StudentPage).groupOf(state)
          : null;
      let view = StudentView.fromPage(reply, state.page, work, /** @type {any} */ (feedback), groups);
      // Bulletins (s/bulletins.js): only with the build switch on and the server's answer in; else no tab.
      let bulletins =
        typeof (/** @type {StudentPageFull} */ (StudentPage).bulletinsOf) === 'function'
          ? /** @type {StudentPageFull} */ (StudentPage).bulletinsOf(state)
          : null;
      if (bulletins) view.bulletins = bulletins;
      // A quiz's button words, from what this tab has seen of it (s/quiz.js).
      if (typeof (/** @type {StudentPageFull} */ (StudentPage).quizMarks) === 'function')
        /** @type {StudentPageFull} */ (StudentPage).quizMarks(view, state);
      // On pair or group work, whose each row is: You or Your Group (s/row-owner.js).
      if (window.RowOwner) window.RowOwner.mark(view, reply);
      return view;
    } catch (e) {
      return null;
    }
  }

  /**
   * @param {AssignmentsUiState} state
   * @returns {string}
   */
  function renderAssignments(state) {
    let view = viewOf(state);
    let ui = {
      tab: state.tab,
      segment: state.segment,
      pick: state.pick,
      card: state.card,
      logout: state.logout,
      // A quiz answer not yet saved: the Sign Out sheet and the Switch Class question say so (s/quiz.js).
      quizWaiting:
        typeof (/** @type {StudentPageFull} */ (StudentPage).quizWaiting) === 'function'
          ? /** @type {StudentPageFull} */ (StudentPage).quizWaiting()
          : 0,
      classHold: state.classHold || '',
      feedback: state.feedback,
      whole: state.whole,
      compare: state.compare,
      work: state.work,
      workPage: state.workPage,
      marksOff: state.marksOff,
      workPages: state.workPages,
      // A handout open in the page (Handouts and Links; s/handouts.js fetches its pages).
      handout: state.handout,
      handoutPiece: state.handoutPiece,
      handoutPage: state.handoutPage,
      handoutPages: state.handoutPages,
      handoutMenu: state.handoutMenu,
      // A bulletin's file open full size (s/bulletins-view.js), and "2 new" by class in Switch Class.
      bulletinFile: state.bulletinFile,
      bulletinPage: state.bulletinPage,
      classNews:
        typeof (/** @type {StudentPageFull} */ (StudentPage).bulletinNews) === 'function'
          ? /** @type {StudentPageFull} */ (StudentPage).bulletinNews(state)
          : null,
      form: state.form,
      // Settings (the gear) and what it holds: Text Size, and the classes Switch Class lists.
      settings: state.settings,
      textSize: state.textSize,
      classes: state.page ? state.page.classes : null,
      classOn: state.page && state.page.student ? state.page.student.id : '',
      iconCount:
        typeof (/** @type {StudentPageFull} */ (StudentPage).iconCountView) === 'function'
          ? /** @type {StudentPageFull} */ (StudentPage).iconCountView(state)
          : null,
      sending: state.sending,
      noResults: !gradesAreIn(),
      waiting: !view || typeof StudentPageView === 'undefined',
      course: state.page ? { name: state.page.course.name, block: state.page.course.block } : null,
      note: state.demo ? 'This is Demo Mode. Cece and her results are samples.' : '',
    };
    let page =
      typeof StudentPageView !== 'undefined'
        ? StudentPageView.html(/** @type {any} */ (view), /** @type {any} */ (ui))
        : '<p class="sp-lead sp-msg-calm sp-empty" role="status">Opening your page…</p>';
    return (
      page +
      // Unsend Your Work? and Replace Your Photos? over the card (s/send.js).
      (typeof (/** @type {StudentPageFull} */ (StudentPage).sendDialog) === 'function'
        ? /** @type {StudentPageFull} */ (StudentPage).sendDialog(state)
        : '')
    );
  }

  /** @type {StudentPageFull} */ (StudentPage).viewOf = viewOf;

  /* A Sent card's pictures, once this device has them (s/send.js, file-links): put into the cards
     of piece `p` on screen in place, exactly as page-view.js draws them, and nothing else is drawn
     again. true when that is done (or no card of it is on screen); false when a card on screen has
     no place for them, and the page is to be drawn again. */
  /**
   * @param {SvPiece} p
   * @returns {boolean}
   */
  function placeThumbs(p) {
    if (!S || S.screen !== 'assignments' || S.sendAsk || typeof document === 'undefined') return true;
    let cards = p
      ? document.querySelectorAll(
          '#app .sp-piece:not(.sp-piece-handed)[data-piece="' + String(p.id).replace(/["\\]/g, '') + '"]',
        )
      : [];
    if (!cards.length) return true;
    if (p.kind !== 'sent' || p.group || !p.send || !p.send.sent || typeof StudentPageView === 'undefined') return false;
    // html-safe: StudentPageView.thumbsHtml escapes every address and label.
    let html = StudentPageView.thumbsHtml(p.send.sent.thumbs, 'Your page');
    return Array.prototype.every.call(cards, function (card) {
      let old = card.querySelector('.sp-send-thumbs');
      // Where page-view.js's sentBlockHtml puts them: after the title and its tags.
      let after = card.querySelector('.sp-piece-card > .sp-piece-tags') || card.querySelector('.sp-piece-card > h2');
      if (!old && !after) return false;
      // html-safe: thumbsHtml escapes every address and label.
      if (html) (old || after).insertAdjacentHTML(old ? 'beforebegin' : 'afterend', html);
      if (old) old.remove();
      return true;
    });
  }
  /** @type {StudentPageFull} */ (StudentPage).placeThumbs = /** @type {StudentPageFull['placeThumbs']} */ (
    placeThumbs
  );

  /* A card handed in folds into its Handed In card (the board, Dec 4 2026): its height goes from what it was to
     what it is in 260 ms, and nothing else moves. Unsent, it opens out the same way. The height each card had when
     Assignments was last drawn is kept here, so the fold plays when the student comes back from sending. With
     Reduce Motion the card fades up in its new size instead. page-view.css has the transition. */
  /** @type {Record<string, { h: number, handed: boolean }>} */ var drawnAs = {};
  /** @param {Element} root */
  function fold(root) {
    // The list's cards only: a card opened over the list (See or Change It) is not the list.
    let cards = root.querySelectorAll('.sp-split:not(.sp-split-feedback) > .sp-deck > .sp-piece');
    if (!cards.length) return;
    let still =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    /** @type {Record<string, { h: number, handed: boolean }>} */ var now = {};
    Array.prototype.forEach.call(cards, function (/** @type {HTMLElement} */ card) {
      let id = card.getAttribute('data-piece') || '';
      let handed = card.classList.contains('sp-piece-handed');
      let h = card.getBoundingClientRect().height;
      let was = drawnAs[id];
      now[id] = { h: h, handed: handed };
      if (!was || was.handed === handed || !was.h || !h || was.h === h) return;
      if (still) return void (window.MotionSafety && window.MotionSafety.fade(card));
      card.style.height = was.h + 'px';
      card.classList.add('sp-folding');
      void card.offsetHeight;
      card.style.height = h + 'px';
      let done = function () {
        card.classList.remove('sp-folding');
        card.style.height = '';
      };
      card.addEventListener('transitionend', function (/** @type {Event} */ e) {
        if (e.target === card) done();
      });
      setTimeout(done, 400);
    });
    drawnAs = now;
  }

  // The state, as student.js hands it over.
  /** @type {AssignmentsState | null} */ var S = null;

  StudentPage.addScreens({
    file: 'assignments',
    render: { assignments: renderAssignments },
    // Once the page is drawn: on a phone, a card picked from elsewhere is brought into view.
    /**
     * @param {HTMLElement} root
     * @param {StudentPageState} state
     */
    drawn: function (root, state) {
      if (state.screen !== 'assignments' || typeof StudentPageView === 'undefined') return;
      StudentPageView.settle(root);
      fold(root);
    },
    /** @param {AssignmentsState} state */
    share: function (state) {
      S = state;
    },
    test: {
      viewOf: viewOf,
      /** @param {SvPiece} p */
      rowView: function (p) {
        return /** @type {any} */ (StudentPageView).rowView(p);
      },
      /** @param {SvView} v */
      counts: function (v) {
        return StudentPageView.counts(v);
      },
    },
  });
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};

/**
 * The page state student.js hands over (only what this file reads).
 * @typedef {{ screen: string, sendAsk?: object | null }} AssignmentsState
 */
