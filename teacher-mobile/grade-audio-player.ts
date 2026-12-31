// @ts-check
/* grade-audio-player.js — the one recording the phone is playing (docs/plans/audio-submissions-plan.md, slice A8).
   The sound itself is the door's player (data-api/recordingPlayer.ts: the kept ranges of several files as one
   timeline, speed with the pitch kept, the lock screen's controls, each file fetched when it is needed). This file
   opens one recording for the card on screen, remembers where it is and what is playing, tells the card when that
   changes, and stops when the card goes: a swipe to the next student, a tab left, the screen closed. It never stops
   for the screen locking, so a recording plays on with the phone in a pocket.
   One recording plays at a time; opening another stops the first. Nothing here is drawn. */
import type { Cell } from '../data-api/marks.ts';
import { openPlayer, type RecordingPlayer } from '../data-api/recordingPlayer.ts';
import { RecordingModel } from '../shared/recording-model.ts';
import type { GaRec } from './grade-audio-model.ts';

/** The recording open on the phone: its player and where it is (a card paints from stateOf). */
interface GaCurrent {
  key: string;
  rec: GaRec;
  p: RecordingPlayer;
  total: number;
  time: number;
  rate: number;
  playing: boolean;
  part: number;
  meta: { student: string; piece: string };
}

export const MGradeAudioPlayer = (function () {
  'use strict';

  const M = window.MGradeAudioModel;
  let cur: GaCurrent | null = null;
  const listeners: Array<() => void> = [];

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
    cur.p.onLockScreen(M.mediaTitles(Math.max(0, cur.part), cur.meta.student, cur.meta.piece));
    nextPartKey();
  }

  /** The lock screen's next button goes to the next part (artboard 13); AudioPlayer's own are play, pause and back 10 s. */
  function nextPartKey() {
    const ms = navigator.mediaSession;
    if (!ms || !ms.setActionHandler) return;
    try {
      ms.setActionHandler('nexttrack', nextPart);
    } catch (e) {
      /* a device with no next button */
    }
  }

  function nextPart() {
    if (!cur) return;
    const next = cur.rec.parts[cur.part + 1];
    if (next) seekNow(RecordingModel.offsetOf(cur.rec.parts, next.id));
  }

  function seekNow(ms: number) {
    cur!.time = M.clamp(ms, 0, cur!.total);
    cur!.p.seek(cur!.time);
    emit();
  }

  function onTime(ms: number) {
    if (!cur) return;
    cur.time = ms;
    cur.playing = cur.p.isPlaying();
    const loc = RecordingModel.locate(cur.rec.parts, ms);
    const part = loc ? loc.index : -1;
    if (part !== cur.part) {
      cur.part = part;
      titles();
    }
    emit();
  }

  /** Let go of the player and its files. */
  function release() {
    if (!cur) return;
    const c = cur;
    cur = null;
    try {
      const ms = navigator.mediaSession;
      if (ms && ms.setActionHandler) ms.setActionHandler('nexttrack', null);
    } catch (e) {
      /* nothing to clear */
    }
    c.p.close();
    emit();
  }

  /** Its sound didn't come: still again, at the start if none of it was heard. The next press asks for it again. */
  function failed() {
    if (cur && cur.time > 0) {
      cur.playing = false;
      emit();
    } else release();
  }

  /**
   * Open a recording for playing (or find it open already). `meta`: { student, piece }. Null when it is gone.
   **/
  function open(cell: Cell, rec: GaRec, meta: { student: string; piece: string }) {
    const key = keyOf(cell.classId, cell.assessmentId, cell.studentId);
    if (cur && cur.key === key) return cur;
    release();
    const p = openPlayer(cell, false, {
      onTime: onTime,
      onEnd: function () {
        if (cur) cur.playing = false;
        emit();
      },
      onFail: failed,
    });
    if (!p) return null;
    const total = RecordingModel.total(rec.parts);
    cur = { key: key, rec: rec, p: p, total: total, time: 0, rate: 1, playing: false, part: 0, meta: meta };
    titles();
    return cur;
  }

  /** What a press does, with a recording open. */
  function act(does: (c: GaCurrent) => void) {
    if (!cur) return;
    does(cur);
    emit();
  }
  const play = () =>
    act(c => {
      c.p.play();
      c.playing = true;
    });
  const pause = () =>
    act(c => {
      c.p.pause();
      c.playing = false;
    });
  const seek = (ms: number) => act(() => seekNow(ms));
  const skip = (ms: number) => act(c => seekNow(c.time + ms));
  const cycleSpeed = () =>
    act(c => {
      c.rate = M.nextSpeed(c.rate);
      c.p.listen({ speed: c.rate, skipsSilence: false, hasBoost: false });
    });

  /** Play from `w.from` to `w.to`, then go back to where it was. */
  const hear = (w: { from: number; to: number }) =>
    act(c => {
      c.p.preview(w.from, w.to);
      c.playing = true;
    });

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
