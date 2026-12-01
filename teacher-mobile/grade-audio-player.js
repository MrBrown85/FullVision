// @ts-check
/* grade-audio-player.js — the one recording the phone is playing (docs/plans/audio-submissions-plan.md, slice A8).
   The sound itself is AudioPlayer's (shared/audio-player.js: the kept ranges of several files as one timeline,
   speed with the pitch kept, the lock screen's controls through AudioPlayer.mediaSession). This file opens one
   recording for the card on screen, remembers where it is and what is playing, tells the card when that changes,
   lets go of the files when it stops, and stops when the card goes: a swipe to the next student, a tab left, the
   screen closed. It never stops for the screen locking, so a recording plays on with the phone in a pocket.
   One recording plays at a time; opening another stops the first. Nothing here is drawn. */
window.MGradeAudioPlayer = (function () {
  'use strict';

  var M = window.MGradeAudioModel;
  var AP = /** @type {any} */ (window).AudioPlayer;
  /** @type {any} */ var cur = null; // { key, rec, p, rels, total, time, rate, playing, part, hearTo, meta }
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

  /** The lock screen's lines for the part playing now. */
  function titles() {
    if (!cur || !AP || !AP.mediaSession) return;
    var t = M.mediaTitles(Math.max(0, cur.part), cur.meta.student, cur.meta.piece);
    AP.mediaSession.set(cur.p, t);
  }

  /** @param {number} ms */
  function onTime(ms) {
    if (!cur) return;
    cur.time = ms;
    if (cur.hearTo != null && ms >= cur.hearTo) {
      cur.hearTo = null;
      cur.p.pause();
    }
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

  /**
   * Open a recording for playing (or find it open already). `meta`: { student, piece }.
   * @param {string} cid @param {string} aid @param {string} sid @param {any} rec @param {{student:string, piece:string}} meta
   */
  function open(cid, aid, sid, rec, meta) {
    var key = keyOf(cid, aid, sid);
    if (cur && cur.key === key) return Promise.resolve(cur);
    release();
    var token = {};
    var opening = Promise.all(
      rec.parts.map(function (/** @type {any} */ part) {
        return window.RecordingData.openPart(cid, part);
      }),
    ).then(function (rels) {
      var urls = /** @type {Record<string,string>} */ ({});
      rec.parts.forEach(function (/** @type {any} */ part, /** @type {number} */ i) {
        urls[part.id] = rels[i].url;
      });
      var p = AP.create({
        segments: window.RecordingModel.segments(rec.parts),
        urlOf: function (/** @type {any} */ part) {
          return urls[part.id];
        },
      });
      cur = {
        key: key,
        rec: rec,
        p: p,
        rels: rels,
        token: token,
        total: window.RecordingModel.total(rec.parts),
        time: 0,
        rate: 1,
        playing: false,
        part: 0,
        hearTo: null,
        meta: meta,
      };
      p.on('time', onTime);
      p.on('part', function () {
        titles();
      });
      p.on('end', function () {
        if (cur) cur.playing = false;
        emit();
      });
      titles();
      return cur;
    });
    return opening;
  }

  /** @param {() => void} then */
  function ready(then) {
    if (cur) then();
  }

  function play() {
    ready(function () {
      cur.hearTo = null;
      cur.p.play();
      cur.playing = true;
      emit();
    });
  }

  function pause() {
    ready(function () {
      cur.hearTo = null;
      cur.p.pause();
      cur.playing = false;
      emit();
    });
  }

  /** @param {number} ms */
  function seek(ms) {
    ready(function () {
      cur.time = M.clamp(ms, 0, cur.total);
      cur.p.seek(cur.time);
      emit();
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

  /** Play from `w.from` and stop at `w.to`. @param {{from:number,to:number}} w */
  function hear(w) {
    ready(function () {
      cur.hearTo = w.to;
      cur.time = w.from;
      cur.p.seek(w.from);
      cur.p.play();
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
