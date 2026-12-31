// @ts-check
import type { RecScreen } from './rec.ts';
import type { RecLive } from './rec-flow.ts';
/* rec-safety.js — the recorder's side of the safety copy (docs/plans/audio-submissions-plan.md, "A take is saved to
   the server as it is recorded"; docs/decisions/2026-12-01-unsent-pieces-kept-24-hours.md). Behind the `recordings`
   flag, through TakeSync (s/take-sync.js) only; nothing here is ever shown.

   - Recording: each take is a TakeSync take, and its id ends the take's key on the device ('fvrec:<student>:<piece>:
     <take id>'), so a take found again on the device is the same take on the server. The recorder hands over each
     3-second piece once it is on the device (AudioRecorder's onPiece); they go to TakeSync joined in batches of about
     10 seconds, in order. push() never throws and never waits: a failed, slow or refused upload changes nothing the
     student sees or hears.
   - The page hidden or closing (visibilitychange, pagehide): what is batched goes now, and TakeSync.closing sends it
     with keepalive.
   - Keep, Record Again, Restart Part and Cancel tell TakeSync (kept, dropped).
   - Recovery (restore): with no take kept on the device by AudioRecorder, a take's unsent pieces on the device
     (TakeSync.device) and the server's unbroken run are joined: the device's own run wins where it starts from piece 0
     and the server has another take or none; the server fills what the device lacks for the same take; a server
     that answers nothing, fails or is slow leaves the device's run alone. A take going on another device right now
     (elsewhere) is not offered from the server.
   - Sign-in: TakeSync is told who is signed in, and carry() runs once per sign-in (a class switched to within the
     same session is the same student and wipes nothing). Sign-out: a recording going stops, its last pieces go to
     TakeSync, which stops sending (signedOut); unsent pieces stay on the device for that student for 24 hours. Any
     older than 24 hours are wiped then, and when the page first draws. */
export const RecSafety = (function () {
  'use strict';
  const BATCH_MS = 9000; // three of the recorder's 3-second pieces
  const BATCH_BYTES = 60000; // a piece stays well under 64 KB
  const ASK_MS = 5000; // a server slower than this is not waited for
  const DAY_MS = 24 * 60 * 60 * 1000;
  let open: RecLive[] = [];
  const who = { student: '', turn: 0, swept: false };

  /** TakeSync, when the flag is on and it is there.*/
  function T(): TakeSyncApi | null {
    const w = window;
    return w.RecStudent && w.RecStudent.on() && w.TakeSync ? w.TakeSync : null;
  }

  /** Runs a call to TakeSync so nothing it does can reach the recorder.*/
  function calm<R>(fn: () => R): R | undefined {
    try {
      return fn();
    } catch (e) {
      return undefined;
    }
  }

  /**
   * The device key's start for this student and piece.
   **/
  function prefixOf(student: string, aid: string) {
    return 'fvrec:' + student + ':' + aid + ':';
  }

  /** A take as TakeSync knows it, from a device key: { id, aid, student, mime } or null.*/
  function takeOfKey(key: string) {
    const m = /^fvrec:([^:]*):(.*):([^:]+)$/.exec(String(key || ''));
    return m ? ({ id: m[3], aid: m[2], student: m[1], mime: '' } as TakeSyncTake) : null;
  }

  /**
   * A new take begins: its TakeSync take, and its id for the device key ('' without TakeSync).
   **/
  function begin(R: RecScreen, live: RecLive) {
    const t = T();
    const A = window.AudioRecorder;
    live.batch = { blobs: [], bytes: 0 };
    live.sentMs = 0;
    live.seq = 0;
    live.sync = t ? calm(() => t!.begin(R.aid, { mime: (A && A.support().mime) || '' })) : null;
    if (!live.sync) return '';
    open.push(live);
    return live.sync.id;
  }

  /** What is batched goes to TakeSync as one piece.*/
  function send(live: RecLive) {
    const b = live.batch;
    if (!live.sync || live.gone || !b || !b.blobs.length) return;
    const blob = new Blob(b.blobs, { type: b.blobs[0].type || live.sync.mime });
    const ms = Math.max(0, (b.ms || 0) - live.sentMs!);
    live.sentMs = b.ms || live.sentMs;
    live.batch = { blobs: [], bytes: 0 };
    const t = T();
    if (t) calm(() => t!.push(live.sync!, live.seq!++, blob, ms));
  }

  /**
   * The recorder's piece, on the device: batched, and sent once about 10 seconds are.
   **/
  function piece(live: RecLive, blob: Blob, ms: number) {
    if (!live.sync || live.gone) return;
    let b = live.batch!;
    if (b.blobs.length && b.bytes + blob.size > BATCH_BYTES) send(live);
    b = live.batch!;
    b.blobs.push(blob);
    b.bytes += blob.size;
    b.ms = ms;
    if (ms - live.sentMs! >= BATCH_MS) send(live);
  }

  /** The take stopped (Stop, a call, sign-out): its last pieces go, and TakeSync tries now.*/
  function end(live: RecLive) {
    send(live);
    open = open.filter(l => l !== live);
    const t = T();
    if (t && live.sync && !live.gone) calm(() => t!.flush(live.sync!));
  }

  /** The page is hidden or closing: what is batched goes now, with keepalive. */
  function hidden() {
    const t = T();
    if (!t) return;
    open.forEach(function (live) {
      send(live);
      if (live.sync && !live.gone) calm(() => t!.closing(live.sync!));
    });
  }

  /** Cancel, or the microphone never opened: the take is thrown away.*/
  function cancel(live: RecLive) {
    const t = T();
    open = open.filter(l => l !== live);
    if (!live || !live.sync || live.gone) return;
    live.gone = true;
    if (t) calm(() => t!.dropped(live.sync!));
  }

  /**
   * A take of the device given up (Record Again, Restart Part) or kept as a part.
   **/
  function release(key: string, kept: boolean) {
    const t = T();
    const take = takeOfKey(key);
    if (!t || !take) return;
    const id = take.id;
    open.forEach(function (l) {
      if (l.sync && l.sync.id === id) l.gone = true;
    });
    open = open.filter(l => !l.gone);
    calm(() => (kept ? t!.kept(take!) : t!.dropped(take!)));
  }

  /**
   * Resolves with what `p` gives, or `none` when it fails or takes longer than ASK_MS.
   **/
  function inTime<V, N>(p: Promise<V>, none: N) {
    return new Promise<V | N>(function (resolve) {
      const timer = setTimeout(() => resolve(none), ASK_MS);
      p.then(
        v => {
          clearTimeout(timer);
          resolve(v);
        },
        () => {
          clearTimeout(timer);
          resolve(none);
        },
      );
    });
  }

  return {
    BATCH_MS: BATCH_MS,
    ASK_MS: ASK_MS,
    DAY_MS: DAY_MS,
    T: T,
    calm: calm,
    who: who,
    prefixOf: prefixOf,
    takeOfKey: takeOfKey,
    begin: begin,
    piece: piece,
    send: send,
    end: end,
    hidden: hidden,
    cancel: cancel,
    release: release,
    inTime: inTime,
    open: () => open,
  };
})();

window.RecSafety = RecSafety; // bridge until the classic files that read it import it

window.addEventListener('pagehide', () => window.RecSafety.hidden());
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') window.RecSafety.hidden();
});
