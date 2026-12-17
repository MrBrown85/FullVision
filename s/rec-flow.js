// @ts-check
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
export const RecFlow = (function () {
  'use strict';
  var seq = 0;
  function A() {
    return /** @type {any} */ (window).AudioRecorder;
  }
  /** The safety copy (s/rec-safety.js), when it is there. @returns {any} */
  function Safe() {
    return /** @type {any} */ (window).RecSafety || null;
  }
  /** @param {any} S @param {{ aid: string }} R */
  function prefix(S, R) {
    return 'fvrec:' + S.page.student.id + ':' + R.aid + ':';
  }

  /** @param {any} live */
  function clear(live) {
    if (!live) return;
    clearInterval(live.timer);
    if (/** @type {any} */ (window).RecReady) /** @type {any} */ (window).RecReady.stop(live);
    window.RecScript.stop();
  }

  /** A saved take from the device, ready to listen to or keep. @param {any} saved @param {string} key */
  /** @typedef {{ blob: Blob, mime: string, ms: number, peaks: number[], url: string, key: string, ready: Promise<void>, lead?: number, tail?: number }} RecTake */

  /** @param {{ blob: Blob, mime: string, ms: number }} saved @param {string} key */
  function takeFrom(saved, key) {
    /** @type {RecTake} */
    var take = {
      blob: saved.blob,
      mime: saved.mime,
      ms: saved.ms,
      peaks: /** @type {number[]} */ ([]),
      // The player is told which file this is, so a device that cannot play Opus can decode it (AudioPlayer.remember).
      url: /** @type {any} */ (window).AudioPlayer.remember(URL.createObjectURL(saved.blob), saved.blob),
      key: key,
      ready: /** @type {any} */ (null),
    };
    take.ready = /** @type {any} */ (window).AudioPeaks.fromBlob(saved.blob, 240).then(
      function (/** @type {any} */ p) {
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

  /** What a call or a crash left, as the "Recording Stopped" screen. @param {any} S @param {any} R @param {string} key */
  function toStopped(S, R, key) {
    return A()
      .recover(key)
      .then(function (/** @type {any} */ saved) {
        if (!saved) return false;
        R.saved = takeFrom(saved, key);
        R.step = 'stopped';
        window.RecStudent.paint('#sp-rec-title');
        return true;
      });
  }

  /** The first key this student's recording left on the device that no upload is using, or ''. @param {any} S @param {any} R */
  function leftOver(S, R) {
    var mine = (R.uploads || []).map((/** @type {any} */ u) => u.take && u.take.key);
    return A()
      .pending()
      .then(function (/** @type {string[]} */ keys) {
        return keys.filter(k => k.indexOf(prefix(S, R)) === 0 && mine.indexOf(k) < 0)[0] || '';
      });
  }

  /** A cut-short recording from an earlier visit, if there is one: shown first. Without one on the device, the safety copy's. @param {any} S @param {any} R */
  function check(S, R) {
    var back = /** @type {any} */ (window).RecRecover;
    return leftOver(S, R)
      .then((/** @type {string} */ key) => key || (back ? back.restore(S, R) : ''))
      .then((/** @type {string} */ key) => (key ? toStopped(S, R, key) : false));
  }

  /** @param {any} S @param {any} R @param {any} live @param {{ms:number, reason:string}} info */
  function interrupted(S, R, live, info) {
    if (R.live !== live) return;
    clear(live);
    R.live = null;
    if (live.handle && Safe()) live.handle.stop().then(() => Safe().end(live));
    toStopped(S, R, live.key).then(function (/** @type {boolean} */ found) {
      if (!found) window.RecStudent.exit();
    });
  }

  /** Recording starts on the open microphone: timer running. Called once Get Ready's count is done. @param {any} S @param {any} R @param {any} live */
  function go(S, R, live) {
    if (R.live !== live || live.state !== 'ready' || !live.handle) return;
    if (live.handle.go) live.handle.go(); // a recorder that has no go() is already recording
    live.state = 'recording';
    live.fresh = true;
    live.timer = setInterval(() => window.RecRecord.tick(R), 200);
    window.RecStudent.paint('#sp-rec-title');
  }

  /** The microphone opened (and the student has said yes to it): the Get Ready screen, nothing recording yet. @param {any} S @param {any} R @param {any} live @param {any} handle */
  function started(S, R, live, handle) {
    if (R.live !== live) {
      handle.stop();
      return;
    }
    live.handle = handle;
    live.state = 'ready';
    window.RecStudent.paint('#sp-rec-title');
  }

  /** The microphone would not open: the screen that says why. @param {any} R @param {any} live @param {any} err */
  function refused(R, live, err) {
    if (Safe()) Safe().cancel(live);
    clear(live);
    R.live = null;
    R.step = 'mic';
    R.micErr = (err && err.code) || 'busy';
    window.RecStudent.paint('#sp-rec-title');
  }

  /** The Record Here screen, and the microphone behind it. @param {any} S @param {any} R */
  function launch(S, R) {
    var live = {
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
        onLevel: (/** @type {number} */ l) => window.RecRecord.level(R, l),
        onSilent: () => window.RecRecord.showQuiet(R),
        onStopped: (/** @type {any} */ info) => interrupted(S, R, live, info),
        onPiece: (/** @type {Blob} */ b, /** @type {number} */ n, /** @type {number} */ ms) =>
          Safe() && Safe().piece(live, b, ms),
      })
      .then(
        (/** @type {any} */ handle) => started(S, R, live, handle),
        (/** @type {any} */ err) => refused(R, live, err),
      );
  }

  /** Opens the microphone and starts. Without `force`, a take left on the device is shown first. @param {any} S @param {any} R @param {boolean} [force] */
  function begin(S, R, force) {
    if (force) return launch(S, R);
    return check(S, R).then((/** @type {boolean} */ found) => (found ? undefined : launch(S, R)));
  }

  /** Stop: the take is saved, and Listen Back opens. @param {any} S @param {any} R */
  function stop(S, R) {
    var live = R.live;
    if (!live || !live.handle) return;
    clear(live);
    var stopping = live.handle.stop();
    R.live = null;
    R.step = 'listen';
    R.take = { pending: true, ms: live.handle.time() };
    window.RecStudent.paint('#sp-rec-title');
    stopping.then(
      function (/** @type {any} */ res) {
        if (Safe()) Safe().end(live);
        var take = takeFrom(res, live.key);
        R.take = take;
        if (R.step === 'listen') window.RecStudent.paint('#sp-rec-title');
        take.ready.then(function () {
          if (R.take === take && R.step === 'listen' && !window.RecPlay.playingKey()) window.RecStudent.paint();
        });
      },
      function () {
        if (Safe()) Safe().end(live);
        toStopped(S, R, live.key);
      },
    );
  }

  /** Cancel: asks first once there is more than a few seconds. @param {any} S @param {any} R @param {boolean} yes */
  function cancel(S, R, yes) {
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
    Promise.resolve(done).then(() => A().discard(live.key));
    R.replacing = null;
    window.RecStudent.exit();
  }

  /** Throws a take away, or lets it go once it is a part (`kept`): its object address, what the device kept and the server's safety copy. @param {any} take @param {boolean} [kept] */
  function drop(take, kept) {
    if (!take || take.pending) return;
    try {
      URL.revokeObjectURL(take.url);
      /** @type {any} */ (window).AudioPlayer.forget(take.url);
    } catch (e) {
      /* gone */
    }
    if (take.key) A().discard(take.key);
    if (take.key && Safe()) Safe().release(take.key, !!kept);
  }

  /** Record It Again, on Listen Back: this take goes, a new one starts. @param {any} S @param {any} R */
  function again(S, R) {
    window.RecPlay.stop();
    drop(R.take);
    R.take = null;
    return begin(S, R, true);
  }

  /** @param {any} R @param {any} up */
  function meter(R, up) {
    var pct = Math.trunc((up.progress || 0) * 100);
    var bar = document.querySelector('[data-meter="' + up.id + '"]');
    if (bar) /** @type {HTMLElement} */ (bar).style.width = pct + '%';
    var meterEl = bar && bar.parentElement;
    if (meterEl) meterEl.setAttribute('aria-valuenow', String(pct));
    var num = document.querySelector('[data-pct="' + up.id + '"]');
    if (num) num.textContent = pct + '%';
  }

  /** Puts one take up as a part. A part recorded again takes the old one's place. @param {any} S @param {any} R @param {any} up */
  function upload(S, R, up) {
    up.failed = false;
    up.progress = 0;
    var take = up.take;
    return Promise.resolve(take.ready)
      .then(() => window.RecFileSqueeze && take.key && window.RecFileSqueeze.take(up))
      .then(() =>
        window.RecData.addPart(
          R.aid,
          { blob: take.blob, mime: take.mime, ms: take.ms, peaks: take.peaks, name: '' },
          (/** @type {number} */ p) => {
            up.progress = p;
            meter(R, up);
          },
        ),
      )
      .then(function (/** @type {any} */ part) {
        // Saved: once the page's list has this part, the length limit counts it there, not here (s/rec-limit.js).
        up.partId = part && part.id;
        return window.RecTrim ? window.RecTrim.apply(R.aid, take, part) : part;
      })
      .then(function (/** @type {any} */ part) {
        if (!up.replaces) return part;
        return window.RecData.movePart(R.aid, part.id, up.replaces).then(() =>
          window.RecData.deletePart(R.aid, up.replaces),
        );
      })
      .then(
        function () {
          drop(take, true);
          R.uploads = (R.uploads || []).filter((/** @type {any} */ u) => u !== up);
          return window.RecStudent.reload(R);
        },
        function () {
          up.failed = true;
          window.RecStudent.paint();
        },
      );
  }

  /** Keep This Part: the take goes up while the student carries on. @param {any} S @param {any} R @param {{record?:boolean}} [o] */
  function keep(S, R, o) {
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

  /** The saved bit of a stopped recording, kept as it is. @param {any} S @param {any} R @param {{record?:boolean}} [o] */
  function keepSaved(S, R, o) {
    R.take = R.saved;
    R.take.trimOff = true;
    R.saved = null;
    keep(S, R, o);
  }

  /** Start This Part Over: what was saved goes. @param {any} S @param {any} R */
  function startOver(S, R) {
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
