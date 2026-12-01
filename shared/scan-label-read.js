// @ts-check
/* shared/scan-label-read.js — finding a FullVision sticker on a scanned page
 * (docs/plans/add-work-for-class-plan.md, B4).
 *
 * A sticker is a QR code holding FVS + a 12-character sticker code
 * (shared/data-scan-labels.js). It names one student's piece of a scanned
 * pile. Nothing here reads handwriting or calls any service: the picture is
 * looked at in the browser, by jsQR (vendor/jsqr/, Apache-2.0), fetched the
 * first time read() is called and never on page load.
 *
 *   ScanLabelRead.read(picture, { signal }) → Promise of { code, upsideDown, turn } or null
 *     The page is read in a background worker (shared/scan-label-worker.js),
 *     so the screen stays live, or on the page's own thread when no worker
 *     can be made; both run the same look (shared/scan-label-look.js) and
 *     give the same answer. A page's read stops once its sticker is found;
 *     only the check for a second sticker (below) follows.
 *     picture: a page from PhotoShrink.prepare ({ blob, width, height }), a
 *     Blob, raw pixels { width, height, data } (RGBA), or anything a canvas
 *     can draw. jsQR finds one code at a time, and none at all when two
 *     codes confuse it, so the page is looked at whole, then in nine
 *     overlapping parts, then in sixteen smaller parts drawn twice as big.
 *     A code that is not a sticker (a handout's own QR, say) is blanked out
 *     and that part looked at again, MAX_LOOKS times at most. A page with
 *     two different stickers names no one (null). Only a read of exactly FVS + 12
 *     characters of the sticker alphabet is a sticker; anything else is
 *     null, never a guess. `turn` is how far the code is turned (0, 90, 180
 *     or 270 degrees, clockwise) worked out from where jsQR says its corners
 *     are; a sticker is stuck on the right way up, so 180 is a page scanned
 *     upside down (`upsideDown`). Rejects only when jsQR could not be
 *     fetched (reason 'no_reader'), or when `signal` stopped the read
 *     (reason 'stopped': a scan closed or replaced mid-read).
 *
 *   ScanLabelRead.resolve(reads, labels, students) → pure
 *     reads: one entry per piece, null or { code } (as read() answers).
 *     labels: the class's codes, live and retired (listScanLabels).
 *     students: the page's student list ({ id }).
 *     → { pieces: [{ sid, why, code, upsideDown }], bySticker, toType }
 *     A piece is named (sid set, why null) only when its code is a live code
 *     of a student on the list and no other piece of the pile carries the
 *     same code. Otherwise sid is null and why says what was found:
 *       'none'     no sticker read
 *       'twice'    the same code on two or more pieces (none of them named)
 *       'retired'  a code from a sheet that was replaced
 *       'other'    a code that is not this class's
 *       'gone'     a live code of a student no longer on the list
 *     bySticker counts the named pieces, toType the rest.
 *
 * Everything here is window.ScanLabelRead.*; no other globals (the look is
 * window.ScanLabelLook). */
/** @type {any} */ (window).ScanLabelRead = (function () {
  'use strict';

  var LIBRARY_URL = '/vendor/jsqr/jsQR.js';
  var WORKER_URL = '/shared/scan-label-worker.js';
  /* The looking itself (shared/scan-label-look.js), loaded by its own tag before this file. */
  function Look() {
    return /** @type {any} */ (window).ScanLabelLook;
  }

  var WHY = { NONE: 'none', TWICE: 'twice', RETIRED: 'retired', OTHER: 'other', GONE: 'gone' };

  /* ── jsQR, fetched once ── */

  function _scriptLoad() {
    return new Promise(function (resolve, reject) {
      var w = /** @type {any} */ (window);
      if (typeof w.jsQR === 'function') return resolve(w.jsQR);
      var el = document.createElement('script');
      el.src = LIBRARY_URL;
      el.onload = function () {
        if (typeof w.jsQR === 'function') resolve(w.jsQR);
        else reject(new Error('jsQR did not load'));
      };
      el.onerror = function () {
        if (el.parentNode) el.parentNode.removeChild(el);
        reject(new Error('Could not load ' + LIBRARY_URL));
      };
      document.head.appendChild(el);
    });
  }
  /** @type {() => Promise<any>} */
  var _load = _scriptLoad;
  /** @type {Promise<any> | null} */
  var _lib = null;

  /* The library, fetched once. A failed fetch is forgotten, so the next read tries again. */
  function library() {
    if (_lib) return _lib;
    _lib = Promise.resolve()
      .then(function () {
        return _load();
      })
      .then(function (mod) {
        var fn = typeof mod === 'function' ? mod : mod && typeof mod.default === 'function' ? mod.default : null;
        if (!fn) throw new Error('jsQR did not load');
        return fn;
      })
      .catch(function (err) {
        _lib = null;
        var e = /** @type {any} */ (new Error('The sticker reader could not load: ' + (err && err.message)));
        e.reason = 'no_reader';
        throw e;
      });
    return _lib;
  }

  /* ── The worker (shared/scan-label-worker.js) ──
     One worker, started at the first read and kept for the next. Pages go to
     it in the order they are asked for, each with its own id, and each answer
     goes back to the read that asked for it by that id, never by the order
     answers arrive. When no worker can be made (an old browser, a blocked
     file) or it stops, every page it held, and every page after, is read on
     the page's own thread instead: the same look, so the same answer. */
  var _workerUrl = WORKER_URL;
  var _noWorker = false;
  var _started = false;
  var _seq = 0;
  /** @type {{ worker: Worker, jobs: any[] } | null} */
  var _w = null;

  /* What a page is sent to the worker as: its file, or a copy of its pixels.
     Anything else (a picture element, a canvas) is read on the page's thread. */
  /** @param {any} picture */
  function _message(picture) {
    if (!picture) return null;
    var blob = typeof Blob !== 'undefined' && picture instanceof Blob ? picture : picture.blob;
    if (typeof Blob !== 'undefined' && blob instanceof Blob) return { blob: blob };
    if (picture.data && picture.width > 0 && picture.height > 0)
      return { px: { width: picture.width, height: picture.height, data: picture.data } };
    return null;
  }

  function _worker() {
    if (_w) return _w;
    var w = { worker: new Worker(_workerUrl), jobs: /** @type {any[]} */ ([]) };
    _started = true;
    w.worker.onmessage = function (e) {
      _answer(w, e.data || {});
    };
    w.worker.onerror = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      _broken(w);
    };
    w.worker.onmessageerror = function () {
      _broken(w);
    };
    _w = w;
    return w;
  }

  /** @param {any} job */
  function _send(job) {
    var w;
    try {
      w = _worker();
    } catch (e) {
      _noWorker = true; // the browser would not make one (blocked by its policy, say)
      return _here(job);
    }
    w.jobs.push(job);
    w.worker.postMessage(Object.assign({ id: job.id }, job.msg));
  }

  /** @param {any} job */
  function _here(job) {
    _readHere(job.picture, job.signal).then(job.resolve, job.reject);
  }

  /* The worker could not start (its files could not be fetched) or stopped:
     this page reads on its own thread from now on, the pages it held first. */
  /** @param {{ worker: Worker, jobs: any[] }} w */
  function _broken(w) {
    _noWorker = true;
    _end(w).forEach(_here);
  }

  /** @param {{ worker: Worker, jobs: any[] }} w */
  function _end(w) {
    w.worker.terminate();
    if (_w === w) _w = null;
    var jobs = w.jobs;
    w.jobs = [];
    return jobs;
  }

  /** @param {{ worker: Worker, jobs: any[] }} w @param {any} m */
  function _answer(w, m) {
    var job = w.jobs.find(function (j) {
      return j.id === m.id;
    });
    if (!job) return;
    if (m.needPixels) return _pixelsHere(w, job);
    w.jobs.splice(w.jobs.indexOf(job), 1);
    if (m.failed) _here(job);
    else job.resolve(m.got || null);
  }

  /* This browser's worker cannot make the file into pixels: the page does, as it always did, and sends them. */
  /** @param {{ worker: Worker, jobs: any[] }} w @param {any} job */
  function _pixelsHere(w, job) {
    Look()
      .pixels(job.picture)
      .then(
        function (/** @type {any} */ px) {
          job.msg = { px: { width: px.width, height: px.height, data: px.data } };
          if (w.jobs.indexOf(job) >= 0) w.worker.postMessage({ id: job.id, px: job.msg.px });
        },
        function () {
          if (w.jobs.indexOf(job) < 0) return;
          w.jobs.splice(w.jobs.indexOf(job), 1);
          job.resolve(null); // not a picture: no sticker, as before
        },
      );
  }

  /* A read stopped (its scan was closed or replaced): its work in the worker
     ends at once, and the pages after it go to a fresh worker, in order. */
  /** @param {any} job */
  function _abort(job) {
    var w = _w;
    if (!w || w.jobs.indexOf(job) < 0) return; // already answered, or read on the page's thread (stops at its next pause)
    var rest = _end(w).filter(function (j) {
      return j !== job;
    });
    job.reject(_stopped());
    rest.forEach(_send);
  }

  /* A pause between two jsQR looks on the page's own thread: a macrotask,
     so the page stays live (a teacher typing names while stickers are read).
     It changes nothing about what is found. A read that was stopped ends here. */
  /** @param {AbortSignal | undefined} signal */
  function _pause(signal) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        if (signal && signal.aborted) reject(_stopped());
        else resolve(undefined);
      }, 0);
    });
  }
  function _stopped() {
    var e = /** @type {any} */ (new Error('The sticker read was stopped'));
    e.reason = 'stopped';
    return e;
  }

  /* A page read on the page's own thread: before the worker, every read was this. */
  /** @param {any} picture @param {AbortSignal} [signal] */
  async function _readHere(picture, signal) {
    var jsQR = await library();
    /** @type {{ width: number, height: number, data: Uint8ClampedArray }} */
    var px;
    try {
      px = await Look().pixels(picture);
    } catch (e) {
      return null;
    }
    return Look().look(jsQR, px, function () {
      return _pause(signal);
    });
  }

  /** @param {any} picture @param {{ signal?: AbortSignal }} [opts] */
  function read(picture, opts) {
    var signal = opts && opts.signal;
    if (signal && signal.aborted) return Promise.reject(_stopped());
    var msg =
      _workerUrl && !_noWorker && _load === _scriptLoad && typeof Worker === 'function' ? _message(picture) : null;
    if (!msg) return _readHere(picture, signal);
    return new Promise(function (resolve, reject) {
      var job = { id: ++_seq, msg: msg, picture: picture, signal: signal, resolve: resolve, reject: reject };
      if (signal)
        signal.addEventListener(
          'abort',
          function () {
            _abort(job);
          },
          { once: true },
        );
      _send(job);
    });
  }

  /* ── Which student each piece names ── */

  /** @param {any[]} reads @param {any[]} labels @param {any[]} students */
  function resolve(reads, labels, students) {
    /** @type {Record<string, boolean>} */
    var listed = {};
    (students || []).forEach(function (st) {
      var id = st && typeof st === 'object' ? st.id : st;
      if (typeof id === 'string' && id) listed[id] = true;
    });
    /* code → { sid, retired } from the class's labels; a code listed for two
       students, or both live and retired, is not trusted. */
    /** @type {Record<string, { sid: string, retired: boolean, bad?: boolean }>} */
    var byCode = {};
    (labels || []).forEach(function (l) {
      if (!l || typeof l.code !== 'string' || typeof l.enrollment_id !== 'string') return;
      var had = byCode[l.code];
      var mine = { sid: l.enrollment_id, retired: l.retired === true };
      if (!had) byCode[l.code] = mine;
      else if (had.sid !== mine.sid || had.retired !== mine.retired) had.bad = true;
    });
    var codes = (reads || []).map(function (r) {
      var c = r && typeof r === 'object' ? r.code : r;
      return typeof c === 'string' && Look().stickerCode('FVS' + c) ? c : '';
    });
    /** @type {Record<string, number>} */
    var seen = {};
    codes.forEach(function (c) {
      if (c) seen[c] = (seen[c] || 0) + 1;
    });
    var bySticker = 0;
    var pieces = codes.map(function (code, i) {
      var r = reads[i];
      var out = {
        sid: /** @type {string | null} */ (null),
        why: /** @type {string | null} */ (WHY.NONE),
        code: code || null,
        upsideDown: !!(code && r && r.upsideDown === true),
      };
      if (!code) return out;
      var label = byCode[code];
      if (seen[code] > 1) out.why = WHY.TWICE;
      else if (!label || label.bad) out.why = WHY.OTHER;
      else if (label.retired) out.why = WHY.RETIRED;
      else if (!listed[label.sid]) out.why = WHY.GONE;
      else {
        out.sid = label.sid;
        out.why = null;
        bySticker++;
      }
      return out;
    });
    return { pieces: pieces, bySticker: bySticker, toType: pieces.length - bySticker };
  }

  /* Swap how jsQR is fetched (tests, the read trial; a swapped jsQR is used on the
     page's own thread), or the worker's address (null: no worker, as in a browser without one). */
  /** @param {{ load?: () => Promise<any>, worker?: string | null }} opts */
  function configure(opts) {
    if (opts && 'load' in opts) {
      _load = opts.load || _scriptLoad;
      _lib = null;
    }
    if (opts && 'worker' in opts) {
      if (_w) _end(_w).forEach(_here);
      _workerUrl = opts.worker === undefined ? WORKER_URL : opts.worker || '';
      _noWorker = false;
    }
  }

  return {
    read: read,
    resolve: resolve,
    stickerCode: function (/** @type {unknown} */ text) {
      return Look().stickerCode(text);
    },
    turnOf: function (/** @type {any} */ loc) {
      return Look().turnOf(loc);
    },
    library: library,
    loaded: function () {
      return !!_lib || _started;
    },
    configure: configure,
    WHY: WHY,
    MAX_LOOKS: Look().MAX_LOOKS,
    // The most times jsQR looks at one page.
    MAX_JSQR_CALLS: Look().MAX_LOOKS * (1 + Look().TILES * Look().TILES + Look().SMALL * Look().SMALL) + 1,
  };
})();
