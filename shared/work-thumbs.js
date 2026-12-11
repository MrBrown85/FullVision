// @ts-check
/* ── work-thumbs.js — pictures of student work, through one helper (S14-T1) ──
   Every address for a page of student work comes from data.js's
   openStudentWorkPage(cid, file, which), which answers { url, release } or
   null. A queued photo's address holds its bytes until it is let go, and the
   answer comes back later, when the screen may have moved on. This helper
   does both jobs in one place for a screen that shows many pictures at once
   (the Work Wall, the Work tab on the teacher's student page).

   var pics = WorkThumbs.holder();
   pics.fill(root, cid, lookup)
     For each <img data-work-pic> inside root with no src yet, shows the
     picture of the file lookup(img) gives: its thumbnail, or the whole page
     when the img says data-work-which="page" (a page opened full size, or
     the phone grader's strip). One address per file and size is asked for once and kept while
     any img on the page shows it, so drawing the screen again asks for
     nothing new. An answer is drawn only if, when it comes, the holder has
     not been let go and the lookup that img was filled with still gives a
     file with the same id and address; otherwise that img is left alone.
     Thumbnails on screen are asked for first, and the rest once those are
     in (or after WAVE_MS), so the tiles a teacher is looking at never wait
     behind the ones further down.
     An img that wants the whole page and also says data-work-first="thumb"
     shows the file's thumbnail while the page is on its way, when that
     thumbnail is already held or asked for (no request of its own), and
     the page takes its place as soon as it is in. The browser keeps
     showing the thumbnail until the page is ready, so nothing flashes.
   pics.sweep()       lets go of every address no img on the page shows.
   pics.releaseAll()  lets go of everything; answers still on their way are
                      not drawn when they come.
   pics.held()        how many addresses are held (for tests).

   What a holder lets go is handed back to WorkKept (shared/work-kept.js),
   which holds every picture once for the whole page: a thumbnail stays in
   memory there for the next draw, tab or visit, within its limits, and a
   whole page is let go. A file two holders want is fetched once.
   WorkThumbs.forget() lets go of everything kept that no screen shows.

   Fetching ahead, for a screen the teacher is likely to open next:
   WorkThumbs.warm(cid, files)
     asks WorkKept for the thumbnail of each file that is neither kept nor
     on its way, and leaves it there for the next draw. Only what fits in
     the keep with nothing let go (WorkKept.room), never a whole page, and
     nothing in Demo Mode (its sample files are on the site already) or on a
     connection that asks to save data or is slow. Answers how many it asked.
   WorkThumbs.warmLater(cid, files)
     warm(cid, files()) in the browser's idle time (a short timeout where it
     has none). A second call before it runs takes its place, so only the
     latest screen's pictures are fetched ahead.

   The phone grader (teacher-mobile/grade-photos.js) uses it too. Other
   screens that show work today load their pictures their own way (the
   grader's work pane in teacher/page-assignments.js,
   teacher-mobile/add-work.js); they can move to this later. Nothing here calls the server. */
import { WorkKept } from './work-kept.js';

/** @typedef {import('./work-kept.js').KeptPicture} KeptPicture */
/** @typedef {{ id?: string, path?: string, thumb_path?: string } | null | undefined} WorkFile */
/** @typedef {(img: HTMLImageElement) => WorkFile} WorkLookup the file an img shows now */
/** @typedef {{ img: HTMLImageElement, lookup: WorkLookup }} WorkWaiter */
/** @typedef {{ pic: KeptPicture, imgs: HTMLImageElement[] }} WorkSlot */
/**
 * One screen's pictures.
 * @typedef {object} WorkHolder
 * @property {Record<string, WorkSlot>} mine key → the picture and the imgs here that show it
 * @property {Record<string, WorkWaiter[]>} waiting key → imgs asked for, answer not in yet
 * @property {Record<string, WorkWaiter[]>} early thumbnail key → imgs that show it until their page is in
 * @property {WeakSet<HTMLImageElement>} standing imgs showing a thumbnail until their page is in
 * @property {Array<() => void>} later thumbnails off screen, asked for once the ones on screen are in
 * @property {number} out asks not answered yet
 * @property {number} gen
 */

export const WorkThumbs = (function () {
  'use strict';

  const NEAR = 200; // px past the window's edge that still counts as on screen
  const WAVE_MS = 1500; // the thumbnails off screen wait no longer than this for the ones on screen

  /** @param {HTMLImageElement} img */
  function _which(img) {
    return img.getAttribute('data-work-which') === 'page' ? 'page' : 'thumb';
  }

  /**
   * @param {WorkFile} file
   * @param {string} which
   */
  function _address(file, which) {
    const a = file ? (which === 'thumb' ? file.thumb_path : file.path) : null;
    return typeof a === 'string' && a ? a : null;
  }

  /**
   * @param {string} cid
   * @param {WorkFile} file
   * @param {string} which
   */
  function _key(cid, file, which) {
    return [cid, which, file && file.id, _address(file, which)].join('|');
  }

  // An img waits once, by the lookup of the draw that asked last.
  /**
   * @param {WorkWaiter[]} list
   * @param {WorkWaiter} w
   */
  function _wait(list, w) {
    const old = list.find(function (one) {
      return one.img === w.img;
    });
    if (old) old.lookup = w.lookup;
    else list.push(w);
  }

  // Laid out, and wholly outside the window and the strip around it.
  /** @param {HTMLImageElement} img */
  function _offScreen(img) {
    if (typeof img.getBoundingClientRect !== 'function') return false;
    const r = img.getBoundingClientRect();
    const h = window.innerHeight || 0;
    const w = window.innerWidth || 0;
    if (!r || !(r.width > 0) || !(r.height > 0) || !h || !w) return false;
    return r.top > h + NEAR || r.bottom < -NEAR || r.left > w + NEAR || r.right < -NEAR;
  }

  /**
   * @param {WorkHolder} h
   * @param {WorkSlot} slot
   * @param {HTMLImageElement} img
   * @param {boolean} [standIn]
   */
  function _show(h, slot, img, standIn) {
    img.setAttribute('src', slot.pic.page.url);
    // The imgs of an earlier draw are gone from the page.
    slot.imgs = slot.imgs.filter(function (one) {
      return one !== img && one.isConnected;
    });
    slot.imgs.push(img);
    if (standIn) h.standing.add(img);
    else h.standing.delete(img);
  }

  // The img shows its own picture: nothing more to do for it.
  /**
   * @param {WorkHolder} h
   * @param {HTMLImageElement} img
   */
  function _done(h, img) {
    return !!img.getAttribute('src') && !h.standing.has(img);
  }

  // This holder's own hold on a picture the page has.
  /**
   * @param {WorkHolder} h
   * @param {string} key
   * @param {KeptPicture} pic
   */
  function _slot(h, key, pic) {
    if (!h.mine[key]) {
      WorkKept.take(pic);
      h.mine[key] = { pic: pic, imgs: [] };
    }
    return h.mine[key];
  }

  // The thumbnail while the page is on its way, if it is kept or asked for already.
  /**
   * @param {WorkHolder} h
   * @param {string} cid
   * @param {WorkWaiter} w
   * @param {WorkFile} file
   */
  function _standIn(h, cid, w, file) {
    if (w.img.getAttribute('src') || !_address(file, 'thumb')) return;
    const key = _key(cid, file, 'thumb');
    const pic = WorkKept.have(key);
    if (h.mine[key] || pic)
      return _show(h, h.mine[key] || _slot(h, key, /** @type {KeptPicture} */ (pic)), w.img, true);
    if (!h.waiting[key]) return;
    h.early[key] = h.early[key] || [];
    _wait(h.early[key], w);
  }

  // An answer: drawn in each img that asked and still wants that file.
  /**
   * @param {WorkHolder} h
   * @param {number} gen
   * @param {string} cid
   * @param {string} which
   * @param {string} key
   * @param {KeptPicture | null} pic
   */
  function _answer(h, gen, cid, which, key, pic) {
    if (gen !== h.gen) return; // let go of everything since it was asked: no img takes it
    const waiters = h.waiting[key] || [];
    const standIns = h.early[key] || [];
    delete h.waiting[key];
    delete h.early[key];
    h.out--;
    if (!pic) return;
    const slot = h.mine[key] || { pic: pic, imgs: [] };
    const still = function (/** @type {WorkWaiter} */ w) {
      const now = w.lookup(w.img);
      return w.img.isConnected && !!_address(now, which) && _key(cid, now, which) === key;
    };
    waiters.forEach(function (w) {
      if (!_done(h, w.img) && _which(w.img) === which && still(w)) _show(h, slot, w.img);
    });
    // A thumbnail standing in for a page not in yet.
    standIns.forEach(function (w) {
      if (!w.img.getAttribute('src') && still(w)) _show(h, slot, w.img, true);
    });
    if (!slot.imgs.length || h.mine[key]) return; // one no img took stays with WorkKept, or is let go there
    WorkKept.take(pic);
    h.mine[key] = slot;
  }

  /**
   * @param {WorkHolder} h
   * @param {string} cid
   * @param {WorkFile} file
   * @param {string} which
   * @param {string} key
   */
  function _ask(h, cid, file, which, key) {
    const gen = h.gen;
    h.out++;
    const open = function () {
      return openStudentWorkPage(cid, file, which);
    };
    WorkKept.ask(key, cid, which === 'thumb', open, function (pic) {
      _answer(h, gen, cid, which, key, pic);
      _next(h, false);
    });
  }

  // The thumbnails off screen, once the ones on screen are in.
  /**
   * @param {WorkHolder} h
   * @param {boolean} now
   */
  function _next(h, now) {
    if (!h.later.length || (h.out > 0 && !now)) return;
    h.later.splice(0).forEach(function (ask) {
      ask();
    });
  }

  /**
   * @param {WorkHolder} h
   * @param {Element | null | undefined} root
   * @param {string} cid
   * @param {WorkLookup} lookup
   */
  function _fill(h, root, cid, lookup) {
    if (!root || typeof lookup !== 'function' || typeof openStudentWorkPage !== 'function') return;
    /** @type {Array<[WorkWaiter, WorkFile]>} */
    const first = [];
    const before = h.later.length;
    Array.prototype.forEach.call(
      root.querySelectorAll('img[data-work-pic]'),
      function (/** @type {HTMLImageElement} */ img) {
        if (_done(h, img)) return;
        const which = _which(img);
        const file = lookup(img);
        if (!_address(file, which)) return;
        const key = _key(cid, file, which);
        const pic = h.mine[key] ? null : WorkKept.have(key);
        if (h.mine[key] || pic) return _show(h, h.mine[key] || _slot(h, key, /** @type {KeptPicture} */ (pic)), img);
        const w = { img: img, lookup: lookup };
        if (which === 'page' && img.getAttribute('data-work-first') === 'thumb') first.push([w, file]);
        if (h.waiting[key]) return _wait(h.waiting[key], w);
        h.waiting[key] = [w];
        const ask = _ask.bind(null, h, cid, file, which, key);
        if (which === 'thumb' && !WorkKept.asked(key) && _offScreen(img)) h.later.push(ask);
        else ask();
      },
    );
    // Once every img has asked, so a thumbnail asked for further down counts too.
    first.forEach(function (pair) {
      _standIn(h, cid, pair[0], pair[1]);
    });
    _next(h, false);
    if (h.later.length > before) setTimeout(_next, WAVE_MS, h, true);
  }

  /** @param {WorkHolder} h */
  function _sweep(h) {
    Object.keys(h.mine).forEach(function (key) {
      const slot = h.mine[key];
      slot.imgs = slot.imgs.filter(function (img) {
        return img.isConnected && img.getAttribute('src') === slot.pic.page.url;
      });
      if (slot.imgs.length) return;
      delete h.mine[key];
      WorkKept.drop(slot.pic);
    });
  }

  /** @param {WorkHolder} h */
  function _releaseAll(h) {
    h.gen++;
    Object.keys(h.mine).forEach(function (key) {
      WorkKept.drop(h.mine[key].pic);
    });
    h.mine = {};
    h.waiting = {};
    h.early = {};
    h.later = [];
    h.out = 0;
  }

  // Nothing to fetch ahead: Demo Mode, or a connection that should be spared.
  /** @param {string} cid */
  function _noAhead(cid) {
    if (!cid || (typeof window.isDemoMode === 'function' && window.isDemoMode())) return true;
    const c = /** @type {{ saveData?: boolean, effectiveType?: string } | undefined} */ (
      /** @type {{ connection?: object }} */ (navigator).connection
    );
    return !!c && (!!c.saveData || /(^|-)2g$/.test(c.effectiveType || ''));
  }

  /**
   * @param {string} cid
   * @param {WorkFile[]} files
   */
  function warm(cid, files) {
    if (_noAhead(cid)) return 0;
    const room = WorkKept.room();
    let asked = 0;
    (files || []).forEach(function (file) {
      if (asked >= room || !_address(file, 'thumb')) return;
      const key = _key(cid, file, 'thumb');
      if (WorkKept.have(key) || WorkKept.asked(key)) return;
      asked++;
      const open = function () {
        return openStudentWorkPage(cid, file, 'thumb');
      };
      WorkKept.ask(key, cid, true, open, function () {});
    });
    return asked;
  }

  /** @type {(() => void) | null} */
  let ahead = null; // calls off the fetch ahead not run yet
  /**
   * @param {string} cid
   * @param {() => WorkFile[]} files
   */
  function warmLater(cid, files) {
    if (ahead) ahead();
    ahead = null;
    if (_noAhead(cid)) return;
    const run = function () {
      ahead = null;
      warm(cid, files());
    };
    if (typeof window.requestIdleCallback === 'function') {
      const idle = window.requestIdleCallback(run, { timeout: 3000 });
      ahead = function () {
        window.cancelIdleCallback(idle);
      };
    } else {
      const t = setTimeout(run, 300);
      ahead = function () {
        clearTimeout(t);
      };
    }
  }

  function holder() {
    /** @type {WorkHolder} */
    const h = { mine: {}, waiting: {}, early: {}, standing: new WeakSet(), later: [], out: 0, gen: 0 };
    return {
      fill: /** @type {(root: Element | null | undefined, cid: string, lookup: WorkLookup) => void} */ (
        _fill.bind(null, h)
      ),
      sweep: _sweep.bind(null, h),
      releaseAll: _releaseAll.bind(null, h),
      held: function () {
        return Object.keys(h.mine).length;
      },
    };
  }

  return { holder: holder, warm: warm, warmLater: warmLater, forget: WorkKept.forget, kept: WorkKept.stats };
})();

window.WorkThumbs = WorkThumbs; // bridge until the classic files that read it import it
