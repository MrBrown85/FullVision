// @ts-check
/* assign-audio-events.js — the clicks and keys of the recording controls on the Assignments page (slice A6).
   One listener on the document, for the buttons that carry an aa* data-action (assign-audio.js draws them),
   so a redrawn row needs no wiring. Nothing happens with the 'recordings' flag off: no control is drawn. */
(function () {
  'use strict';
  var W = /** @type {any} */ (window);

  var KEYS = [
    ['Space', 'Play or Pause'],
    ['← →', '5 Seconds Back or On'],
    ['Home End', 'Start or End'],
  ];

  /** @param {any} el @returns {{ cid:string, aid:string, sid:string }} */
  function idsOf(el) {
    var d = (el.closest('[data-aa-row]') || el).dataset;
    return { cid: d.cid, aid: d.aid, sid: d.sid };
  }

  /** The grader on this student's work, the page's own way (Open in Grader, N Also Sent). @param {string} aid @param {string} sid */
  function toGrader(aid, sid) {
    W.AssignAudioPlay.stop();
    W.AssignGraderQueue._openGraderOnWork(aid, sid);
  }

  /** The keys, in a small card under the "?". @param {any} btn */
  function toggleKeys(btn) {
    var row = btn.closest('[data-aa-row]');
    var old = row.querySelector('.aa-keys');
    btn.setAttribute('aria-expanded', String(!old));
    if (old) return old.remove();
    var card = document.createElement('div');
    card.className = 'aa-keys';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Keyboard Keys');
    // html-safe: fixed words
    card.innerHTML = KEYS.map(function (k) {
      return '<div class="aa-key"><kbd>' + k[0] + '</kbd><span>' + k[1] + '</span></div>';
    }).join('');
    row.appendChild(card);
  }

  /** @type {Record<string, (el: any) => void>} */
  var ACTIONS = {
    aaPlay: function (el) {
      var i = idsOf(el);
      W.AssignAudioPlay.toggle(i.cid, i.aid, i.sid);
    },
    aaRate: function () {
      W.AssignAudioPlay.nextRate();
    },
    aaPart: function (el) {
      var i = idsOf(el);
      W.AssignAudioPlay.goToPart(i.cid, i.aid, i.sid, Number(el.dataset.part));
    },
    aaOpen: function (el) {
      toGrader(idsOf(el).aid, idsOf(el).sid);
    },
    aaAlso: function (el) {
      toGrader(idsOf(el).aid, idsOf(el).sid);
    },
    aaKeys: toggleKeys,
    aaListenAll: function (el) {
      W.AssignAudioPlay.listenAll(el.dataset.cid, el.dataset.aid);
    },
    aaBarPlay: function () {
      W.AssignAudioPlay.toggleAll();
    },
    aaBarNext: function () {
      W.AssignAudioPlay.step(1);
    },
    aaBarClose: function () {
      W.AssignAudioPlay.closeAll();
    },
  };

  /** @param {MouseEvent} e */
  function onClick(e) {
    var t = /** @type {any} */ (e.target);
    var wave = t && t.closest && t.closest('.aa-wave');
    if (wave) {
      var r = wave.getBoundingClientRect();
      var i = idsOf(wave);
      var total = Number(wave.dataset.total);
      if (r.width > 0) W.AssignAudioPlay.seekTo(i.cid, i.aid, i.sid, ((e.clientX - r.left) / r.width) * total);
      return;
    }
    var el = t && t.closest && t.closest('[data-action^="aa"]');
    if (!el || !ACTIONS[el.dataset.action]) return;
    ACTIONS[el.dataset.action](el);
  }

  /** The waveform is a slider: arrows move 5 seconds, Home and End go to the ends, Space plays. @param {KeyboardEvent} e */
  function onKey(e) {
    var t = /** @type {any} */ (e.target);
    if (!t || !t.classList || !t.classList.contains('aa-wave')) return;
    var i = idsOf(t);
    var now = W.AssignAudioPlay.stateOf(i.cid, i.aid, i.sid).at;
    var to = /** @type {Record<string, number>} */ ({
      ArrowLeft: now - 5000,
      ArrowRight: now + 5000,
      Home: 0,
      End: Number(t.dataset.total),
    })[e.key];
    if (e.key === ' ') {
      e.preventDefault();
      W.AssignAudioPlay.toggle(i.cid, i.aid, i.sid);
    } else if (to !== undefined) {
      e.preventDefault();
      W.AssignAudioPlay.seekTo(i.cid, i.aid, i.sid, to);
    }
  }

  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
