// @ts-check
/* rec-transcript.js — Check With a Transcript on the student's Your Recording
   (docs/plans/audio-submissions-plan.md, slice A10; artboards 35, 36, 37).

   The student presses Check With a Transcript; the words are written out on
   this device (shared/transcribe.js through s/rec-transcript-run.js) and shown
   by part. Nothing leaves the device unless the student presses Send With My
   Recording, and nothing is stored: the transcript lives on the recording's
   screen state (R.tr) for this visit, and is gone when the student leaves Your
   Recording, signs out or sends.

   The hooks other files call (each one guards on this global):
     RecTranscript.homeHtml(R)   the button on Your Recording
     RecTranscript.chip(R)       the status chip's words, or '' for the usual
     RecTranscript.sendOpts(R)   what RecData.send gets: { transcript } or {}
     RecTranscript.clear(R)      after a send
     RecTranscript.leave()       the student leaves Your Recording
   The screen is S.screen 'rec-tr', registered here, so s/rec.js is unchanged. */
window.RecTranscript = (function () {
  'use strict';
  var X = window.RecTranscriptModel;
  var V = window.RecTranscriptView;
  var Run = window.RecTranscriptRun;
  var RETRY = ['download', 'failed', 'space', 'not-available'];
  /** @type {any} */ var S = null;
  /** @type {any} */ var root = null;
  var timer = 0;

  /** @returns {any} */
  function engine() {
    return /** @type {any} */ (window).Transcriber;
  }

  function on() {
    var w = /** @type {any} */ (window);
    return !!(w.BuildFlags && w.BuildFlags.on('recordings') && engine() && engine().supported());
  }

  /** The transcript made for the parts as they are now, or null. @param {any} R */
  function mine(R) {
    return R && R.tr && R.rec && R.tr.sig === X.signature(R.rec.parts) ? R.tr : null;
  }

  /** The button on Your Recording. @param {any} R */
  function homeHtml(R) {
    if (!on() || !R.rec.parts.length || (R.uploads || []).length) return '';
    return V.startButton(!!mine(R));
  }

  /** @param {any} R */
  function chip(R) {
    var tr = mine(R);
    return tr && tr.send ? 'Saved · Transcript Goes With It' : '';
  }

  /** @param {any} R */
  function sendOpts(R) {
    var tr = mine(R);
    return tr && tr.send ? { transcript: tr.transcript } : {};
  }

  /** @param {any} R */
  function clear(R) {
    if (R) {
      R.tr = null;
      R.trv = null;
    }
  }

  function stopTick() {
    clearInterval(timer);
    timer = 0;
  }

  /** The lit line, from where the recording is playing. */
  function tick() {
    var R = S && S.rec;
    var tr = mine(R);
    if (!S || S.screen !== 'rec-tr' || !R || !tr || !root) return stopTick();
    var P = window.RecPlay;
    var playing = P.playingKey() === 'all';
    var ms = P.time();
    var flat = X.sections(R.rec, tr.transcript, window.RecordingModel).reduce(
      (/** @type {any[]} */ all, /** @type {any} */ s) => all.concat(s.lines),
      [],
    );
    V.lit(root, ms > 0 || playing ? X.litIndex(flat, ms) : -1, playing);
  }

  function startTick() {
    if (!timer) timer = setInterval(tick, 150);
    tick();
  }

  /** Back to Your Recording. @param {any} R */
  function backToRecording(R) {
    stopTick();
    S.screen = 'rec';
    R.step = 'home';
    window.RecStudent.paint('.sp-trh-btn');
  }

  /** @param {any} R */
  function showMade(R) {
    S.screen = 'rec-tr';
    R.trv = { phase: 'made' };
    window.RecStudent.paint('#sp-rec-title');
    startTick();
  }

  /** The run's state changed: the progress rows move without a redraw. @param {any} R @param {any} v */
  function moved(R, v) {
    if (R.trv !== v || !root || S.screen !== 'rec-tr') return;
    V.update(root, v, v.parts, R.title);
  }

  /** @param {any} R @param {any} v @param {any} err */
  function failedRun(R, v, err) {
    if (R.trv !== v || S.rec !== R) return;
    if (err && err.code === 'cancelled') return mine(R) ? showMade(R) : backToRecording(R);
    v.phase = 'failed';
    v.err = (err && err.message) || engine().message('failed');
    v.again = RETRY.indexOf(err && err.code) >= 0;
    if (S.screen === 'rec-tr') window.RecStudent.paint('#sp-rec-title');
  }

  /** Writes the transcript out, from the making screen. @param {any} R @param {string} lang */
  function start(R, lang) {
    window.RecPlay.stop();
    stopTick();
    var prev = mine(R);
    var parts = Run.partsFor(R);
    var heard = parts.filter(/** @param {any} p */ p => p.blob || p.url);
    /** @type {any} */
    var v = {
      phase: 'making',
      parts: heard,
      warm: false,
      fetched: false,
      downloading: false,
      index: 1,
      count: heard.length,
    };
    R.trv = v;
    S.screen = 'rec-tr';
    window.RecStudent.paint('#sp-rec-title');
    if (!heard.length) return failedRun(R, v, Object.assign(new Error(engine().message('audio')), { code: 'audio' }));
    Promise.resolve(engine().ready()).then(function (/** @type {boolean} */ w) {
      v.warm = w;
      moved(R, v);
    });
    var sig = X.signature(R.rec.parts);
    Run.go(heard, lang, function (/** @type {any} */ p) {
      Object.assign(v, X.fold(v, p));
      moved(R, v);
    }).then(
      function (/** @type {any} */ t) {
        if (R.trv !== v || S.rec !== R) return;
        R.tr = { transcript: t, lang: lang, sig: sig, send: !!(prev && prev.send) };
        showMade(R);
      },
      (/** @type {any} */ err) => failedRun(R, v, err),
    );
  }

  /** The default language: the class's own. */
  function classLang() {
    var c = S && S.page && S.page.course;
    return X.langFor(c && c.name);
  }

  /** A press on a line: play from there; the line already lit and playing is paused. @param {any} R @param {Element} el */
  function lineTap(R, el) {
    var at = Number(el.getAttribute('data-at')) || 0;
    var M = window.RecordingModel;
    var src = () => ({ segments: M.segments(R.rec.parts), urlOf: (/** @type {any} */ p) => R.urls[p.id] });
    if (el.classList.contains('is-lit') && window.RecPlay.playingKey() === 'all') {
      return window.RecPlay.toggle('all', src);
    }
    window.RecPlay.playFrom('all', src, at);
  }

  /** @param {string} act @param {Element} el */
  function click(act, el) {
    var R = S && S.rec;
    if (act.indexOf('rec-tr-') !== 0 || !R) return;
    /** @type {Record<string, () => any>} */
    var T = {
      'rec-tr-start': () => start(R, (R.tr && R.tr.lang) || classLang()),
      'rec-tr-open': () => (mine(R) ? showMade(R) : start(R, classLang())),
      'rec-tr-cancel': () => engine().cancel(),
      'rec-tr-back': () => backToRecording(R),
      'rec-tr-send': () => {
        var tr = mine(R);
        if (!tr) return;
        tr.send = !tr.send;
        window.RecStudent.paint('#sp-trs-sw');
      },
      'rec-tr-line': () => lineTap(R, el),
    };
    if (T[act]) T[act]();
  }

  /** The language menu changed: write it out again in that language. @param {any} el */
  function change(el) {
    var R = S && S.rec;
    if (!R || !el || !el.dataset || el.dataset.trs !== 'lang') return;
    if (mine(R) && mine(R).lang === el.value) return;
    start(R, el.value);
  }

  /** The screen. @param {any} state */
  function render(state) {
    var R = state.rec;
    var v = R && R.trv;
    var body = '';
    if (R && R.rec && v && v.phase === 'making') body = V.making(v, v.parts, R.title);
    else if (R && R.rec && v && v.phase === 'failed') body = V.failed(v.err, !!v.again);
    else if (R && R.rec && mine(R)) body = V.transcript(R, mine(R));
    else body = window.RecUi.nav({ back: 'rec-tr-back', title: 'Transcript' });
    return '<main class="sp-main sp-rec"><div class="sp-rec-tr">' + body + '</div></main>';
  }

  /** After a draw: the lit line goes back on. */
  function drawn() {
    if (S && S.screen === 'rec-tr') startTick();
  }

  /** The student leaves Your Recording: a run stops and the ticking with it. */
  function leave() {
    stopTick();
    var R = S && S.rec;
    if (R && R.trv && R.trv.phase === 'making') {
      R.trv = null;
      Run.cancel();
    }
  }

  StudentPage.addScreens({
    file: 'rec-transcript',
    render: { 'rec-tr': render },
    click: click,
    change: change,
    drawn: drawn,
    share: function (/** @type {any} */ state, /** @type {any} */ el) {
      if (S && state !== S) {
        leave();
        Run.forget();
      }
      S = state;
      root = el;
    },
  });

  return { homeHtml: homeHtml, chip: chip, sendOpts: sendOpts, clear: clear, leave: leave, on: on };
})();
