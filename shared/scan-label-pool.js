// @ts-check
/* shared/scan-label-pool.js — the workers that read stickers (shared/scan-label-worker.js) for
 * ScanLabelRead.read (shared/scan-label-read.js; docs/plans/add-work-for-class-plan.md, B4).
 *
 * Up to lanes() workers, one for each of the machine's spare cores (navigator.hardwareConcurrency
 * less one, at least 1, at most MAX_LANES), started as pages come and kept for the next. Pages wait
 * in the order they are asked for and go to the first free worker, one page to a worker at a time,
 * so no more pages are held as pixels than there are workers. Each answer goes back to the read
 * that asked for it, by its id, never by the order answers arrive.
 *
 * When no worker can be made (an old browser, a blocked file) or one stops, every page held or
 * waiting, and every page after, is read on the page's own thread instead, one at a time and in the
 * order asked: the same look, so the same answer.
 *
 *   ScanLabelPool.usable()          a worker may be tried
 *   ScanLabelPool.message(picture)  what a page is sent as ({ blob } or { px }), or null: read it here
 *   ScanLabelPool.send(job)         job: { msg, picture, resolve, reject, here(), stopped() }
 *   ScanLabelPool.abort(job)        a page waiting is let go; a page being read ends with its worker
 *   ScanLabelPool.lanes()           how many pages are read at once (1 with no worker)
 *   ScanLabelPool.started()         a worker was ever started
 *   ScanLabelPool.configure({ worker, workers })  the worker's address (null: none); how many (null: the cores')
 */
export const ScanLabelPool = (function () {
  'use strict';

  var WORKER_URL = '/shared/scan-label-worker.js';
  var MAX_LANES = 4;
  var _url = WORKER_URL;
  var _noWorker = false;
  var _started = false;
  var _seq = 0;
  /** @type {number | null} */
  var _lanesSet = null;
  /** @type {{ worker: Worker, job: any }[]} */
  var _slots = [];
  /** @type {any[]} */
  var _queue = [];
  /** @type {Promise<any>} */
  var _hereLane = Promise.resolve();

  function usable() {
    return !_noWorker && !!_url && typeof Worker === 'function';
  }

  function lanes() {
    if (!usable()) return 1;
    if (_lanesSet) return _lanesSet;
    var n = Number(typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
    return Math.max(1, Math.min(MAX_LANES, n - 1));
  }

  /* A page's file, or a copy of its pixels. Anything else (a picture element, a canvas) is read on the page's thread. */
  /** @param {any} picture */
  function message(picture) {
    if (!picture) return null;
    var blob = typeof Blob !== 'undefined' && picture instanceof Blob ? picture : picture.blob;
    if (typeof Blob !== 'undefined' && blob instanceof Blob) return { blob: blob };
    if (picture.data && picture.width > 0 && picture.height > 0)
      return { px: { width: picture.width, height: picture.height, data: picture.data } };
    return null;
  }

  function _newSlot() {
    var slot = { worker: new Worker(_url), job: /** @type {any} */ (null) };
    _started = true;
    slot.worker.onmessage = function (e) {
      _answer(slot, e.data || {});
    };
    slot.worker.onerror = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      _broken();
    };
    slot.worker.onmessageerror = function () {
      _broken();
    };
    _slots.push(slot);
    return slot;
  }

  /* A free worker, a new one while there are fewer than lanes(), or null. */
  function _freeSlot() {
    var free = _slots.find(function (sl) {
      return !sl.job;
    });
    if (free || _slots.length >= lanes()) return free || null;
    try {
      return _newSlot();
    } catch (e) {
      _noWorker = true; // the browser would not make one (blocked by its policy, say)
      return null;
    }
  }

  /* Waiting pages to free workers, in order; with no worker, to the page's own thread. */
  function _pump() {
    while (_queue.length) {
      var slot = usable() ? _freeSlot() : null;
      if (!usable()) return _queue.splice(0).forEach(_here);
      if (!slot) return;
      var job = _queue.shift();
      slot.job = job;
      slot.worker.postMessage(Object.assign({ id: job.id }, job.msg));
    }
  }

  /** @param {any} job */
  function send(job) {
    job.id = ++_seq;
    _queue.push(job);
    _pump();
  }

  /* On the page's own thread, one page at a time. */
  /** @param {any} job */
  function _here(job) {
    var run = function () {
      return job.here().then(job.resolve, job.reject);
    };
    _hereLane = _hereLane.then(run, run);
  }

  /** @param {{ worker: Worker, job: any }} slot */
  function _endSlot(slot) {
    slot.worker.terminate();
    var i = _slots.indexOf(slot);
    if (i >= 0) _slots.splice(i, 1);
    var job = slot.job;
    slot.job = null;
    return job;
  }

  /** @param {any[]} jobs */
  function _inOrder(jobs) {
    return jobs.sort(function (a, b) {
      return a.id - b.id;
    });
  }

  /* A worker could not start (its files could not be fetched) or stopped. */
  function _broken() {
    _noWorker = true;
    var held = _slots.slice().map(_endSlot).filter(Boolean);
    _inOrder(held.concat(_queue.splice(0))).forEach(_here);
  }

  /** @param {{ worker: Worker, job: any }} slot @param {any} m */
  function _answer(slot, m) {
    var job = slot.job;
    if (!job || job.id !== m.id) return;
    if (m.needPixels) return _pixelsHere(slot, job);
    slot.job = null;
    if (m.failed) _here(job);
    else job.resolve(m.got || null);
    _pump();
  }

  /* This browser's worker cannot make the file into pixels: the page does, as it always did, and sends them. */
  /** @param {{ worker: Worker, job: any }} slot @param {any} job */
  function _pixelsHere(slot, job) {
    /** @type {any} */ (window).ScanLabelLook.pixels(job.picture).then(
      function (/** @type {any} */ px) {
        job.msg = { px: { width: px.width, height: px.height, data: px.data } };
        if (slot.job === job) slot.worker.postMessage({ id: job.id, px: job.msg.px });
      },
      function () {
        if (slot.job !== job) return;
        slot.job = null;
        job.resolve(null); // not a picture: no sticker, as before
        _pump();
      },
    );
  }

  /** @param {any} job */
  function abort(job) {
    var q = _queue.indexOf(job);
    if (q >= 0) {
      _queue.splice(q, 1);
      return job.reject(job.stopped());
    }
    var slot = _slots.find(function (sl) {
      return sl.job === job;
    });
    if (!slot) return; // already answered, or read on the page's thread (it stops at its next pause)
    _endSlot(slot);
    job.reject(job.stopped());
    _pump();
  }

  /** @param {{ worker?: string | null, workers?: number | null }} opts */
  function configure(opts) {
    if ('worker' in opts) {
      var held = _slots.slice().map(_endSlot).filter(Boolean);
      _queue = _inOrder(held.concat(_queue));
      _url = opts.worker === undefined ? WORKER_URL : opts.worker || '';
      _noWorker = false;
    }
    if ('workers' in opts) _lanesSet = opts.workers ? Math.max(1, Math.min(MAX_LANES, opts.workers)) : null;
    _pump();
  }

  return {
    usable: usable,
    message: message,
    send: send,
    abort: abort,
    lanes: lanes,
    started: function () {
      return _started;
    },
    configure: configure,
    MAX_LANES: MAX_LANES,
  };
})();

window.ScanLabelPool = ScanLabelPool; // bridge until the classic files that read it import it
