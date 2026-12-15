// @ts-check
/* ── work-kept.js — the pictures of student work this page has in memory ──
   Colin, Dec 10 2026: a student's Work tab with 34 pieces sat grey. The
   logs showed the same 34 thumbnails fetched three times in 15 seconds:
   each screen kept its own pictures and let them go on every redraw, tab
   switch and visit, so the next draw fetched them all again.

   Every picture a screen shows through WorkThumbs (shared/work-thumbs.js)
   is held here once, whichever screen asked, and a file is never fetched
   twice at once. A thumbnail no screen shows any more stays, so the next
   draw that wants it has it at once and asks the server for nothing.

   What is kept, and for how long:
   - In this page's memory only. Nothing here is written to localStorage,
     IndexedDB, the Cache API or the browser's HTTP cache; a reload or a
     closed tab starts with nothing.
   - Thumbnails only. A whole page is held while a screen shows it and let
     go when the last one stops, as before.
   - At most LIMITS.pictures pictures and LIMITS.bytes bytes; past either,
     the thumbnail let go longest ago goes first. One on screen is never
     taken away.
   - A thumbnail no screen has shown for LIMITS.idleMs is let go.
   - One class at a time: asking for a picture of another class lets go of
     every thumbnail of the class before that no screen shows.
   - Leaving the page (signing out ends by leaving it) lets go of them all.

   WorkKept.have(key)    the picture kept under key, or null.
   WorkKept.asked(key)   true while key is asked for and not answered.
   WorkKept.ask(key, cid, thumb, open, done)
     done(picture or null), at once when it is kept. Otherwise open() is
     called, once however many ask before it answers; it gives a Promise of
     { url, release, bytes } or null (data.js's openStudentWorkPage). An
     ask with no answer after 30 seconds is taken to have hung: the next
     ask for that file opens it again, and the late answer is let go.
   WorkKept.take(picture), WorkKept.drop(picture)
     a screen starts and stops showing it. A picture nobody took when its
     answer came is treated as dropped.
   WorkKept.forget()     lets go of every picture no screen shows; one still
                         shown goes when its screen drops it.
   WorkKept.stats()      { pictures, idle, bytes } (tests, and a look at memory).
   WorkKept.room()       how many more thumbnails of the usual size fit, counting
                         those on their way, before any kept one is let go: a
                         fetch ahead (WorkThumbs.warm) asks for no more.

   Nothing here calls the server or touches the page. */

/**
 * What openStudentWorkPage answers.
 * @typedef {object} WorkPicture
 * @property {string} url
 * @property {() => void} release
 * @property {number} [bytes]
 */
/**
 * @typedef {object} KeptPicture
 * @property {string} key
 * @property {string} cid
 * @property {boolean} thumb
 * @property {WorkPicture} page
 * @property {number} bytes
 * @property {number} users  screens showing it now
 * @property {number} idleAt when the last screen let it go
 * @property {boolean} gone  let go, or forgotten while shown: let go when its last screen drops it
 */
/** @typedef {(picture: KeptPicture | null) => void} WorkAnswer */

export const WorkKept = (function () {
  'use strict';

  const LIMITS = Object.freeze({ pictures: 400, bytes: 16 * 1024 * 1024, idleMs: 10 * 60 * 1000 });
  // An address the browser made for bytes it holds, of a size nobody said: a thumbnail's usual size.
  const GUESS = 48 * 1024;

  /** @type {Map<string, KeptPicture>} */
  const kept = new Map(); // key → picture; one let go moves to the end, so the first idle one is the oldest
  // An ask this old has likely hung (a request that never ends): the next ask for the file opens it again.
  const STALE_MS = 30 * 1000;
  /** @typedef {{ at: number, waiting: WorkAnswer[] }} WorkAsk */
  /** @type {Map<string, WorkAsk>} */
  const asking = new Map(); // key → the ask on its way, and who waits for its answer
  let klass = ''; // the class whose thumbnails are kept
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;

  /** @param {KeptPicture} pic */
  function _release(pic) {
    if (kept.get(pic.key) === pic) kept.delete(pic.key);
    pic.gone = true;
    pic.page.release();
  }

  /** @param {WorkPicture} page */
  function _bytes(page) {
    if (typeof page.bytes === 'number' && page.bytes >= 0) return page.bytes;
    return /^blob:/.test(page.url) ? GUESS : 0; // a shipped sample file holds nothing here
  }

  // Past a limit, the thumbnails let go longest ago go first.
  function _trim() {
    let count = kept.size;
    let bytes = 0;
    kept.forEach(function (pic) {
      bytes += pic.bytes;
    });
    kept.forEach(function (pic) {
      if (pic.users || (count <= LIMITS.pictures && bytes <= LIMITS.bytes)) return;
      count--;
      bytes -= pic.bytes;
      _release(pic);
    });
  }

  // One timer, set for the thumbnail let go longest ago.
  function _watch() {
    if (timer) return;
    let oldest = Infinity;
    kept.forEach(function (pic) {
      if (!pic.users && pic.idleAt < oldest) oldest = pic.idleAt;
    });
    if (oldest === Infinity) return;
    timer = setTimeout(_expire, Math.max(1000, oldest + LIMITS.idleMs - Date.now()));
    // A test run does not wait for it.
    const t = /** @type {{ unref?: () => void }} */ (/** @type {unknown} */ (timer));
    if (typeof t.unref === 'function') t.unref();
  }

  function _expire() {
    timer = null;
    const now = Date.now();
    kept.forEach(function (pic) {
      if (!pic.users && now - pic.idleAt >= LIMITS.idleMs) _release(pic);
    });
    _watch();
  }

  // No screen shows it any more.
  /** @param {KeptPicture} pic */
  function _idle(pic) {
    if (!pic.thumb || pic.gone || pic.cid !== klass) return _release(pic);
    pic.idleAt = Date.now();
    kept.delete(pic.key);
    kept.set(pic.key, pic);
    _trim();
    _watch();
  }

  /** @param {string} cid */
  function _class(cid) {
    if (cid === klass) return;
    klass = cid;
    kept.forEach(function (pic) {
      if (!pic.users && pic.cid !== cid) _release(pic);
    });
  }

  /**
   * @param {WorkAsk} mine
   * @param {string} key
   * @param {string} cid
   * @param {boolean} thumb
   * @param {WorkPicture | null | undefined} page
   */
  function _answer(mine, key, cid, thumb, page) {
    // Asked again since, because this one took too long: the newer ask answers.
    if (asking.get(key) !== mine) return void (page && page.release());
    asking.delete(key);
    /** @type {KeptPicture | null} */
    let pic = null;
    if (page) {
      pic = {
        key: key,
        cid: cid,
        thumb: thumb,
        page: page,
        bytes: _bytes(page),
        users: 0,
        idleAt: Date.now(),
        gone: false,
      };
      kept.set(key, pic);
    }
    mine.waiting.forEach(function (done) {
      done(pic);
    });
    if (pic && !pic.users) _idle(pic);
    else if (pic) _trim(); // one more on screen: an idle one makes room
  }

  /**
   * @param {string} key
   * @param {string} cid
   * @param {boolean} thumb
   * @param {() => Promise<WorkPicture | null | undefined>} open
   * @param {WorkAnswer} done
   */
  function ask(key, cid, thumb, open, done) {
    _class(cid);
    const got = kept.get(key);
    if (got) return done(got);
    const old = asking.get(key);
    if (old && Date.now() - old.at < STALE_MS) return void old.waiting.push(done);
    const mine = { at: Date.now(), waiting: (old ? old.waiting : []).concat(done) };
    asking.set(key, mine);
    /** @type {Promise<WorkPicture | null | undefined>} */
    let answer;
    try {
      answer = Promise.resolve(open());
    } catch (e) {
      answer = Promise.resolve(null);
    }
    answer.then(
      function (page) {
        _answer(mine, key, cid, thumb, page);
      },
      function () {
        _answer(mine, key, cid, thumb, null);
      },
    );
  }

  /** @param {KeptPicture} pic */
  function drop(pic) {
    if (!pic.users) return; // dropped already
    pic.users--;
    if (!pic.users) _idle(pic);
  }

  function forget() {
    kept.forEach(function (pic) {
      if (!pic.users) return _release(pic);
      pic.gone = true;
      kept.delete(pic.key);
    });
    if (timer) clearTimeout(timer);
    timer = null;
    klass = '';
  }

  function stats() {
    const s = { pictures: kept.size, idle: 0, bytes: 0 };
    kept.forEach(function (pic) {
      s.bytes += pic.bytes;
      if (!pic.users) s.idle++;
    });
    return s;
  }

  function room() {
    const s = stats();
    const byBytes = Math.floor((LIMITS.bytes - s.bytes) / GUESS);
    return Math.max(0, Math.min(LIMITS.pictures - s.pictures, byBytes) - asking.size);
  }

  // Leaving the page, as signing out does (shared/supabase.js signOut ends at the sign-in page).
  window.addEventListener('pagehide', forget);

  return {
    LIMITS: LIMITS,
    /** @param {string} key */
    have: function (key) {
      return kept.get(key) || null;
    },
    /** @param {string} key */
    asked: function (key) {
      return asking.has(key);
    },
    ask: ask,
    /** @param {KeptPicture} pic */
    take: function (pic) {
      pic.users++;
    },
    drop: drop,
    forget: forget,
    stats: stats,
    room: room,
  };
})();
