// @ts-check
/* rec-transcript.js — Check With a Transcript on the student's Your Recording
   (docs/plans/audio-submissions-plan.md, slice A10; artboards 35, 36, 37).

   The student presses Check With a Transcript; the words are written out on
   this device (shared/transcribe.js through s/rec-transcript-run.js) and shown
   by part. Nothing leaves the device unless the student presses Send With My
   Recording, and nothing is stored on disk. A run keeps going when the student
   leaves its screen (Colin, Dec 4 2026: "Yes, keep going"): Back, another
   screen of the recording flow, the Assignments tab, even leaving the
   recording altogether do not cancel it; only Cancel does. The run and its
   result are kept by piece for this visit (`kept`), so Your Recording shows
   "Writing Out Your Transcript…" with its progress, then "Transcript Ready"
   (tap to open) and never pulls the student back to the transcript screen. The
   result is gone when the student signs out or sends.

   The hooks other files call (each one guards on this global):
     RecTranscript.homeHtml(R)   the button on Your Recording
     RecTranscript.chip(R)       the status chip's words, or '' for the usual
     RecTranscript.sendOpts(R)   what RecData.send gets: { transcript } or {}
     RecTranscript.clear(R)      after a send
     RecTranscript.leave()       the student leaves the transcript screen: only the ticking stops
     RecTranscript.restore(R)    a recording screen opens: its piece's run and result come back
   The screen is S.screen 'rec-tr', registered here, so s/rec.js is unchanged. */
export const RecTranscript = (function () {
  'use strict';
  let X = window.RecTranscriptModel;
  let V = window.RecTranscriptView;
  let Run = window.RecTranscriptRun;
  let RETRY = ['download', 'failed', 'space', 'not-available'];
  /** @type {any} */ var S = null;
  /** @type {any} */ var root = null;
  let timer = 0;
  /** @type {Record<string, any>} piece id -> { v: the run's state, tr: the result, unseen: finished while the student was elsewhere } */
  let kept = {};

  /** @param {string} aid */
  function slot(aid) {
    return kept[aid] || (kept[aid] = {});
  }

  /** The recording screen's state, when it is this piece's. @param {string} aid */
  function cur(aid) {
    return S && S.rec && S.rec.aid === aid ? S.rec : null;
  }

  /** A recording screen opens: what this piece has kept this visit comes back. @param {any} R */
  function restore(R) {
    let k = R && kept[R.aid];
    if (!k) return;
    R.tr = k.tr || null;
    R.trv = k.v || null;
  }

  /** @returns {any} */
  function engine() {
    return /** @type {any} */ (window).Transcriber;
  }

  function on() {
    let w = /** @type {any} */ (window);
    return !!(w.BuildFlags && w.BuildFlags.on('recordings') && engine() && engine().supported());
  }

  /** The transcript made for the parts as they are now, or null. @param {any} R */
  function mine(R) {
    return R && R.tr && R.rec && R.tr.sig === X.signature(R.rec.parts) ? R.tr : null;
  }

  /** The status chip and the button on Your Recording, as one box that is changed in place when a run moves. @param {any} R */
  function inner(R) {
    let v = R.trv;
    let running = !!(v && v.phase === 'making');
    let k = kept[R.aid] || {};
    let chipHtml = running
      ? V.statusChip('making', v)
      : v && v.phase === 'failed' && v.away
        ? V.statusChip('failed', v)
        : k.unseen && mine(R)
          ? V.statusChip('ready', v)
          : '';
    return chipHtml + (running ? '' : V.startButton(!!mine(R)));
  }

  /** The button on Your Recording. @param {any} R */
  function homeHtml(R) {
    if (!on() || !R.rec.parts.length || (R.uploads || []).length) return '';
    // A recording screen just opened for this piece: what it kept this visit comes back.
    if (R.tr === undefined && R.trv === undefined) restore(R);
    return '<div class="sp-trh" data-trh>' + inner(R) + '</div>';
  }

  /** Draws the status and button again, in place, when the student is on Your Recording. @param {any} R */
  function refreshHome(R) {
    if (!R || !S || S.rec !== R || S.screen !== 'rec' || !root) return;
    let box = root.querySelector('[data-trh]');
    // html-safe: this file's own view markup; the words in it go through esc
    if (box) box.innerHTML = inner(R);
  }

  /** @param {any} R */
  function chip(R) {
    let tr = mine(R);
    return tr && tr.send ? 'Saved · Transcript Goes With It' : '';
  }

  /** @param {any} R */
  function sendOpts(R) {
    let tr = mine(R);
    return tr && tr.send ? { transcript: tr.transcript } : {};
  }

  /** @param {any} R */
  function clear(R) {
    if (R) {
      R.tr = null;
      R.trv = null;
      delete kept[R.aid];
    }
  }

  function stopTick() {
    clearInterval(timer);
    timer = 0;
  }

  /** The lit line, from where the recording is playing. */
  function tick() {
    let R = S && S.rec;
    let tr = mine(R);
    if (!S || S.screen !== 'rec-tr' || !R || !tr || !root) return stopTick();
    let P = window.RecPlay;
    let playing = P.playingKey() === 'all';
    let ms = P.time();
    let flat = X.sections(R.rec, tr.transcript, window.RecordingModel).reduce(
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

  /** Your Transcript, drawn: only from the transcript screen itself, or a press on its chip. @param {any} R */
  function showMade(R) {
    S.screen = 'rec-tr';
    R.trv = { phase: 'made' };
    slot(R.aid).v = R.trv;
    slot(R.aid).unseen = false;
    window.RecStudent.paint('#sp-rec-title');
    startTick();
  }

  /** The run's state changed: the progress rows (or the chip) move without a redraw. @param {string} aid @param {any} v */
  function moved(aid, v) {
    let R = cur(aid);
    if (!R || R.trv !== v || !root) return;
    if (S.screen === 'rec-tr') V.update(root, v, v.parts, R.title);
    else if (S.screen === 'rec') V.chipUpdate(root, v);
  }

  /** A run ended with words: they are kept for the piece. On its screen they are shown; elsewhere the chip says they are ready. @param {string} aid @param {any} v @param {any} t @param {string} lang @param {string} sig @param {any} prev */
  function finished(aid, v, t, lang, sig, prev) {
    let k = slot(aid);
    if (k.v !== v) return;
    k.tr = { transcript: t, lang: lang, sig: sig, send: !!(prev && prev.send) };
    k.v = { phase: 'made' };
    let R = cur(aid);
    let here = !!R && R.trv === v && S.screen === 'rec-tr';
    if (R) {
      R.tr = k.tr;
      R.trv = k.v;
    }
    if (here) return showMade(/** @type {any} */ (R));
    k.unseen = true;
    refreshHome(R);
  }

  /** @param {string} aid @param {any} v @param {any} err */
  function failedRun(aid, v, err) {
    let k = slot(aid);
    if (k.v !== v) return;
    let R = cur(aid);
    let here = !!R && R.trv === v && S.screen === 'rec-tr';
    if (err && err.code === 'cancelled') {
      k.v = null;
      if (R) R.trv = null;
      if (here && R) return mine(R) ? showMade(R) : backToRecording(R);
      return refreshHome(R);
    }
    v.phase = 'failed';
    v.err = (err && err.message) || engine().message('failed');
    v.again = RETRY.indexOf(err && err.code) >= 0;
    v.away = !here;
    if (here) window.RecStudent.paint('#sp-rec-title');
    else refreshHome(R);
  }

  /** Writes the transcript out, from the making screen. @param {any} R @param {string} lang */
  function start(R, lang) {
    window.RecPlay.stop();
    stopTick();
    let aid = R.aid;
    let prev = mine(R);
    let parts = Run.partsFor(R);
    let heard = parts.filter(/** @param {any} p */ p => p.blob || p.url);
    /** @type {any} */
    let v = {
      phase: 'making',
      parts: heard,
      warm: false,
      fetched: false,
      downloading: false,
      index: 1,
      count: heard.length,
    };
    R.trv = v;
    slot(aid).v = v;
    slot(aid).unseen = false;
    S.screen = 'rec-tr';
    window.RecStudent.paint('#sp-rec-title');
    if (!heard.length) return failedRun(aid, v, Object.assign(new Error(engine().message('audio')), { code: 'audio' }));
    Promise.resolve(engine().ready()).then(function (/** @type {boolean} */ w) {
      v.warm = w;
      moved(aid, v);
    });
    let sig = X.signature(R.rec.parts);
    Run.go(heard, lang, function (/** @type {any} */ p) {
      Object.assign(v, X.fold(v, p));
      moved(aid, v);
    }).then(
      (/** @type {any} */ t) => finished(aid, v, t, lang, sig, prev),
      (/** @type {any} */ err) => failedRun(aid, v, err),
    );
  }

  /** The default language: the class's own. */
  function classLang() {
    let c = S && S.page && S.page.course;
    return X.langFor(c && c.name);
  }

  /** A press on a line: play from there; the line already lit and playing is paused. @param {any} R @param {Element} el */
  function lineTap(R, el) {
    let at = Number(el.getAttribute('data-at')) || 0;
    let M = window.RecordingModel;
    let src = () => ({ segments: M.segments(R.rec.parts), urlOf: (/** @type {any} */ p) => R.urls[p.id] });
    if (el.classList.contains('is-lit') && window.RecPlay.playingKey() === 'all') {
      return window.RecPlay.toggle('all', src);
    }
    window.RecPlay.playFrom('all', src, at);
  }

  /** @param {string} act @param {Element} el */
  function click(act, el) {
    let R = S && S.rec;
    if (act.indexOf('rec-tr-') !== 0 || !R) return;
    /** @type {Record<string, () => any>} */
    let T = {
      'rec-tr-start': () => start(R, (R.tr && R.tr.lang) || classLang()),
      'rec-tr-open': () => {
        if (R.trv && R.trv.phase === 'making') {
          S.screen = 'rec-tr';
          return window.RecStudent.paint('#sp-rec-title');
        }
        return mine(R) ? showMade(R) : start(R, classLang());
      },
      'rec-tr-cancel': () => engine().cancel(),
      'rec-tr-back': () => backToRecording(R),
      'rec-tr-send': () => {
        let tr = mine(R);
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
    let R = S && S.rec;
    if (!R || !el || !el.dataset || el.dataset.trs !== 'lang') return;
    if (mine(R) && mine(R).lang === el.value) return;
    start(R, el.value);
  }

  /** The screen. @param {any} state */
  function render(state) {
    let R = state.rec;
    let v = R && R.trv;
    let body = '';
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

  /** The student leaves the transcript screen: the ticking stops. A run in progress does not (Colin, Dec 4 2026: "Yes, keep going"). */
  function leave() {
    stopTick();
  }

  StudentPage.addScreens({
    file: 'rec-transcript',
    render: { 'rec-tr': render },
    click: click,
    change: change,
    drawn: drawn,
    share: function (/** @type {any} */ state, /** @type {any} */ el) {
      if (S && state !== S) {
        // A different student, or a sign-out: a run in progress stops and nothing is kept.
        leave();
        if (Object.keys(kept).some(id => kept[id].v && kept[id].v.phase === 'making')) Run.cancel();
        kept = {};
        Run.forget();
      }
      S = state;
      root = el;
    },
  });

  return { homeHtml: homeHtml, chip: chip, sendOpts: sendOpts, clear: clear, leave: leave, restore: restore, on: on };
})();

window.RecTranscript = RecTranscript; // bridge until the classic files that read it import it
