// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-flow.js — what happens between the screens of recording on the student
   page: start, stop, cancel, listen back and keep, and a recording that was
   cut short. Pure plumbing between s/rec.js (the screens), shared/audio-recorder.js
   (the microphone) and s/rec-data.js (where parts are kept).

   Each take is kept on the device under a key of its own until its part is up,
   so starting another one never clears one still going up, and a take a phone
   call or a reload cut short is found again by key. A kept take's blob is held
   in memory too, so a failed upload can be tried again.

   Behind the same flag, each take is also a safety copy on the server as it is
   recorded (s/rec-safety.js, s/rec-recover.js): the take's key ends with its
   TakeSync id, and a take neither the device nor this page holds is brought
   back from there onto the same Recording Stopped screen. */
export type RecTake = {
  pending?: false;
  /** Set on a saved take kept as it is (keepSaved): the trim is not applied to it. */
  trimOff?: boolean;
  blob: Blob;
  mime: string;
  ms: number;
  peaks: number[];
  url: string;
  key: string;
  ready: Promise<void>;
  lead?: number;
  tail?: number;
};

/** A take that was just stopped and is still being saved (Listen Back shows its length until the file is ready). */
export type RecPending = { pending: true; ms: number };

/** The script card's settings while recording (RecScript.fresh). */
export interface RecScriptState {
  on: boolean;
  size: number;
  auto: boolean;
  speed: string;
}

/** A recording going on, from Record Here until it is stopped or cancelled. */
export interface RecLive {
  key: string;
  handle: (AudioRecHandle & { go?: () => void }) | null;
  state: 'starting' | 'ready' | 'recording' | 'paused';
  quiet: boolean;
  hist: number[];
  timer: number;
  lines: string[] | null;
  script: RecScriptState;
  /** Get Ready's count (3, 2, 1) and its timer. */
  count?: number;
  countTimer?: number;
  heard?: boolean;
  lv?: number;
  quietAsk?: boolean;
  fresh?: boolean;
  limitSaid?: Record<string, boolean>;
  /** The safety copy (s/rec-safety.ts): this take's TakeSync take, its unsent batch and what was sent. */
  sync?: TakeSyncTake | null;
  batch?: { blobs: Blob[]; bytes: number; ms?: number };
  sentMs?: number;
  seq?: number;
  gone?: boolean;
}

/** A take going up as a part (or a file being read), with its progress. */
export interface RecUpload {
  id: string;
  n: number;
  progress: number;
  /** Null while a chosen file is still being read (s/rec-file.ts). */
  take: RecTake | null;
  replaces: string | null;
  failed: boolean;
  what: string;
  partId?: string;
  squeeze?: { stage: string; ctl: AbortController | null };
}

import type { StudentPageState } from './student.ts';
export const RecFlow = (function () {
  'use strict';
  var seq = 0;
  function A() {
    return window.AudioRecorder;
  }
  /** The safety copy (s/rec-safety.js), when it is there.*/
  function Safe() {
    return window.RecSafety || null;
  }
  function prefix(S: StudentPageState, R: { aid: string }) {
    return 'fvrec:' + S.page!.student.id + ':' + R.aid + ':';
  }

  function clear(live: RecLive) {
    if (!live) return;
    clearInterval(live.timer);
    if (window.RecReady) window.RecReady.stop(live);
    window.RecScript.stop();
  }

  /**
   * A saved take from the device, ready to listen to or keep.
   **/

  function takeFrom(saved: { blob: Blob; mime: string; ms: number }, key: string) {
    var take: RecTake = {
      blob: saved.blob,
      mime: saved.mime,
      ms: saved.ms,
      peaks: [] as number[],
      // The player is told which file this is, so a device that cannot play Opus can decode it (AudioPlayer.remember).
      url: window.AudioPlayer.remember(URL.createObjectURL(saved.blob), saved.blob),
      key: key,
      ready: null!,
    };
    take.ready = window.AudioPeaks.fromBlob(saved.blob, 240).then(
      function (p) {
        take.peaks = p.peaks || [];
        take.lead = p.lead || 0;
        take.tail = p.tail || 0;
        if (p.ms) take.ms = p.ms;
      },
      function () {
        /* shown without bars */
      },
    );
    return take;
  }

  /**
   * What a call or a crash left, as the "Recording Stopped" screen.
   **/
  function toStopped(S: StudentPageState, R: RecScreen, key: string) {
    return A()
      .recover(key)
      .then(function (saved) {
        if (!saved) return false;
        R.saved = takeFrom(saved, key);
        R.step = 'stopped';
        window.RecStudent.paint('#sp-rec-title');
        return true;
      });
  }

  /**
   * The first key this student's recording left on the device that no upload is using, or ''.
   **/
  function leftOver(S: StudentPageState, R: Pick<RecScreen, 'aid' | 'uploads'>) {
    var mine = (R.uploads || []).map(u => u.take && u.take.key);
    return A()
      .pending()
      .then(function (keys: string[]) {
        return keys.filter(k => k.indexOf(prefix(S, R)) === 0 && mine.indexOf(k) < 0)[0] || '';
      });
  }

  /**
   * A cut-short recording from an earlier visit, if there is one: shown first. Without one on the device, the safety copy's.
   **/
  function check(S: StudentPageState, R: RecScreen) {
    var back = window.RecRecover;
    return leftOver(S, R)
      .then((key: string) => key || (back ? back.restore(S, R) : ''))
      .then((key: string) => (key ? toStopped(S, R, key) : false));
  }

  function interrupted(S: StudentPageState, R: RecScreen, live: RecLive, info: { ms: number; reason: string }) {
    if (R.live !== live) return;
    clear(live);
    R.live = null;
    if (live.handle && Safe()) live.handle.stop().then(() => Safe().end(live));
    toStopped(S, R, live.key).then(function (found: boolean) {
      if (!found) window.RecStudent.exit();
    });
  }

  /**
   * Recording starts on the open microphone: timer running. Called once Get Ready's count is done.
   **/
  function go(S: StudentPageState, R: RecScreen, live: RecLive) {
    if (R.live !== live || live.state !== 'ready' || !live.handle) return;
    if (live.handle.go) live.handle.go(); // a recorder that has no go() is already recording
    live.state = 'recording';
    live.fresh = true;
    live.timer = setInterval(() => window.RecRecord.tick(R), 200);
    window.RecStudent.paint('#sp-rec-title');
  }

  /**
   * The microphone opened (and the student has said yes to it): the Get Ready screen, nothing recording yet.
   **/
  function started(S: StudentPageState, R: RecScreen, live: RecLive, handle: NonNullable<RecLive['handle']>) {
    if (R.live !== live) {
      handle.stop();
      return;
    }
    live.handle = handle;
    live.state = 'ready';
    window.RecStudent.paint('#sp-rec-title');
  }

  /**
   * The microphone would not open: the screen that says why.
   **/
  function refused(R: RecScreen, live: RecLive, err: { code?: string; message?: string; retryAfter?: number }) {
    if (Safe()) Safe().cancel(live);
    clear(live);
    R.live = null;
    R.step = 'mic';
    R.micErr = (err && err.code) || 'busy';
    window.RecStudent.paint('#sp-rec-title');
  }

  /**
   * The Record Here screen, and the microphone behind it.
   **/
  function launch(S: StudentPageState, R: RecScreen) {
    var live: RecLive = {
      key: '',
      handle: null,
      state: 'starting',
      quiet: false,
      hist: [],
      timer: 0,
      lines: window.RecScript.linesOf(S, R),
      script: window.RecScript.fresh(),
    };
    live.key = prefix(S, R) + ((Safe() && Safe().begin(R, live)) || Date.now().toString(36) + seq++);
    R.live = live;
    R.step = 'record';
    R.take = null;
    window.RecStudent.paint('#sp-rec-title');
    if (!live.lines) {
      window.RecScript.prefetch(S, R, function (lines) {
        if (!lines || R.live !== live) return;
        live.lines = lines;
        if (live.handle) window.RecStudent.paint();
      });
    }
    A()
      .start({
        key: live.key,
        armed: true,
        deviceId: R.deviceId || undefined,
        onLevel: (l: number) => window.RecRecord.level(R, l),
        onSilent: () => window.RecRecord.showQuiet(R),
        onStopped: info => interrupted(S, R, live, info),
        onPiece: (b: Blob, n: number, ms: number) => Safe() && Safe().piece(live, b, ms),
      })
      .then(
        handle => started(S, R, live, handle),
        (err: { code?: string; message?: string; retryAfter?: number }) => refused(R, live, err),
      );
  }

  /**
   * Opens the microphone and starts. Without `force`, a take left on the device is shown first.
   *
   */
  function begin(S: StudentPageState, R: RecScreen, force: boolean) {
    if (force) return launch(S, R);
    return check(S, R).then((found: boolean) => (found ? undefined : launch(S, R)));
  }

  /**
   * Stop: the take is saved, and Listen Back opens.
   **/
  function stop(S: StudentPageState, R: RecScreen) {
    var live = R.live;
    if (!live || !live.handle) return;
    clear(live);
    var stopping = live.handle.stop();
    R.live = null;
    R.step = 'listen';
    R.take = { pending: true, ms: live.handle.time() };
    window.RecStudent.paint('#sp-rec-title');
    stopping.then(
      function (res) {
        if (Safe()) Safe().end(live!);
        var take = takeFrom(res, live!.key);
        R.take = take;
        if (R.step === 'listen') window.RecStudent.paint('#sp-rec-title');
        take.ready.then(function () {
          if (R.take === take && R.step === 'listen' && !window.RecPlay.playingKey()) window.RecStudent.paint();
        });
      },
      function () {
        if (Safe()) Safe().end(live!);
        toStopped(S, R, live!.key);
      },
    );
  }

  /**
   * Cancel: asks first once there is more than a few seconds.
   **/
  function cancel(S: StudentPageState, R: RecScreen, yes: boolean) {
    var live = R.live;
    if (!live) return window.RecStudent.exit();
    if (!yes && live.handle && live.handle.time() > 3000) {
      var box = document.getElementById('sp-rec-ask');
      if (box) box.hidden = false;
      return;
    }
    clear(live);
    R.live = null;
    if (Safe()) Safe().cancel(live);
    var done = live.handle ? live.handle.stop() : Promise.resolve();
    Promise.resolve(done).then(() => A().discard(live!.key));
    R.replacing = null;
    window.RecStudent.exit();
  }

  /**
   * Throws a take away, or lets it go once it is a part (`kept`): its object address, what the device kept and the server's safety copy.
   *
   */
  function drop(take: RecTake | RecPending | null, kept?: boolean) {
    if (!take || take.pending) return;
    try {
      URL.revokeObjectURL(take.url);
      window.AudioPlayer.forget(take.url);
    } catch (e) {
      /* gone */
    }
    if (take.key) A().discard(take.key);
    if (take.key && Safe()) Safe().release(take.key, !!kept);
  }

  /**
   * Record It Again, on Listen Back: this take goes, a new one starts.
   **/
  function again(S: StudentPageState, R: RecScreen) {
    window.RecPlay.stop();
    drop(R.take);
    R.take = null;
    return begin(S, R, true);
  }

  function meter(R: RecScreen, up: RecUpload) {
    var pct = Math.trunc((up.progress || 0) * 100);
    var bar = document.querySelector('[data-meter="' + up.id + '"]');
    if (bar) (bar as HTMLElement).style.width = pct + '%';
    var meterEl = bar && bar.parentElement;
    if (meterEl) meterEl.setAttribute('aria-valuenow', String(pct));
    var num = document.querySelector('[data-pct="' + up.id + '"]');
    if (num) num.textContent = pct + '%';
  }

  /**
   * Puts one take up as a part. A part recorded again takes the old one's place.
   **/
  function upload(S: StudentPageState, R: RecScreen, up: RecUpload) {
    up.failed = false;
    up.progress = 0;
    var take = up.take!;
    return Promise.resolve<unknown>(take.ready)
      .then(() => (window.RecFileSqueeze && take.key && window.RecFileSqueeze.take(up)) as Promise<void>)
      .then(() =>
        window.RecData.addPart(
          R.aid,
          { blob: take.blob, mime: take.mime, ms: take.ms, peaks: take.peaks, name: '' },
          (p: number) => {
            up.progress = p;
            meter(R, up);
          },
        ),
      )
      .then(function (part: RecPart) {
        // Saved: once the page's list has this part, the length limit counts it there, not here (s/rec-limit.js).
        up.partId = part && part.id;
        return window.RecTrim ? window.RecTrim.apply(R.aid, take, part) : part;
      })
      .then(function (part: RecPart) {
        if (!up.replaces) return part;
        return window.RecData.movePart(R.aid, part.id, up.replaces).then(() =>
          window.RecData.deletePart(R.aid, up.replaces),
        );
      })
      .then(
        function () {
          drop(take, true);
          R.uploads = (R.uploads || []).filter(u => u !== up);
          return window.RecStudent.reload(R);
        },
        function () {
          up.failed = true;
          window.RecStudent.paint();
        },
      );
  }

  /**
   * Keep This Part: the take goes up while the student carries on.
   *
   */
  function keep(S: StudentPageState, R: RecScreen, o?: { record?: boolean }) {
    var take = R.take;
    if (!take || take.pending) return;
    window.RecPlay.stop();
    var up = {
      id: 'up' + seq++,
      n: window.RecRecord.numberOf(R),
      progress: 0,
      take: take,
      replaces: R.replacing || null,
      failed: false,
      what: 'Uploading',
    };
    R.uploads = (R.uploads || []).concat([up]);
    R.replacing = null;
    R.take = null;
    R.step = 'home';
    window.RecStudent.paint('#sp-rec-title');
    upload(S, R, up);
    if (o && o.record) begin(S, R, true);
  }

  /**
   * The saved bit of a stopped recording, kept as it is.
   *
   */
  function keepSaved(S: StudentPageState, R: RecScreen, o?: { record?: boolean }) {
    R.take = R.saved;
    R.take!.trimOff = true;
    R.saved = null;
    keep(S, R, o);
  }

  /**
   * Start This Part Over: what was saved goes.
   **/
  function startOver(S: StudentPageState, R: RecScreen) {
    window.RecPlay.stop();
    drop(R.saved);
    R.saved = null;
    return begin(S, R, true);
  }

  return {
    begin: begin,
    stop: stop,
    cancel: cancel,
    again: again,
    keep: keep,
    keepSaved: keepSaved,
    startOver: startOver,
    go: go,
    check: check,
    leftOver: leftOver,
    upload: upload,
    drop: drop,
    clear: clear,
  };
})();

window.RecFlow = RecFlow; // bridge until the classic files that read it import it
