// @ts-check
/* rec-card.js — the recording's card on Assignments, and what feeds the tab's badge
   (docs/plans/audio-submissions-plan.md, slice A4), behind the build flag `recordings`. With it off
   RecCard.html answers '' and RecCard.news answers 0, so the page is exactly as it was.

   s/page-view.js asks `RecCard.html(piece)` where a card draws its send, sent or revision block, and
   `RecCard.news()` for the Assignments badge. The data is RecData (s/rec-data.js): `list` says which pieces
   take a recording, `load` gives each one's parts. They are read once and again after the student comes back
   from the recording screens or changes something here. No notifications: this shows only in the page.
   Presses: rc-open (Keep Going, Open Your Recording), rc-play, rc-unsend, rc-send (Send What I Have),
   rc-revise (s/rec-revise.js), rc-listen and rc-moment (s/rec-feedback.js). */
export const RecCard = (function () {
  'use strict';
  /** @type {any} */ var S = null;
  /** @type {{ rows: any[] | null, recs: Record<string, any>, busy: boolean, msg: Record<string, string>, gen: number }} */
  var store = { rows: null, recs: {}, busy: false, msg: {}, gen: 0 };
  var stale = false;
  /** @type {Record<string, string>} */
  var dues = {}; // each piece's due day, kept for Your Recording's "Was due" line
  /** @type {Record<string, string>} */
  var dues = {}; // each piece's due day, kept for Your Recording's "Was due" line

  function on() {
    var w = /** @type {any} */ (window);
    return !!(w.BuildFlags && w.BuildFlags.on('recordings') && w.RecData && w.RecordingModel && w.RecCardModel);
  }

  /** The class's zone, from the page it opened. */
  function zone() {
    var l = S && S.page && S.page.learning;
    return (l && l.timezone) || 'America/Vancouver';
  }

  /** The selector of what has the focus on the Assignments list: its title, or a button of a piece. */
  function focusedSel() {
    var el = typeof document !== 'undefined' ? document.activeElement : null;
    if (el && el.getAttribute && el.getAttribute('data-act')) {
      var piece = el.getAttribute('data-piece');
      var q = function (/** @type {string} */ v) {
        return String(v).replace(/["\\]/g, '');
      };
      return (
        '[data-act="' + q(el.getAttribute('data-act') || '') + '"]' + (piece ? '[data-piece="' + q(piece) + '"]' : '')
      );
    }
    return el && el.classList && el.classList.contains('sp-page-title') ? '.sp-page-title' : '';
  }

  /** The page again with what came back, the focus left where it was (as s/send.js and s/feedback.js do):
      an answer that lands after the page is up must not take a keyboard student's place. */
  function repaint() {
    if (!S || S.screen !== 'assignments' || S.sendAsk) return;
    var go = () => {
      if (!S || S.screen !== 'assignments' || S.sendAsk) return;
      var sel = focusedSel();
      // Drawn again on whatever tab is showing (the badge is in the bar): the page stays where it was scrolled to.
      var y = window.scrollY || 0;
      StudentPage.paint('');
      if (y && window.scrollTo) window.scrollTo(0, y);
      var back = sel ? document.querySelector('#app ' + sel) : null;
      if (back && /** @type {any} */ (back).focus) /** @type {any} */ (back).focus({ preventScroll: true });
    };
    if (!StudentPage.later(go)) go();
  }

  /** Reads which pieces take a recording and each one's parts, once; draws when they are in. */
  function warm() {
    if (!on() || store.rows || store.busy) return;
    store.busy = true;
    var done = function () {
      store.busy = false;
      store.gen += 1;
      if (!store.rows) store.rows = [];
      repaint();
    };
    window.RecData.list()
      .then(function (/** @type {any[]} */ rows) {
        store.rows = rows || [];
        var takes = store.rows.filter(r => r.settings && r.settings.takesRecording);
        return Promise.all(
          takes.map(r =>
            window.RecData.load(r.assessmentId).then(
              (/** @type {any} */ rec) => {
                store.recs[r.assessmentId] = rec;
              },
              () => {},
            ),
          ),
        );
      })
      .then(done, done);
  }

  /** Reads everything again; what is drawn stays until the new answer is in. */
  function refresh() {
    store.rows = null;
    warm();
  }

  /** @param {any} p */
  function ctxOf(p) {
    return { p: p, rec: store.recs[p.id], now: Date.now(), zone: zone(), msg: store.msg[p.id] || '' };
  }

  /** The block a card draws for a piece that takes a recording, or '' (other pieces, the flag off, nothing started). @param {any} p */
  function html(p) {
    if (!on() || !p) return '';
    warm();
    if (p.dueDate) dues[p.id] = p.dueDate;
    var rec = store.recs[p.id];
    if (!rec) return '';
    var X = window.RecCardModel;
    var row = (store.rows || []).filter(r => r.assessmentId === p.id)[0];
    var st = X.stateOf(rec, row && row.summary ? row.summary.newFromPartner : 0);
    var V = /** @type {any} */ (window.RecCardView);
    return V[st] ? '<div class="sp-rc" data-rc="' + st + '">' + V[st](ctxOf(p)) + '</div>' : '';
  }

  /** What a partner added that the student has not opened: the Assignments badge. */
  function news() {
    if (!on()) return 0;
    warm();
    return (store.rows || []).reduce(function (n, r) {
      var s = r.summary;
      return n + (s && s.status === 'draft' ? Number(s.newFromPartner) || 0 : 0);
    }, 0);
  }

  /** @param {string} aid @param {string} text */
  function say(aid, text) {
    store.msg[aid] = text;
    repaint();
  }

  /** Asks the data module to change something, then reads again. @param {string} aid @param {() => Promise<any>} act @param {string} failed */
  function change(aid, act, failed) {
    store.msg[aid] = '';
    window.RecPlay.stop();
    return act().then(
      function () {
        refresh();
      },
      function (/** @type {any} */ err) {
        say(aid, window.RecWords.say(err, failed));
      },
    );
  }

  /** Plays a part or all of a recording, from the card. @param {string} aid @param {string} key */
  function play(aid, key) {
    var rec = store.recs[aid];
    if (!rec) return;
    window.RecData.urls(aid).then(function (/** @type {Record<string,string>} */ urls) {
      window.RecPlay.toggle(key, function () {
        var M = window.RecordingModel;
        if (key.indexOf('all:') === 0)
          return { segments: M.segments(M.ready(rec.parts)), urlOf: (/** @type {any} */ p) => urls[p.id] };
        var part = rec.parts.filter((/** @type {any} */ x) => 'part:' + x.id === key)[0];
        return window.RecPlay.oneSource(part, urls);
      });
    });
  }

  /** A press on a card. @param {string} act @param {Element} el */
  function click(act, el) {
    if (act.indexOf('rc-') !== 0 || !S || S.screen !== 'assignments') return;
    var aid = el.getAttribute('data-piece') || (el.closest('[data-piece]') || el).getAttribute('data-piece') || '';
    var key = el.getAttribute('data-key') || '';
    if (act === 'rc-play') return play(aid, key);
    if (act === 'rc-open') return window.RecStudent.enter(aid, 'list');
    if (act === 'rc-unsend')
      return change(aid, () => window.RecData.unsend(aid), 'It did not unsend. Check your connection and try again.');
    if (act === 'rc-send' && store.recs[aid] && window.RecordingModel.uploading(store.recs[aid].parts))
      return say(aid, window.RecWords.say({ code: 'uploading' }));
    if (act === 'rc-send')
      return change(aid, () => window.RecData.send(aid, {}), 'It did not send. Check your connection and try again.');
    if (act === 'rc-revise' && window.RecRevise) return window.RecRevise.open(aid);
  }

  StudentPage.addScreens({
    file: 'rec-card',
    render: {},
    click: click,
    drawn: function (/** @type {Element} */ root, /** @type {any} */ state) {
      if (!on()) return;
      if (state.screen === 'rec') stale = true;
      else if (state.screen === 'assignments' && stale) {
        stale = false;
        refresh();
      }
      if (state.screen === 'assignments') window.RecPlay.apply(root);
    },
    share: function (/** @type {any} */ state) {
      if (S && state !== S) {
        store.rows = null;
        store.recs = {};
        store.msg = {};
        stale = false;
      }
      S = state;
    },
  });

  return {
    html: html,
    news: news,
    refresh: refresh,
    warm: warm,
    repaint: repaint,
    play: play,
    store: store,
    zone: zone,
    say: say,
    dueOf: (/** @type {string} */ aid) => dues[aid] || '',
    gen: function () {
      return store.gen;
    },
  };
})();

window.RecCard = RecCard; // bridge until the classic files that read it import it
