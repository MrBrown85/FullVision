// @ts-check
/* grade-audio-player.js — the one recording the phone is playing (docs/plans/audio-submissions-plan.md, slice A8).
   The sound itself is AudioPlayer's (shared/audio-player.js: the kept ranges of several files as one timeline,
   speed with the pitch kept, the lock screen's controls through AudioPlayer.mediaSession). This file opens one
   recording for the card on screen, remembers where it is and what is playing, tells the card when that changes,
   lets go of the files when it stops, and stops when the card goes: a swipe to the next student, a tab left, the
   screen closed. It never stops for the screen locking, so a recording plays on with the phone in a pocket.
   One recording plays at a time; opening another stops the first. Nothing here is drawn. */
/** One opened sound file: its address and how to let it go. */
interface GaRel {
  url: string;
  release: () => void;
}

/** The recording open on the phone: its player and where it is (a card paints from stateOf). */
interface GaCurrent {
  key: string;
  rec: Recording;
  p: AudioPlayerApi;
  rels: GaRel[];
  total: number;
  time: number;
  rate: number;
  playing: boolean;
  part: number;
  meta: { student: string; piece: string };
}

export const MGradeAudioPlayer = (function () {
  'use strict';

  var M = window.MGradeAudioModel;
  var cur: GaCurrent | null = null;
  var pending: { key: string; promise: Promise<GaCurrent> } | null = null;
  var listeners: Array<() => void> = [];

  function keyOf(cid: string, aid: string, sid: string) {
    return cid + '|' + aid + '|' + sid;
  }

  function emit() {
    listeners.slice().forEach(function (f) {
      f();
    });
  }

  /** Called whenever the time, the part, the speed or playing changes.*/
  function onChange(fn: () => void) {
    listeners.push(fn);
  }

  /** What the card paints.*/
  function stateOf(key: string) {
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
    var ms = (navigator as any).mediaSession;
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

  function seekNow(ms: number) {
    cur!.time = M.clamp(ms, 0, cur!.total);
    cur!.p.seek(cur!.time);
    emit();
  }

  function onTime(ms: number) {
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
      var ms = (navigator as any).mediaSession;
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
    c.rels.forEach(function (r) {
      try {
        r.release();
      } catch (e) {
        /* already let go */
      }
    });
    emit();
  }

  /**
   * The player over the opened files, and the state the card reads.
   **/
  function start(key: string, rec: Recording, rels: GaRel[], meta: { student: string; piece: string }) {
    var urls = {} as Record<string, string>;
    rec.parts.forEach(function (part, i) {
      urls[part.id] = rels[i].url;
    });
    var p = window.AudioPlayer.create({
      segments: window.RecordingModel.segments(rec.parts),
      urlOf: function (part) {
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
   **/
  function open(cid: string, aid: string, sid: string, rec: Recording, meta: { student: string; piece: string }) {
    var key = keyOf(cid, aid, sid);
    if (cur && cur.key === key) return Promise.resolve(cur);
    // A second press while the files are still opening waits for the same opening, not a second player.
    if (pending && pending.key === key) return pending.promise;
    release();
    var opening = Promise.all(
      rec.parts.map(function (part) {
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

  function ready(then: () => void) {
    if (cur) then();
  }

  function play() {
    ready(function () {
      cur!.p.play();
      cur!.playing = true;
      emit();
    });
  }

  function pause() {
    ready(function () {
      cur!.p.pause();
      cur!.playing = false;
      emit();
    });
  }

  function seek(ms: number) {
    ready(function () {
      seekNow(ms);
    });
  }

  function skip(ms: number) {
    ready(function () {
      seek(cur!.time + ms);
    });
  }

  function cycleSpeed() {
    ready(function () {
      cur!.rate = M.nextSpeed(cur!.rate);
      cur!.p.rate(cur!.rate);
      emit();
    });
  }

  /** Play from `w.from` to `w.to`, then go back to where it was (AudioPlayer.preview).*/
  function hear(w: { from: number; to: number }) {
    ready(function () {
      cur!.p.preview(w.from, w.to);
      cur!.playing = true;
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
