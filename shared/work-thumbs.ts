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
import { WorkKept } from './work-kept.ts';

export type KeptPicture = import('./work-kept.ts').KeptPicture;
export type WorkFile = { id?: string; path?: string; thumb_path?: string } | null | undefined;
// the file an img shows now
export type WorkLookup = (img: HTMLImageElement) => WorkFile;
export type WorkWaiter = { img: HTMLImageElement; lookup: WorkLookup };
export type WorkSlot = { pic: KeptPicture; imgs: HTMLImageElement[] };
/**
 * One screen's pictures.
 */
export interface WorkHolder {
  mine: Record<string, WorkSlot>;
  waiting: Record<string, WorkWaiter[]>;
  early: Record<string, WorkWaiter[]>;
  standing: WeakSet<HTMLImageElement>;
  later: Array<() => void>;
  out: number;
  gen: number;
}

export const WorkThumbs = (function () {
  'use strict';

  const NEAR = 200; // px past the window's edge that still counts as on screen
  const WAVE_MS = 1500; // the thumbnails off screen wait no longer than this for the ones on screen

  function _which(img: HTMLImageElement) {
    return img.getAttribute('data-work-which') === 'page' ? 'page' : 'thumb';
  }

  function _address(file: WorkFile, which: string) {
    const a = file ? (which === 'thumb' ? file.thumb_path : file.path) : null;
    return typeof a === 'string' && a ? a : null;
  }

  function _key(cid: string, file: WorkFile, which: string) {
    return [cid, which, file && file.id, _address(file, which)].join('|');
  }

  // An img waits once, by the lookup of the draw that asked last.
  function _wait(list: WorkWaiter[], w: WorkWaiter) {
    const old = list.find(function (one) {
      return one.img === w.img;
    });
    if (old) old.lookup = w.lookup;
    else list.push(w);
  }

  // Laid out, and wholly outside the window and the strip around it.
  function _offScreen(img: HTMLImageElement) {
    if (typeof img.getBoundingClientRect !== 'function') return false;
    const r = img.getBoundingClientRect();
    const h = window.innerHeight || 0;
    const w = window.innerWidth || 0;
    if (!r || !(r.width > 0) || !(r.height > 0) || !h || !w) return false;
    return r.top > h + NEAR || r.bottom < -NEAR || r.left > w + NEAR || r.right < -NEAR;
  }

  function _show(h: WorkHolder, slot: WorkSlot, img: HTMLImageElement, standIn?: boolean) {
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
  function _done(h: WorkHolder, img: HTMLImageElement) {
    return !!img.getAttribute('src') && !h.standing.has(img);
  }

  // This holder's own hold on a picture the page has.
  function _slot(h: WorkHolder, key: string, pic: KeptPicture) {
    if (!h.mine[key]) {
      WorkKept.take(pic);
      h.mine[key] = { pic: pic, imgs: [] };
    }
    return h.mine[key];
  }

  // The thumbnail while the page is on its way, if it is kept or asked for already.
  function _standIn(h: WorkHolder, cid: string, w: WorkWaiter, file: WorkFile) {
    if (w.img.getAttribute('src') || !_address(file, 'thumb')) return;
    const key = _key(cid, file, 'thumb');
    const pic = WorkKept.have(key);
    if (h.mine[key] || pic) return _show(h, h.mine[key] || _slot(h, key, pic as KeptPicture), w.img, true);
    if (!h.waiting[key]) return;
    h.early[key] = h.early[key] || [];
    _wait(h.early[key], w);
  }

  // An answer: drawn in each img that asked and still wants that file.
  function _answer(h: WorkHolder, gen: number, cid: string, which: string, key: string, pic: KeptPicture | null) {
    if (gen !== h.gen) return; // let go of everything since it was asked: no img takes it
    const waiters = h.waiting[key] || [];
    const standIns = h.early[key] || [];
    delete h.waiting[key];
    delete h.early[key];
    h.out--;
    if (!pic) return;
    const slot = h.mine[key] || { pic: pic, imgs: [] };
    const still = function (w: WorkWaiter) {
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

  function _ask(h: WorkHolder, cid: string, file: WorkFile, which: string, key: string) {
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
  function _next(h: WorkHolder, now: boolean) {
    if (!h.later.length || (h.out > 0 && !now)) return;
    h.later.splice(0).forEach(function (ask) {
      ask();
    });
  }

  function _fill(h: WorkHolder, root: Element | null | undefined, cid: string, lookup: WorkLookup) {
    if (!root || typeof lookup !== 'function' || typeof openStudentWorkPage !== 'function') return;
    const first: Array<[WorkWaiter, WorkFile]> = [];
    const before = h.later.length;
    Array.prototype.forEach.call(root.querySelectorAll('img[data-work-pic]'), function (img: HTMLImageElement) {
      if (_done(h, img)) return;
      const which = _which(img);
      const file = lookup(img);
      if (!_address(file, which)) return;
      const key = _key(cid, file, which);
      const pic = h.mine[key] ? null : WorkKept.have(key);
      if (h.mine[key] || pic) return _show(h, h.mine[key] || _slot(h, key, pic as KeptPicture), img);
      const w = { img: img, lookup: lookup };
      if (which === 'page' && img.getAttribute('data-work-first') === 'thumb') first.push([w, file]);
      if (h.waiting[key]) return _wait(h.waiting[key], w);
      h.waiting[key] = [w];
      const ask = _ask.bind(null, h, cid, file, which, key);
      if (which === 'thumb' && !WorkKept.asked(key) && _offScreen(img)) h.later.push(ask);
      else ask();
    });
    // Once every img has asked, so a thumbnail asked for further down counts too.
    first.forEach(function (pair) {
      _standIn(h, cid, pair[0], pair[1]);
    });
    _next(h, false);
    if (h.later.length > before) setTimeout(_next, WAVE_MS, h, true);
  }

  function _sweep(h: WorkHolder) {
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

  function _releaseAll(h: WorkHolder) {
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
  function _noAhead(cid: string) {
    if (!cid || (typeof window.isDemoMode === 'function' && window.isDemoMode())) return true;
    const c = (navigator as { connection?: object }).connection as
      { saveData?: boolean; effectiveType?: string } | undefined;
    return !!c && (!!c.saveData || /(^|-)2g$/.test(c.effectiveType || ''));
  }

  function warm(cid: string, files: WorkFile[]) {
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

  let ahead: (() => void) | null = null; // calls off the fetch ahead not run yet
  function warmLater(cid: string, files: () => WorkFile[]) {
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
    const h: WorkHolder = { mine: {}, waiting: {}, early: {}, standing: new WeakSet(), later: [], out: 0, gen: 0 };
    return {
      fill: _fill.bind(null, h) as (root: Element | null | undefined, cid: string, lookup: WorkLookup) => void,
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
