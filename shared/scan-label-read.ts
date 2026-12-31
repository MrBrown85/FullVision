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
 *     so the screen stays live; up to lanes() pages at once, each in its own
 *     worker, or on the page's own thread when no worker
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
/** jsQR, the library's one call. */
type JsQr = (data: Uint8ClampedArray, width: number, height: number) => unknown;

/** A sticker read: its code (and how the page sat), or a bare code. */
type ScanRead = ScanFound | string | null | undefined;

/** A sticker of the class: whose, and whether it is retired. */
export interface ScanLabelRow {
  code?: unknown;
  enrollment_id?: unknown;
  retired?: boolean;
}

/** An error the reader raises, with why. */
type ScanError = Error & { reason?: string };

import type { ScanFound, ScanJob, ScanPicture } from './scan-label-pool.ts';

export const ScanLabelRead = (function () {
  'use strict';

  const LIBRARY_URL = '/vendor/jsqr/jsQR.js';
  /* The looking itself (shared/scan-label-look.js), loaded by its own tag before this file. */
  function Look() {
    return window.ScanLabelLook;
  }

  const WHY = { NONE: 'none', TWICE: 'twice', RETIRED: 'retired', OTHER: 'other', GONE: 'gone' };

  /* ── jsQR, fetched once ── */

  function _scriptLoad() {
    return new Promise<JsQr>(function (resolve, reject) {
      const w = window;
      if (typeof w.jsQR === 'function') return resolve(w.jsQR);
      const el = document.createElement('script');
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
  let _load: () => Promise<JsQr | { default: JsQr }> = _scriptLoad;
  let _lib: Promise<JsQr> | null = null;

  /* The library, fetched once. A failed fetch is forgotten, so the next read tries again. */
  function library() {
    if (_lib) return _lib;
    _lib = Promise.resolve()
      .then(function () {
        return _load();
      })
      .then(function (mod) {
        const fn = typeof mod === 'function' ? mod : mod && typeof mod.default === 'function' ? mod.default : null;
        if (!fn) throw new Error('jsQR did not load');
        return fn;
      })
      .catch(function (err) {
        _lib = null;
        const e = new Error('The sticker reader could not load: ' + (err && err.message)) as ScanError;
        e.reason = 'no_reader';
        throw e;
      });
    return _lib;
  }

  /* The workers: shared/scan-label-pool.js, loaded by its own tag before this file. */
  function Pool() {
    return window.ScanLabelPool;
  }

  /* A pause between two jsQR looks on the page's own thread: a macrotask,
     so the page stays live (a teacher typing names while stickers are read).
     It changes nothing about what is found. A read that was stopped ends here. */
  function _pause(signal: AbortSignal | undefined) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        if (signal && signal.aborted) reject(_stopped());
        else resolve(undefined);
      }, 0);
    });
  }
  function _stopped() {
    const e = new Error('The sticker read was stopped') as ScanError;
    e.reason = 'stopped';
    return e;
  }

  /* A page read on the page's own thread: before the worker, every read was this. */
  async function _readHere(picture: ScanPicture, signal: AbortSignal) {
    const jsQR = await library();
    let px: { width: number; height: number; data: Uint8ClampedArray };
    try {
      px = await Look().pixels(picture);
    } catch (e) {
      return null;
    }
    return Look().look(jsQR, px, function () {
      return _pause(signal);
    });
  }

  function read(picture: ScanPicture, opts: { signal?: AbortSignal }): Promise<ScanFound | null> {
    const signal = opts && opts.signal;
    if (signal && signal.aborted) return Promise.reject(_stopped());
    const msg = Pool().usable() && _load === _scriptLoad ? Pool().message(picture) : null;
    if (!msg) return _readHere(picture, signal!);
    return new Promise(function (resolve, reject) {
      const job = {
        msg: msg!,
        picture: picture,
        resolve: resolve,
        reject: reject,
        here: function () {
          return _readHere(picture, signal!);
        },
        stopped: _stopped,
      };
      Pool().send(job);
      if (signal)
        signal.addEventListener(
          'abort',
          function () {
            Pool().abort(job);
          },
          { once: true },
        );
    });
  }

  /* ── Which student each piece names ── */

  function resolve(reads: ScanRead[], labels: ScanLabelRow[], students: (FvStudent | string)[]) {
    const listed: Record<string, boolean> = {};
    (students || []).forEach(function (st) {
      const id = st && typeof st === 'object' ? st.id : st;
      if (typeof id === 'string' && id) listed[id] = true;
    });
    /* code → { sid, retired } from the class's labels; a code listed for two
       students, or both live and retired, is not trusted. */
    const byCode: Record<string, { sid: string; retired: boolean; bad?: boolean }> = {};
    (labels || []).forEach(function (l) {
      if (!l || typeof l.code !== 'string' || typeof l.enrollment_id !== 'string') return;
      const had = byCode[l.code];
      const mine = { sid: l.enrollment_id, retired: l.retired === true };
      if (!had) byCode[l.code] = mine;
      else if (had.sid !== mine.sid || had.retired !== mine.retired) had.bad = true;
    });
    const codes = (reads || []).map(function (r) {
      const c = r && typeof r === 'object' ? r.code : r;
      return typeof c === 'string' && Look().stickerCode('FVS' + c) ? c : '';
    });
    const seen: Record<string, number> = {};
    codes.forEach(function (c) {
      if (c) seen[c] = (seen[c] || 0) + 1;
    });
    let bySticker = 0;
    const pieces = codes.map(function (code, i) {
      const r = reads[i];
      const out = {
        sid: null as string | null,
        why: WHY.NONE as string | null,
        code: code || null,
        upsideDown: !!(code && r && (r as ScanFound).upsideDown === true),
      };
      if (!code) return out;
      const label = byCode[code];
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
     page's own thread), the worker's address (null: no worker, as in a browser without one),
     or how many workers read at once (null: the machine's spare cores). */
  function configure(opts: {
    load?: () => Promise<JsQr | { default: JsQr }>;
    worker?: string | null;
    workers?: number | null;
  }) {
    if (opts && 'load' in opts) {
      _load = opts.load || _scriptLoad;
      _lib = null;
    }
    if (opts && ('worker' in opts || 'workers' in opts)) Pool().configure(opts);
  }

  return {
    read: read,
    lanes: function () {
      return Pool().lanes();
    },
    resolve: resolve,
    stickerCode: function (text: unknown) {
      return Look().stickerCode(text);
    },
    turnOf: function (loc: unknown) {
      return Look().turnOf(loc);
    },
    library: library,
    loaded: function () {
      return !!_lib || Pool().started();
    },
    configure: configure,
    WHY: WHY,
    MAX_LOOKS: Look().MAX_LOOKS,
    // The most times jsQR looks at one page.
    MAX_JSQR_CALLS: Look().MAX_LOOKS * (1 + Look().TILES * Look().TILES + Look().SMALL * Look().SMALL) + 1,
  };
})();

window.ScanLabelRead = ScanLabelRead; // bridge until the classic files that read it import it
