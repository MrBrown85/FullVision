// @ts-check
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
   - Keep, Record It Again, Start This Part Over and Cancel tell TakeSync (kept, dropped).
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
  var BATCH_MS = 9000; // three of the recorder's 3-second pieces
  var BATCH_BYTES = 60000; // a piece stays well under 64 KB
  var ASK_MS = 5000; // a server slower than this is not waited for
  var DAY_MS = 24 * 60 * 60 * 1000;
  /** @type {any[]} takes recording or stopped on this page whose last pieces may still be batched */
  var open = [];
  var who = { student: '', turn: 0, swept: false };

  /** TakeSync, when the flag is on and it is there. @returns {any} */
  function T() {
    var w = /** @type {any} */ (window);
    return w.RecStudent && w.RecStudent.on() && w.TakeSync ? w.TakeSync : null;
  }

  /** Runs a call to TakeSync so nothing it does can reach the recorder. @param {() => any} fn */
  function calm(fn) {
    try {
      return fn();
    } catch (e) {
      return undefined;
    }
  }

  /** The device key's start for this student and piece. @param {string} student @param {string} aid */
  function prefixOf(student, aid) {
    return 'fvrec:' + student + ':' + aid + ':';
  }

  /** A take as TakeSync knows it, from a device key: { id, aid, student, mime } or null. @param {string} key */
  function takeOfKey(key) {
    var m = /^fvrec:([^:]*):(.*):([^:]+)$/.exec(String(key || ''));
    return m ? { id: m[3], aid: m[2], student: m[1], mime: '' } : null;
  }

  /** A new take begins: its TakeSync take, and its id for the device key ('' without TakeSync). @param {any} R @param {any} live */
  function begin(R, live) {
    var t = T();
    var A = /** @type {any} */ (window).AudioRecorder;
    live.batch = { blobs: [], bytes: 0 };
    live.sentMs = 0;
    live.seq = 0;
    live.sync = t ? calm(() => t.begin(R.aid, { mime: (A && A.support().mime) || '' })) : null;
    if (!live.sync) return '';
    open.push(live);
    return live.sync.id;
  }

  /** What is batched goes to TakeSync as one piece. @param {any} live */
  function send(live) {
    var b = live.batch;
    if (!live.sync || live.gone || !b || !b.blobs.length) return;
    var blob = new Blob(b.blobs, { type: b.blobs[0].type || live.sync.mime });
    var ms = Math.max(0, (b.ms || 0) - live.sentMs);
    live.sentMs = b.ms || live.sentMs;
    live.batch = { blobs: [], bytes: 0 };
    var t = T();
    if (t) calm(() => t.push(live.sync, live.seq++, blob, ms));
  }

  /** The recorder's piece, on the device: batched, and sent once about 10 seconds are. @param {any} live @param {Blob} blob @param {number} ms */
  function piece(live, blob, ms) {
    if (!live.sync || live.gone) return;
    var b = live.batch;
    if (b.blobs.length && b.bytes + blob.size > BATCH_BYTES) send(live);
    b = live.batch;
    b.blobs.push(blob);
    b.bytes += blob.size;
    b.ms = ms;
    if (ms - live.sentMs >= BATCH_MS) send(live);
  }

  /** The take stopped (Stop, a call, sign-out): its last pieces go, and TakeSync tries now. @param {any} live */
  function end(live) {
    send(live);
    open = open.filter(l => l !== live);
    var t = T();
    if (t && live.sync && !live.gone) calm(() => t.flush(live.sync));
  }

  /** The page is hidden or closing: what is batched goes now, with keepalive. */
  function hidden() {
    var t = T();
    if (!t) return;
    open.forEach(function (live) {
      send(live);
      if (live.sync && !live.gone) calm(() => t.closing(live.sync));
    });
  }

  /** Cancel, or the microphone never opened: the take is thrown away. @param {any} live */
  function cancel(live) {
    var t = T();
    open = open.filter(l => l !== live);
    if (!live || !live.sync || live.gone) return;
    live.gone = true;
    if (t) calm(() => t.dropped(live.sync));
  }

  /** A take of the device given up (Record It Again, Start This Part Over) or kept as a part. @param {string} key @param {boolean} kept */
  function release(key, kept) {
    var t = T();
    var take = takeOfKey(key);
    if (!t || !take) return;
    var id = take.id;
    open.forEach(function (l) {
      if (l.sync && l.sync.id === id) l.gone = true;
    });
    open = open.filter(l => !l.gone);
    calm(() => (kept ? t.kept(take) : t.dropped(take)));
  }

  /** Resolves with what `p` gives, or `none` when it fails or takes longer than ASK_MS. @param {Promise<any>} p @param {any} none */
  function inTime(p, none) {
    return new Promise(function (resolve) {
      var timer = setTimeout(() => resolve(none), ASK_MS);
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
