// @ts-check
/* The line on a quiz piece's card on Assignments, a button that opens the
   quiz's results (teacher/quiz-results.js): "12 Answered · Confirm Levels".

   It is the teacher's only way from a card to the answers, so it has to
   draw on a page that opens straight on Assignments. Signed in, a page has
   not heard whether the class's server keeps quizzes until something asks
   (QuizData.probe), and for a time only the Quiz card on the assessment
   form asked: the line stayed off every card until a quiz had been opened
   to edit (Dec 4, 2026; Demo Mode asks nothing, so every test passed). The
   line now asks for itself and draws in place when the answer is yes.

   Each card then reads its own quiz, and its tries when it has one, a few
   at a time. Nothing here works out a grade: the words come from
   QuizResults.model and GraderWork.quizConfirmPlan. Text reaches the HTML
   only through esc. Dark until the quizzes build switch is on. */
(function () {
  'use strict';

  const G = /** @type {any} */ (globalThis);
  /** @type {Record<string, boolean>} */
  const _asked = {}; // cid|aid → this page has asked the server for the quiz and its tries
  /** @type {Record<string, boolean>} */
  const _waiting = {}; // cid|aid → this card's line waits to hear whether the class's server keeps quizzes
  /** @type {{ cid: string, a: any }[]} */
  const _reads = []; // card lines' reads that have not started
  let _reading = 0;
  const READS_AT_ONCE = 4;

  function _on() {
    return !!G.BuildFlags && G.BuildFlags.on('quizzes');
  }

  /* A card line's place before there is anything to say. */
  /** @param {string} aid */
  function _quizSlotHtml(aid) {
    return '<span data-quiz-line="' + esc(aid) + '" hidden></span>';
  }

  /** Draw a card's line again, where its card is still on the page. @param {string} cid @param {any} a */
  function _fill(cid, a) {
    const slot = document.querySelector('[data-quiz-line="' + CSS.escape(a.id) + '"]');
    if (slot) slot.outerHTML = quizLineHtml(cid, a) || _quizSlotHtml(a.id);
  }

  /**
   * Ask the class's server whether it keeps quizzes, and draw the card's
   * line when it does. QuizData.probe sends one ask for a class however many
   * cards wait on it. A no, or no answer, leaves the place empty; the next
   * time the card is drawn it asks again.
   * @param {string} cid @param {any} a
   */
  function _askThenFill(cid, a) {
    const wait = cid + '|' + a.id;
    if (_waiting[wait]) return;
    _waiting[wait] = true;
    Promise.resolve(G.QuizData.probe(cid))
      .then(null, function () {
        return false;
      })
      .then(function (/** @type {boolean} */ ok) {
        delete _waiting[wait];
        if (ok && G.QuizData.offered(cid)) _fill(cid, a);
      });
  }

  /** One card's read: its quiz, then its tries when it has one. @param {string} cid @param {any} a */
  function _readCard(cid, a) {
    return Promise.resolve(G.QuizData.load(cid, a.id))
      .then(function (/** @type {any} */ reply) {
        return reply && reply.quiz ? G.QuizTries.load(cid, a.id) : null;
      })
      .then(function () {
        _fill(cid, a);
        if (G.QuizCardGrade) G.QuizCardGrade.refresh(cid, a);
      });
  }

  /* A class's cards each read their own quiz. A few at a time, in the order
     the cards were drawn, so a long list does not send every read at once. */
  function _pump() {
    while (_reading < READS_AT_ONCE && _reads.length) {
      const next = /** @type {{ cid: string, a: any }} */ (_reads.shift());
      _reading++;
      Promise.resolve()
        .then(function () {
          return _readCard(next.cid, next.a);
        })
        .then(null, function () {})
        .then(function () {
          _reading--;
          _pump();
        });
    }
  }

  /**
   * The line on a quiz piece's card, a button that opens its results:
   * "12 Answered · Confirm Levels". '' with the switch off and on a Draft. On
   * a piece that is not a quiz, and (signed in) until the piece's quiz has
   * been read, an empty place: the first ask reads the quiz, then its tries
   * when there is one, and draws the line in place.
   * @param {string} cid @param {any} a
   */
  function quizLineHtml(cid, a) {
    if (!_on() || !a || a.isDraft || !G.QuizData || !G.QuizResults) return '';
    if (!G.QuizData.offered(cid)) {
      // Only a signed-in class whose Student Page is on has a server to ask; any other holds no place.
      if (!G.QuizData.onServer || !G.QuizData.onServer(cid)) return '';
      _askThenFill(cid, a);
      return _quizSlotHtml(a.id);
    }
    const m = G.QuizResults.model(cid, a.id);
    if (!m) {
      const ask = cid + '|' + a.id;
      if (!_asked[ask]) {
        _asked[ask] = true;
        _reads.push({ cid: cid, a: a });
        _pump();
      }
      return _quizSlotHtml(a.id);
    }
    // On the card, a grade whose suggestion moved reads Changed, apart from what Confirm still has to confirm.
    const sp = G.QuizCardGrade && G.QuizCardGrade.on() ? G.QuizCardUpdate.quizPlan(m) : null;
    const plan = sp ? sp.confirm : G.GraderWork.quizConfirmPlan(cid, a.id, G.QuizResults.confirmRows(m));
    let text = m.sent ? m.sent + ' Answered' : 'No Answers Yet';
    if (plan.cells.length) text += m.points ? ' · Confirm Scores' : ' · Confirm Levels';
    else if (sp && sp.changed.length) text += ' · ' + sp.changed.length + ' Changed';
    if (!plan.cells.length && m.toAssess) text += ' · ' + m.toAssess + ' to Assess';
    return (
      '<button type="button" class="quiz-card-line" data-quiz-line="' +
      esc(a.id) +
      '" data-action="openQuizResults" data-aid="' +
      esc(a.id) +
      '" data-cid="' +
      esc(cid) +
      (sp && !plan.cells.length && sp.changed.length ? '" data-changed="1' : '') +
      '">' +
      esc(text) +
      '</button>'
    );
  }

  G.QuizCardLine = { html: quizLineHtml, fill: _fill };
})();
