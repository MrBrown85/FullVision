// @ts-check
/* Records the microphone for a recording's part (docs/plans/audio-submissions-plan.md,
   "The audio engine"). No data access and no screens: a screen calls
   AudioRecorder.start and gets the file back from stop().

   - The type is the first the device records of audio/webm;codecs=opus,
     audio/ogg;codecs=opus and audio/mp4, at 32 kbps.
   - Every 3 s the newest piece goes into IndexedDB (AudioRecStore), so after
     a phone call, a crash or a closed tab AudioRecorder.recover(key) gives
     back what was saved. The pieces stay until discard(key): call it once
     the part is uploaded. start() with a key clears what that key held, so
     call recover(key) first. onPiece(blob, n, ms) is handed each piece once
     it is on the device (s/rec-safety.js sends it to the server from there);
     a device that gives no piece within two pieces' time is asked on a timer.
   - The level (0–1, about 15 times a second) comes from an AnalyserNode;
     onSilent fires once after about 8 s under the quiet line, again only
     after sound comes back.
   - A screen wake lock is held while recording and taken again when the
     page comes back into view.
   - A track that ends or is muted (a phone call, the microphone unplugged)
     stops the recording; what was saved is kept and onStopped({ ms, reason })
     says so.
   - Permission and device errors reject with err.code 'blocked' | 'none' | 'busy'.

   What the devices do (checked Nov 30 2026, not from memory): Safari's
   MediaRecorder records audio/mp4 (AAC) since 14.1; WebKit shipped WebM
   (Opus) recording in Safari 18.4 (macOS 15.4, iOS 18.4), and reports say
   Ogg Opus with it, so the type is found with MediaRecorder.isTypeSupported
   and never from the version. Chrome records WebM/Opus; Firefox Ogg and
   WebM/Opus. A timeslice gives pieces that join into one playable file. */
export const AudioRecorder = (function () {
  var TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
  var BITS = 32000;
  var PIECE_MS = 3000;
  var LEVEL_MS = 66;
  var SILENT_MS = 8000;
  var QUIET = 0.02;

  /** The first type the device records. Pure; `can` is MediaRecorder.isTypeSupported. @param {(t: string) => boolean} can */
  function pickMime(can) {
    for (var i = 0; i < TYPES.length; i++) {
      try {
        if (can(TYPES[i])) return TYPES[i];
      } catch (e) {
        /* a browser that throws for a type it does not know */
      }
    }
    return null;
  }

  function deviceMime() {
    var MR = /** @type {any} */ (window).MediaRecorder;
    if (!MR || typeof MR.isTypeSupported !== 'function') return null;
    return pickMime(function (t) {
      return MR.isTypeSupported(t);
    });
  }

  /** What this device can do. */
  function support() {
    var md = navigator.mediaDevices;
    var mime = deviceMime();
    return {
      record: !!(md && typeof md.getUserMedia === 'function' && mime),
      mime: mime,
      wakeLock: 'wakeLock' in navigator,
      mics: !!(md && md.enumerateDevices),
    };
  }

  /** A getUserMedia error as 'blocked' | 'none' | 'busy'. Pure. @param {any} err */
  function errorCode(err) {
    var name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'blocked';
    if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'none';
    return 'busy';
  }

  /** @param {string} code @param {string} message */
  function failure(code, message) {
    var err = /** @type {Error & { code?: string }} */ (new Error(message));
    err.code = code;
    return err;
  }

  /** The microphones on a computer: [{ deviceId, label }]. Labels are empty until the page has been allowed the microphone once.
      @returns {Promise<{ deviceId: string, label: string }[]>} */
  function mics() {
    var md = navigator.mediaDevices;
    if (!md || !md.enumerateDevices) return Promise.resolve([]);
    return md.enumerateDevices().then(
      function (list) {
        return list
          .filter(function (d) {
            return d.kind === 'audioinput';
          })
          .map(function (d, i) {
            return { deviceId: d.deviceId, label: d.label || 'Microphone ' + (i + 1) };
          });
      },
      function () {
        return [];
      },
    );
  }

  /** The loudest sample of a frame, 0–1. Pure. @param {Uint8Array} frame */
  function levelOf(frame) {
    var top = 0;
    for (var i = 0; i < frame.length; i++) {
      var v = Math.abs(frame[i] - 128) / 128;
      if (v > top) top = v;
    }
    return Math.min(1, top);
  }

  /** @param {string} key */
  function recover(key) {
    return window.AudioRecStore.pieces(key).then(function (rows) {
      if (!rows.length) return null;
      var mime = rows[0].mime;
      return {
        blob: new Blob(
          rows.map(function (r) {
            return r.blob;
          }),
          { type: mime },
        ),
        mime: mime,
        ms: rows[rows.length - 1].ms,
        at: rows[rows.length - 1].at,
      };
    });
  }

  /** @param {string} key */
  function discard(key) {
    return window.AudioRecStore.clear(key);
  }

  /** Keys that still hold pieces (a recording a crash or a call left). TakeSync's own unsent pieces ('take|') are not these. */
  function pending() {
    return window.AudioRecStore.keys().then(keys => keys.filter(k => String(k).indexOf('take|') !== 0));
  }

  /** @param {string | undefined} deviceId */
  function constraints(deviceId) {
    /** @type {MediaTrackConstraints} */
    var audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    if (deviceId) audio.deviceId = { exact: deviceId };
    return { audio: audio };
  }

  /**
   * Starts recording. Resolves with the handle once the microphone is open. With `armed`, the microphone is open and
   * its level is reported, but nothing is recorded until handle.go() (the Get Ready screen's count).
   * @param {{ key:string, deviceId?:string, onLevel?:(l:number)=>void, onSilent?:()=>void,
   *   onStopped?:(info:{ ms:number, reason:string })=>void, onPiece?:(blob:Blob, n:number, ms:number)=>void, armed?:boolean }} opts
   */
  function start(opts) {
    var mime = deviceMime();
    var md = navigator.mediaDevices;
    if (!mime || !md || !md.getUserMedia) return Promise.reject(failure('none', 'This device cannot record.'));
    var session = window.AudioRecSession.create(opts, mime, {
      bits: BITS,
      pieceMs: PIECE_MS,
      levelMs: LEVEL_MS,
      silentMs: SILENT_MS,
      quiet: QUIET,
      levelOf: levelOf,
    });
    return window.AudioRecStore.clear(opts.key)
      .then(function () {
        return md.getUserMedia(constraints(opts.deviceId));
      })
      .then(
        function (stream) {
          return session.begin(stream);
        },
        function (err) {
          session.abandon();
          var code = errorCode(err);
          throw failure(code, code === 'blocked' ? 'The microphone is blocked.' : 'No microphone could be opened.');
        },
      );
  }

  return {
    TYPES: TYPES,
    support: support,
    mics: mics,
    start: start,
    recover: recover,
    discard: discard,
    pending: pending,
    pickMime: pickMime,
    errorCode: errorCode,
    levelOf: levelOf,
  };
})();

window.AudioRecorder = AudioRecorder; // bridge until the classic files that read it import it
