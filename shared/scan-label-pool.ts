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
/** Raw pixels, as a canvas gives them. */
export interface ScanPixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** A page to read: a file, a page with its file or its pixels, or anything a canvas can draw. */
export interface ScanPage {
  blob?: Blob;
  width?: number;
  height?: number;
  data?: Uint8ClampedArray;
}
export type ScanPicture = Blob | ScanPage;

/** What a look finds: the sticker's code and how the page sat. */
export interface ScanFound {
  code: string;
  upsideDown: boolean;
  turn: number;
}

/** What is posted to a worker for one page. */
export type ScanMessage = { blob: Blob } | { px: ScanPixels };

/** One page waiting for or being read by a worker. */
export interface ScanJob {
  id?: number;
  msg: ScanMessage;
  picture: ScanPicture;
  resolve: (found: ScanFound | null) => void;
  reject: (why: Error) => void;
  here: () => Promise<ScanFound | null>;
  stopped: () => Error;
}

/** One worker and the page it is reading. */
interface ScanSlot {
  worker: Worker;
  job: ScanJob | null;
}

/** What a worker answers. */
interface ScanAnswer {
  id?: number;
  needPixels?: boolean;
  failed?: boolean;
  got?: ScanFound | null;
}

export const ScanLabelPool = (function () {
  'use strict';

  const WORKER_URL = '/shared/scan-label-worker.js';
  const MAX_LANES = 4;
  let _url = WORKER_URL;
  let _noWorker = false;
  let _started = false;
  let _seq = 0;
  let _lanesSet: number | null = null;
  const _slots: ScanSlot[] = [];
  let _queue: ScanJob[] = [];
  let _hereLane: Promise<unknown> = Promise.resolve();

  function usable() {
    return !_noWorker && !!_url && typeof Worker === 'function';
  }

  function lanes() {
    if (!usable()) return 1;
    if (_lanesSet) return _lanesSet;
    const n = Number(typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
    return Math.max(1, Math.min(MAX_LANES, n - 1));
  }

  /* A page's file, or a copy of its pixels. Anything else (a picture element, a canvas) is read on the page's thread. */
  function message(picture: ScanPicture | null | undefined): ScanMessage | null {
    if (!picture) return null;
    const blob = typeof Blob !== 'undefined' && picture instanceof Blob ? picture : (picture as ScanPage).blob;
    if (typeof Blob !== 'undefined' && blob instanceof Blob) return { blob: blob };
    if ((picture as ScanPage).data && (picture as ScanPage).width! > 0 && (picture as ScanPage).height! > 0)
      return {
        px: {
          width: (picture as ScanPage).width!,
          height: (picture as ScanPage).height!,
          data: (picture as ScanPage).data!,
        },
      };
    return null;
  }

  function _newSlot() {
    const slot = { worker: new Worker(_url), job: null };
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
    const free = _slots.find(function (sl) {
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
      const slot = usable() ? _freeSlot() : null;
      if (!usable()) return _queue.splice(0).forEach(_here);
      if (!slot) return;
      const job = _queue.shift()!;
      slot.job = job;
      slot.worker.postMessage(Object.assign({ id: job.id }, job.msg));
    }
  }

  function send(job: ScanJob) {
    job.id = ++_seq;
    _queue.push(job);
    _pump();
  }

  /* On the page's own thread, one page at a time. */
  function _here(job: ScanJob) {
    const run = function () {
      return job.here().then(job.resolve, job.reject);
    };
    _hereLane = _hereLane.then(run, run);
  }

  function _endSlot(slot: ScanSlot) {
    slot.worker.terminate();
    const i = _slots.indexOf(slot);
    if (i >= 0) _slots.splice(i, 1);
    const job = slot.job;
    slot.job = null;
    return job;
  }

  function _inOrder(jobs: ScanJob[]) {
    return jobs.sort(function (a, b) {
      return a.id! - b.id!;
    });
  }

  /* A worker could not start (its files could not be fetched) or stopped. */
  function _broken() {
    _noWorker = true;
    const held = _slots.slice().map(_endSlot).filter(Boolean) as ScanJob[];
    _inOrder(held.concat(_queue.splice(0))).forEach(_here);
  }

  function _answer(slot: ScanSlot, m: ScanAnswer) {
    const job = slot.job;
    if (!job || job.id !== m.id) return;
    if (m.needPixels) return _pixelsHere(slot, job);
    slot.job = null;
    if (m.failed) _here(job);
    else job.resolve(m.got || null);
    _pump();
  }

  /* This browser's worker cannot make the file into pixels: the page does, as it always did, and sends them. */
  function _pixelsHere(slot: ScanSlot, job: ScanJob) {
    window.ScanLabelLook.pixels(job.picture).then(
      function (px: ScanPixels) {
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

  function abort(job: ScanJob) {
    const q = _queue.indexOf(job);
    if (q >= 0) {
      _queue.splice(q, 1);
      return job.reject(job.stopped());
    }
    const slot = _slots.find(function (sl) {
      return sl.job === job;
    });
    if (!slot) return; // already answered, or read on the page's thread (it stops at its next pause)
    _endSlot(slot);
    job.reject(job.stopped());
    _pump();
  }

  function configure(opts: { worker?: string | null; workers?: number | null }) {
    if ('worker' in opts) {
      const held = _slots.slice().map(_endSlot).filter(Boolean) as ScanJob[];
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
