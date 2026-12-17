// @ts-check
/* work-glance.js — See the Work's glance: the student's first pages by the button. Moved from shared/work-wall.js
   on 2026-11-30 with scripts/split/cut.mjs, as text, unchanged. WorkWall hands
   over what this file uses through configure(). It loads before work-wall.js. */
export const WorkGlance = (function () {
  'use strict';

  /* Handed over by WorkWall (configure). */
  /** @type {(sub: FvWorkSubmission | null | undefined) => FvWorkFile[]} */
  var _pages;
  /** @param {{ _pages: (sub: FvWorkSubmission | null | undefined) => FvWorkFile[] }} h */
  function configure(h) {
    if ('_pages' in h) _pages = h._pages;
  }

  /* The glance: the student's first pages (two at most) in a card by the
     See the Work button while the pointer rests on it or it has focus. It
     takes no clicks and no focus, and goes when the pointer or focus
     leaves, on a click, a scroll or Escape, and when the row is drawn
     again.

     It is meant to be there the moment the pointer arrives:
     - when the pointer first comes into an open card, the thumbnails of
       every row's first pages are fetched (small: about 20 KB each), the
       links for all of them signed in one request (openStudentWorkPage
       batches the links asked for in one turn);
     - when the pointer comes onto a button, its full pages start at once,
       and the card shows after a tenth of a second with the thumbnail,
       then the full page as soon as it is in;
     - pictures are kept in this tab's memory, the most recent 240
       thumbnails and 16 full pages, for ten minutes at most, so a second
       look fetches nothing. Nothing is written to the device. */
  var GLANCE_WAIT = 100; // ms the pointer rests before the card shows
  var GLANCE_WIDE = 340; // px, a page's width in the card
  /** @type {Record<string, number>} */
  var GLANCE_MAX = { thumb: 240, page: 16 }; // pictures kept in memory, of each size
  var GLANCE_AGE = 10 * 60 * 1000; // ms a kept picture is used for
  /** @type {{ btn: Element, el: HTMLElement } | null} */ var _glance = null; // { btn, el, shown, cid }
  /** @type {number | null} */ var _glanceTimer = null;
  /** @type {Document | null} */ var _glanceDoc = null;
  var _glanceKept = new Map(); // which|path -> { which, at, page: { url, release } | null | undefined, wait: Promise }
  var _glanceWarmed = typeof WeakSet === 'function' ? new WeakSet() : null; // the buttons whose thumbnails are asked for
  /** @param {Event} e */
  function _glanceBtn(e) {
    return e.target && /** @type {Element} */ (e.target).closest
      ? /** @type {Element} */ (e.target).closest('.rsg-see-work')
      : null;
  }
  // The pages a button's glance shows: the student's, or their group's, first two.
  /** @param {Element} btn */
  function _glancePages(btn) {
    var cid = /** @type {string} */ (btn.getAttribute('data-cid'));
    var aid = /** @type {string} */ (btn.getAttribute('data-aid'));
    var sid = /** @type {string} */ (btn.getAttribute('data-sid'));
    var sub = getStudentSubmission(cid, sid, aid);
    if (!sub && typeof getGroupSubmissions === 'function') sub = getGroupSubmissions(cid, sid, aid)[0] || null;
    // Writing is the first page, a letter page's shape with no picture to fetch (shared/writing-work.js).
    var pages = /** @type {FvWorkFile[]} */ (
      WritingWork.has(sub) ? [{ writing: sub, width: 8.5, height: 11 }] : []
    ).concat(_pages(sub));
    return { cid: cid, all: pages, shown: pages.slice(0, 2) };
  }
  /** @param {string} which @param {FvWorkFile} f */
  function _glanceKey(which, f) {
    var path = which === 'thumb' ? f.thumb_path : f.path;
    return path ? which + '|' + path : null;
  }
  // A kept picture, or one asked for now: { page, wait }. Its address is let go when it is pushed out.
  /** @param {string} cid @param {FvWorkFile} f @param {string} which */
  function _glanceGet(cid, f, which) {
    var key = _glanceKey(which, f);
    if (!key) return null;
    var kept = _glanceKept.get(key);
    if (kept && Date.now() - kept.at > GLANCE_AGE) {
      _glanceDrop(key, kept);
      kept = null;
    }
    if (kept) {
      // The most recently used goes last, and is pushed out last.
      _glanceKept.delete(key);
      _glanceKept.set(key, kept);
      return kept;
    }
    var entry = {
      which: which,
      at: Date.now(),
      page: /** @type {{ url: string, release(): void } | null | undefined} */ (undefined),
      wait: /** @type {Promise<unknown> | null} */ (null),
    };
    entry.wait = openStudentWorkPage(cid, f, which).then(
      function (page) {
        entry.page = page || null;
        if (_glanceKept.get(key) !== entry && page && page.release) page.release();
        return entry.page;
      },
      function () {
        entry.page = null;
        return null;
      },
    );
    _glanceKept.set(key, entry);
    _glanceTrim(which);
    return entry;
  }
  /** @param {string} key @param {{ page?: { url: string, release(): void } | null | undefined }} entry */
  function _glanceDrop(key, entry) {
    _glanceKept.delete(key);
    if (entry.page && /** @type {{ release?: () => void }} */ (entry.page).release) {
      var page = entry.page;
      // Not while the card shows it: it is let go when it is pushed out again.
      if (!(_glance && _glance.el.querySelector('img[src="' + page.url + '"]'))) page.release();
    }
  }
  /** @param {string} which */
  function _glanceTrim(which) {
    var n = 0;
    _glanceKept.forEach(function (e) {
      if (e.which === which) n++;
    });
    if (n <= GLANCE_MAX[which]) return;
    var over = n - GLANCE_MAX[which];
    Array.from(_glanceKept.entries()).some(function (pair) {
      if (pair[1].which !== which) return false;
      _glanceDrop(pair[0], pair[1]);
      return --over <= 0;
    });
  }
  // The thumbnails of every See the Work in an open card, the first time the pointer comes into it.
  /** @param {Element} card */
  function _glanceWarm(card) {
    if (!card || !card.querySelectorAll) return;
    Array.prototype.forEach.call(card.querySelectorAll('.rsg-see-work'), function (btn) {
      if (_glanceWarmed) {
        if (_glanceWarmed.has(btn)) return;
        _glanceWarmed.add(btn);
      }
      var p = _glancePages(btn);
      p.shown.forEach(function (f) {
        _glanceGet(p.cid, f, 'thumb');
      });
    });
  }
  function _glanceWire() {
    if (typeof document === 'undefined' || _glanceDoc === document || !document.addEventListener) return;
    _glanceDoc = document;
    // In the capture phase: the grid stops a row's events before they reach the document.
    document.addEventListener(
      'mouseover',
      function (e) {
        var btn = _glanceBtn(e);
        if (!btn) {
          var card =
            /** @type {Element} */ (e.target) && /** @type {Element} */ (e.target).closest
              ? /** @type {Element} */ (e.target).closest('.assess-card.open')
              : null;
          if (card) _glanceWarm(card);
          return _glance && _glanceHide();
        }
        if (_glance && _glance.btn === btn) return;
        clearTimeout(/** @type {number} */ (_glanceTimer));
        // The full pages start now; the card shows when the pointer has rested.
        var p = _glancePages(btn);
        p.shown.forEach(function (f) {
          _glanceGet(p.cid, f, 'thumb');
          _glanceGet(p.cid, f, 'page');
        });
        _glanceTimer = setTimeout(function () {
          // Still there and still under the pointer: the page may have scrolled meanwhile.
          if (/** @type {Element} */ (btn).isConnected && /** @type {Element} */ (btn).matches(':hover'))
            _glanceShow(/** @type {Element} */ (btn));
        }, GLANCE_WAIT);
      },
      true,
    );
    document.addEventListener(
      'mouseout',
      function (e) {
        if (_glanceBtn(e)) _glanceHide();
      },
      true,
    );
    document.addEventListener(
      'focusin',
      function (e) {
        var btn = _glanceBtn(e);
        if (btn) _glanceShow(btn);
      },
      true,
    );
    document.addEventListener('focusout', _glanceHide, true);
    document.addEventListener('click', _glanceHide, true);
    // A scroll takes the card off; a card still waiting to show is checked when its time comes.
    document.addEventListener('scroll', _glanceOff, true);
    document.addEventListener(
      'keydown',
      function (e) {
        if (e.key === 'Escape') _glanceHide();
      },
      true,
    );
  }
  function _glanceHide() {
    clearTimeout(/** @type {number} */ (_glanceTimer));
    _glanceOff();
  }
  function _glanceOff() {
    if (!_glance) return;
    _glance.el.remove();
    _glance = null;
  }
  // The sharpest picture there is for page `i` of the card on screen: the full page, else its thumbnail.
  /** @param {HTMLElement} el @param {number} i @param {FvWorkFile} f @param {string} cid */
  function _glancePaint(el, i, f, cid) {
    var img = el.querySelector('img[data-page="' + i + '"]');
    if (!img) return;
    var page = _glanceGet(cid, f, 'page');
    var thumb = _glanceGet(cid, f, 'thumb');
    var put = function (/** @type {{ page?: { url: string } | null } | null} */ entry, /** @type {boolean} */ sharp) {
      if (!entry || !entry.page || !(_glance && _glance.el === el)) return;
      if (!sharp && /** @type {Element} */ (img).getAttribute('data-sharp') === '1') return;
      /** @type {Element} */ (img).setAttribute('src', entry.page.url);
      if (sharp) /** @type {Element} */ (img).setAttribute('data-sharp', '1');
    };
    if (page && page.page) return put(page, true);
    if (thumb && thumb.page) put(thumb, false);
    else if (thumb && thumb.wait)
      thumb.wait.then(function () {
        put(thumb, false);
      });
    if (page && page.wait)
      page.wait.then(function () {
        put(page, true);
      });
  }
  /** @param {Element} btn */
  function _glanceShow(btn) {
    _glanceHide();
    var p = _glancePages(btn);
    var cid = p.cid;
    if (!p.all.length) return;
    var shown = p.shown;
    // A page keeps its shape, and the card fits the window.
    /** @type {{ innerWidth?: number, innerHeight?: number }} */
    var win = typeof window !== 'undefined' ? window : {};
    var roomW = (win.innerWidth || 1280) - 24;
    var roomH = (win.innerHeight || 800) - 24;
    var shape = function (/** @type {FvWorkFile} */ f) {
      return /** @type {import('../types/strict/L0-04').SizedPage} */ (f).width > 0 &&
        /** @type {import('../types/strict/L0-04').SizedPage} */ (f).height > 0
        ? /** @type {import('../types/strict/L0-04').SizedPage} */ (f).height /
            /** @type {import('../types/strict/L0-04').SizedPage} */ (f).width
        : 11 / 8.5;
    };
    var tall = Math.max.apply(null, shown.map(shape));
    var wide = Math.floor(
      Math.min(GLANCE_WIDE, (roomW - 16 - 8 * (shown.length - 1)) / shown.length, (roomH - 48) / tall),
    );
    var more = p.all.length - shown.length;
    var el = document.createElement('div');
    el.className = 'ww-glance';
    el.setAttribute('aria-hidden', 'true');
    // html-safe: numbers we worked out and fixed words; no name or title is written
    el.innerHTML =
      '<div class="ww-glance-pages">' +
      shown
        .map(function (f, i) {
          if (f.writing) return WritingWork.glanceHtml(f.writing, wide, Math.round(wide * shape(f)));
          return (
            '<img class="ww-glance-img" data-page="' +
            i +
            '" alt="" width="' +
            wide +
            '" height="' +
            Math.round(wide * shape(f)) +
            '">'
          );
        })
        .join('') +
      '</div>' +
      (more > 0 ? '<div class="ww-glance-more">' + (more === 1 ? '1 more page' : more + ' more pages') + '</div>' : '');
    _glance = { btn: btn, el: el };
    // The pictures first, so one already kept is in place when the card is first painted.
    shown.forEach(function (f, i) {
      _glancePaint(el, i, f, cid);
    });
    document.body.appendChild(el);
    // Under the button, or over it when there is more room there; kept inside the window.
    var at = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { left: 0, top: 0, bottom: 0 };
    var box = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 0, height: 0 };
    var below = roomH + 24 - at.bottom - 8;
    var top = below >= box.height + 12 || below >= at.top ? at.bottom + 8 : at.top - 8 - box.height;
    el.style.left = Math.max(12, Math.min(at.left, roomW + 12 - box.width)) + 'px';
    el.style.top = Math.max(12, Math.min(top, roomH + 12 - box.height)) + 'px';
  }

  return {
    configure: configure,
    _glanceWire: _glanceWire,
  };
})();

window.WorkGlance = WorkGlance; // bridge until the classic files that read it import it
