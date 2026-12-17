// @ts-check
/* rec-revise.js — Returned for Revision on the student's page (artboard 22; docs/plans/audio-submissions-plan.md,
   slice A4), behind the build flag `recordings`. Opened from the card on Assignments (RecCard, rc-revise).

   Each part shows its comments. Record It Again opens the recording screens (s/rec.js, slice A2) on that part, and
   the take takes its place; leaving them comes back here. Edit opens Edit a Part (RecEdit, slice A3) once that
   exists. Send Again sends the recording as it stands and goes back to Assignments, where the card says
   Sent. A partner's part is theirs to redo. */
export const RecRevise = (function () {
  'use strict';
  /** @type {any} */ var S = null;

  const on = window.RecUi.on;

  /** Opens the screen on a piece returned for revision. @param {string} aid */
  function open(aid) {
    if (!S || !on()) return;
    var view = /** @type {StudentPageFull} */ (StudentPage).viewOf
      ? /** @type {StudentPageFull} */ (StudentPage).viewOf(S)
      : null;
    var piece = view && view.work.filter((/** @type {any} */ x) => x.id === aid)[0];
    Promise.all([window.RecData.load(aid), window.RecData.urls(aid), window.RecData.feedback(aid)]).then(
      function (/** @type {any[]} */ got) {
        var rec = got[0];
        var by = (rec.revise && rec.revise.sendBy) || (piece && piece.revision && piece.revision.reviseBy) || '';
        var s = window.RecCardModel.split(got[2].comments);
        window.RecPlay.stop();
        S.rcr = {
          aid: aid,
          title: (piece && piece.title) || rec.title || 'Your Recording',
          rec: rec,
          urls: got[1],
          criteria: got[2].criteria || [],
          comments: s.comments,
          sendBy: by,
          now: Date.now(),
          zone: window.RecCard.zone(),
          msg: '',
        };
        S.screen = 'rec-revise';
        StudentPage.paint('#sp-rcr-title');
        if (window.scrollTo) window.scrollTo(0, 0);
      },
    );
  }

  /** Back to Assignments, and the card is read again. */
  function leave() {
    window.RecPlay.stop();
    S.rcr = null;
    S.screen = 'assignments';
    window.RecCard.refresh();
    StudentPage.paint('.sp-segment-on');
  }

  /** Send Again. @param {any} H */
  function send(H) {
    window.RecPlay.stop();
    if (window.RecordingModel.uploading(H.rec.parts)) {
      H.msg = window.RecWords.say({ code: 'uploading' });
      return StudentPage.paint('#sp-rcr-title');
    }
    window.RecData.send(H.aid, {}).then(leave, function (/** @type {any} */ err) {
      H.msg = window.RecWords.say(err, 'It did not send. Check your connection and try again.');
      StudentPage.paint('#sp-rcr-title');
    });
  }

  /** Record It Again on a part, in the recording screens. @param {any} H @param {string} id */
  function again(H, id) {
    window.RecStudent.enter(H.aid, 'revise', function (/** @type {any} */ R) {
      window.RecFlow.begin(S, Object.assign(R, { replacing: id }), false);
    });
  }

  /** Edit a Part, in A3's screens. @param {any} H @param {string} id */
  function edit(H, id) {
    var E = /** @type {any} */ (window).RecEdit;
    if (!E) return;
    window.RecStudent.enter(H.aid, 'revise', function (/** @type {any} */ R) {
      R.step = 'home';
      R.sheet = id;
      E.open({ aid: H.aid, partId: id });
    });
  }

  /** @param {string} key */
  function play(key) {
    var H = S.rcr;
    var part = H.rec.parts.filter((/** @type {any} */ x) => 'part:' + x.id === key)[0];
    if (part) window.RecPlay.toggle(key, () => window.RecPlay.oneSource(part, H.urls));
  }

  /** @param {string} act @param {Element} el */
  function click(act, el) {
    var H = S && S.screen === 'rec-revise' && S.rcr;
    if (!H || act.indexOf('rcr-') !== 0) return;
    var part = el.getAttribute('data-part') || '';
    if (act === 'rcr-back') return leave();
    if (act === 'rcr-send') return send(H);
    if (act === 'rcr-again') return again(H, part);
    if (act === 'rcr-edit') return edit(H, part);
    if (act === 'rcr-play') return play(el.getAttribute('data-key') || '');
  }

  // Leaving the recording screens that Record It Again opened comes back here, not to Assignments.
  var RS = /** @type {any} */ (window).RecStudent;
  var baseExit = RS && RS.exit;
  if (baseExit) {
    RS.exit = function (/** @type {boolean} */ list) {
      var R = S && S.rec;
      var aid = R && R.from === 'revise' && on() ? R.aid : '';
      baseExit(list);
      if (aid) {
        window.RecCard.refresh();
        open(aid);
      }
    };
  }

  StudentPage.addScreens({
    file: 'rec-revise',
    render: { 'rec-revise': (/** @type {any} */ state) => (state.rcr ? window.RecReviseView.html(state.rcr) : '') },
    click: click,
    drawn: function (/** @type {Element} */ root, /** @type {any} */ state) {
      if (state.screen === 'rec-revise') window.RecPlay.apply(root);
    },
    share: function (/** @type {any} */ state) {
      if (S && state !== S) window.RecPlay.stop();
      S = state;
    },
  });

  return { open: open };
})();

window.RecRevise = RecRevise; // bridge until the classic files that read it import it
