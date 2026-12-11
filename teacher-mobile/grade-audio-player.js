// @ts-check
/* grade-audio-player.js — the one recording the phone is playing (docs/plans/audio-submissions-plan.md, slice A8).
   The sound itself is AudioPlayer's (shared/audio-player.js: the kept ranges of several files as one timeline,
   speed with the pitch kept, the lock screen's controls through AudioPlayer.mediaSession). This file opens one
   recording for the card on screen, remembers where it is and what is playing, tells the card when that changes,
   lets go of the files when it stops, and stops when the card goes: a swipe to the next student, a tab left, the
   screen closed. It never stops for the screen locking, so a recording plays on with the phone in a pocket.
   One recording plays at a time; opening another stops the first. Nothing here is drawn. */
export const MGradeAudioPlayer = (function () {
  'use strict';

  var M = window.MGradeAudioModel;
  /** @type {any} */ var cur = null; // { key, rec, p, rels, total, time, rate, playing, part, meta }
  /** @type {{ key: string, promise: Promise<any> } | null} */ var pending = null;
  /** @type {Array<() => void>} */ var listeners = [];

  /** @param {string} cid @param {string} aid @param {string} sid */
  function keyOf(cid, aid, sid) {
    return cid + '|' + aid + '|' + sid;
  }

  function emit() {
    listeners.slice().forEach(function (f) {
      f();
    });
  }

  /** Called whenever the time, the part, the speed or playing changes. @param {() => void} fn */
  function onChange(fn) {
    listeners.push(fn);
  }

  /** What the card paints. @param {string} key */
  function stateOf(key) {
    if (!cur || cur.key !== key)
      return { open: false, playing: false, time: 0, rate: cur && cur.rate ? cur.rate : 1, part: -1 };
    return { open: true, playing: cur.playing, time: cur.time, rate: cur.rate, part: cur.part };
  }

  /** Which recording is open, if any. */
  function openKey() {
    return cur ? cur.key : '';
  }

  /** The lock screen's lines for the part playing now: the student and part over the piece (artboard 13). */
  function titles() {
    if (!cur) return;
    cur.p.mediaSession(M.mediaTitles(Math.max(0, cur.part), cur.meta.student, cur.meta.piece));
    nextPartKey();
  }

  /** The lock screen's next button goes to the next part (artboard 13); AudioPlayer's own are play, pause and back 10 s. */
  function nextPartKey() {
    var ms = /** @type {any} */ (navigator).mediaSession;
    if (!ms || !ms.setActionHandler) return;
    try {
      ms.setActionHandler('nexttrack', nextPart);
    } catch (e) {
      /* a device with no next button */
    }
  }

  function nextPart() {
    if (!cur) return;
    var next = cur.rec.parts[cur.part + 1];
    if (next) seekNow(window.RecordingModel.offsetOf(cur.rec.parts, next.id));
  }

  /** @param {number} ms */
  function seekNow(ms) {
    cur.time = M.clamp(ms, 0, cur.total);
    cur.p.seek(cur.time);
    emit();
  }

  /** @param {number} ms */
  function onTime(ms) {
    if (!cur) return;
    cur.time = ms;
    cur.playing = !!cur.p.playing();
    var loc = window.RecordingModel.locate(cur.rec.parts, ms);
    var part = loc ? loc.index : -1;
    if (part !== cur.part) {
      cur.part = part;
      titles();
    }
    emit();
  }

  /** Let go of the files and the player. */
  function release() {
    if (!cur) return;
    var c = cur;
    cur = null;
    try {
      var ms = /** @type {any} */ (navigator).mediaSession;
      if (ms && ms.setActionHandler) ms.setActionHandler('nexttrack', null);
    } catch (e) {
      /* nothing to clear */
    }
    try {
      c.p.pause();
      if (c.p.destroy) c.p.destroy();
    } catch (e) {
      /* already gone */
    }
    c.rels.forEach(function (/** @type {any} */ r) {
      try {
        r.release();
      } catch (e) {
        /* already let go */
      }
    });
    emit();
  }

  /** The player over the opened files, and the state the card reads. @param {string} key @param {any} rec @param {any[]} rels @param {any} meta */
  function start(key, rec, rels, meta) {
    var urls = /** @type {Record<string,string>} */ ({});
    rec.parts.forEach(function (/** @type {any} */ part, /** @type {number} */ i) {
      urls[part.id] = rels[i].url;
    });
    var p = /** @type {any} */ (window).AudioPlayer.create({
      segments: window.RecordingModel.segments(rec.parts),
      urlOf: function (/** @type {any} */ part) {
        return urls[part.id];
      },
    });
    var total = window.RecordingModel.total(rec.parts);
    cur = { key: key, rec: rec, p: p, rels: rels, total: total, time: 0, rate: 1, playing: false, part: 0, meta: meta };
    p.on('time', onTime);
    p.on('part', titles);
    p.on('end', function () {
      if (cur) cur.playing = false;
      emit();
    });
    titles();
    return cur;
  }

  /**
   * Open a recording for playing (or find it open already). `meta`: { student, piece }.
   * @param {string} cid @param {string} aid @param {string} sid @param {any} rec @param {{student:string, piece:string}} meta
   */
  function open(cid, aid, sid, rec, meta) {
    var key = keyOf(cid, aid, sid);
    if (cur && cur.key === key) return Promise.resolve(cur);
    // A second press while the files are still opening waits for the same opening, not a second player.
    if (pending && pending.key === key) return pending.promise;
    release();
    var opening = Promise.all(
      rec.parts.map(function (/** @type {any} */ part) {
        return window.RecordingData.openPart(cid, part);
      }),
    ).then(function (rels) {
      return start(key, rec, rels, meta);
    });
    pending = { key: key, promise: opening };
    var done = function () {
      if (pending && pending.promise === opening) pending = null;
    };
    opening.then(done, done);
    return opening;
  }

  /** @param {() => void} then */
  function ready(then) {
    if (cur) then();
  }

  function play() {
    ready(function () {
      cur.p.play();
      cur.playing = true;
      emit();
    });
  }

  function pause() {
    ready(function () {
      cur.p.pause();
      cur.playing = false;
      emit();
    });
  }

  /** @param {number} ms */
  function seek(ms) {
    ready(function () {
      seekNow(ms);
    });
  }

  /** @param {number} ms */
  function skip(ms) {
    ready(function () {
      seek(cur.time + ms);
    });
  }

  function cycleSpeed() {
    ready(function () {
      cur.rate = M.nextSpeed(cur.rate);
      cur.p.rate(cur.rate);
      emit();
    });
  }

  /** Play from `w.from` to `w.to`, then go back to where it was (AudioPlayer.preview). @param {{from:number,to:number}} w */
  function hear(w) {
    ready(function () {
      cur.p.preview(w.from, w.to);
      cur.playing = true;
      emit();
    });
  }

  return {
    keyOf: keyOf,
    onChange: onChange,
    stateOf: stateOf,
    openKey: openKey,
    open: open,
    play: play,
    pause: pause,
    seek: seek,
    skip: skip,
    cycleSpeed: cycleSpeed,
    hear: hear,
    stop: release,
  };
})();

window.MGradeAudioPlayer = MGradeAudioPlayer; // bridge until the classic files that read it import it
