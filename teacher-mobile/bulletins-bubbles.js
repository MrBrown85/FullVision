// @ts-check
/* bulletins-bubbles.js — the teacher's Bulletins feed on the phone, drawn as
   the students' bubbles (the Teacher Bulletins Board, option B; Colin, Dec 6
   2026; docs/decisions/2026-12-06-teacher-bulletins-bubbles.md).

   Each bulletin is drawn by the student page's own code (s/bulletins-view.js),
   as Preview as Student draws it: every one seen, the reaction buttons the
   students' and pressed by nobody. Oldest at the top under day headings, the
   active reminder's amber bar held under the top bar, as on the student page.
   Under each bubble is the teacher's own line: "8 Not Seen" (a tap opens who
   has seen it, teacher-mobile/tab-bulletins.js) and, with Reactions on, the
   desktop's words for the counts ("14 Got It · 2 Have a Question",
   bulletinReactionText). One still on this phone says Not Sent Yet, with Take
   It Back. Nothing about one student is ever drawn on a bubble.

   Drawn in place: a bubble that did not change is left as it is, so its
   pictures stay; the line under it changes alone; one that came in glides up
   (Reduce Motion: fades). The feed opens at its newest, at the bottom, with
   Post a Photo and Write a Bulletin under it; a feed already scrolled is left
   where it is. A page of a file opens full size in a sheet. */
/** @type {any} */ (window).MBulletinBubbles = (function () {
  'use strict';

  /** @type {any} */
  var W = window;
  var V = W.StudentBulletinsView;
  var MM = W.MBulletinsModel;
  var MC = W.MComponents;

  var _cid = '';
  /** @type {any[]} */
  var _items = []; // the bulletins as the view draws them, oldest first
  /** @type {Record<string, string[]>} */
  var _urls = {}; // file id → its pages' addresses, as they come
  /** @type {WeakMap<Element, { bubble: string, under: string }>} */
  var _drawn = new WeakMap();
  var _pinHtml = ''; // the reminder's bar as drawn

  /** @param {string} s */
  function esc(s) {
    return MC.esc(s);
  }

  /** When a bulletin happened: when it was made, for one still on this phone. @param {any} b */
  function timeOf(b) {
    return String((b.waiting ? b.created_at : b.posted_at || b.created_at) || '');
  }

  /**
   * The class's bulletins in the shape s/bulletins-view.js draws, oldest first.
   * Pure. @param {any[]} list getBulletins' answer
   */
  function viewList(list) {
    return (list || [])
      .slice()
      .sort(function (a, b) {
        var d = (Date.parse(timeOf(a)) || 0) - (Date.parse(timeOf(b)) || 0);
        return d || (String(a.id) < String(b.id) ? -1 : 1);
      })
      .map(function (b) {
        return {
          id: String(b.id),
          key: b.key || '',
          waiting: !!b.waiting,
          kind: b.kind,
          body: b.body,
          link_url: b.link_url,
          link_title: b.link_title,
          pinned: !b.waiting && !!b.pinned,
          pinned_until: b.pinned_until,
          assessment_id: b.assessment_id,
          reactions_on: !!b.reactions_on,
          posted_at: timeOf(b),
          edited_at: b.edited_at,
          files: (b.files || [])
            .filter(function (/** @type {any} */ f) {
              return b.waiting || f.status === 'ready' || (f.paths || []).length > 0;
            })
            .map(function (/** @type {any} */ f) {
              return { id: String(f.id), kind: f.kind, title: f.title, page_count: f.page_count };
            }),
          seen: true,
          fresh: false,
          reaction: null,
          src: b,
        };
      });
  }

  /**
   * The line under a bubble: html-safe, every word through esc.
   * @param {any} b the class's bulletin @param {string} note a refused delete's sentence, or ''
   * @param {boolean} canTakeBack
   */
  function underHtml(b, note, canTakeBack) {
    var line = MM.seenLine(b);
    var allSeen = !line.waiting && !line.rest && /^Seen by All/.test(line.main);
    var react = b.waiting ? '' : W.bulletinReactionText(b);
    var seen = line.waiting
      ? '<span class="m-bulletin-seen is-waiting">Not Sent Yet</span>' +
        (canTakeBack
          ? '<button type="button" class="m-bulletin-text-btn" data-m-bulletin="take-back" data-key="' +
            esc(b.key) +
            '">Take It Back</button>'
          : '')
      : // "8 Not Seen" or "All Seen" is all it says; the full count is read out ("Seen by 19 of 27").
        '<button type="button" class="m-bulletin-seen' +
        (allSeen ? ' is-all' : '') +
        '" data-m-bulletin="seen" data-id="' +
        esc(b.id) +
        '" aria-label="' +
        esc(line.text) +
        '">' +
        (allSeen
          ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>All Seen'
          : esc(line.rest || line.main)) +
        '</button>';
    return (
      seen +
      (react ? '<span class="m-bubble-reacts">' + esc(react) + '</span>' : '') +
      (note ? '<p class="m-bulletin-note-line" role="status">' + esc(note) + '</p>' : '')
    );
  }

  function model() {
    return { list: _items, pictures: _urls, now: Date.now(), preview: true };
  }

  /* ── Pictures: the student page's strips, fed by the teacher's own reader ── */

  /** @param {string} fid */
  function fileOf(fid) {
    for (var i = 0; i < _items.length; i++) {
      var b = _items[i].src;
      var f = (b.files || []).filter(function (/** @type {any} */ x) {
        return String(x.id) === fid;
      })[0];
      if (f) return { b: b, f: f };
    }
    return null;
  }

  var source = {
    /** @param {string} fid @param {number} i */
    known: function (fid, i) {
      return (_urls[fid] && _urls[fid][i]) || '';
    },
    /** A page from the server (Demo Mode: the device), or a waiting photo from the phone. @param {string} fid @param {number} i */
    load: function (fid, i) {
      var cid = _cid;
      var hit = fileOf(fid);
      if (!hit) return Promise.resolve('');
      var ask = hit.b.waiting
        ? i === 0 && hit.b.key && hit.f.kind === 'photo'
          ? W.getBulletinWaitingPicture(hit.b.key)
          : null
        : W.getBulletinPage(cid, hit.f, i);
      return Promise.resolve(ask).then(
        function (/** @type {any} */ pic) {
          if (!pic || !pic.url || cid !== _cid) return '';
          (_urls[fid] = _urls[fid] || [])[i] = pic.url;
          return pic.url;
        },
        function () {
          return '';
        },
      );
    },
  };

  /** The box the feed scrolls in. @param {Element} feed */
  function scroller(feed) {
    return /** @type {HTMLElement | null} */ (feed.closest('.m-screen-content'));
  }

  /* ── Drawing ─────────────────────────────────────────────────── */

  /**
   * The feed, drawn again in place.
   * @param {{ cid: string, list: any[], offered: boolean, noteOf: (id: string) => string, canTakeBack: (key: string) => boolean }} o
   */
  function draw(o) {
    var feed = document.getElementById('m-bulletin-feed');
    if (!feed) return;
    if (o.cid !== _cid) _urls = {};
    _cid = o.cid;
    _items = o.offered ? viewList(o.list) : [];
    var box = scroller(feed);
    var first = !feed.querySelector('.m-bubble-item');
    var atEnd = !!box && box.scrollHeight - box.scrollTop - box.clientHeight < 48;
    drawPin(feed);
    if (!_items.length) {
      var none = o.offered ? '<p class="m-bulletin-empty">Nothing Posted Yet</p>' : '';
      // html-safe: fixed markup.
      if (feed.innerHTML !== none) feed.innerHTML = none;
      return;
    }
    var empty = feed.querySelector('.m-bulletin-empty');
    if (empty) empty.remove();
    var fresh = drawItems(feed, o);
    drawDays(feed);
    // Opened, it shows the newest; at the newest, it stays there as one comes in.
    if (box && ((first && box.scrollTop === 0) || atEnd)) box.scrollTop = box.scrollHeight;
    if (!first) glide(fresh);
  }

  /** Each bulletin's bubble and line, in order; the ones new to the feed. @param {HTMLElement} feed @param {any} o */
  function drawItems(feed, o) {
    /** @type {Record<string, HTMLElement>} */
    var had = {};
    Array.prototype.forEach.call(feed.querySelectorAll(':scope > .m-bubble-item'), function (/** @type {any} */ n) {
      had[n.getAttribute('data-id') || ''] = n;
    });
    // No pictures in the drawing: the strips are given theirs (source.known), so a picture that came in
    // since does not change a bubble's html and draw it again.
    var m = { list: _items, pictures: {}, now: Date.now(), preview: true };
    var view = { work: [] };
    /** @type {HTMLElement[]} */
    var fresh = [];
    _items.forEach(function (it) {
      var parts = {
        bubble: V.bubble(view, m, it),
        under: underHtml(it.src, o.noteOf(it.id), !!(it.key && o.canTakeBack(it.key))),
      };
      var node = had[it.id];
      delete had[it.id];
      if (!node) {
        node = document.createElement('div');
        node.className = 'm-bubble-item';
        node.setAttribute('data-id', it.id);
        // html-safe: the view escapes every word (s/bulletins-view.js); underHtml escapes its own.
        node.innerHTML = '<div class="m-bubble-part"></div><div class="m-bubble-under"></div>';
        fresh.push(node);
      }
      node.classList.toggle('is-waiting', it.waiting);
      paint(node, parts);
      feed.appendChild(node); // in order: one already there moves, it is not drawn again
    });
    Object.keys(had).forEach(function (id) {
      had[id].remove();
    });
    return fresh;
  }

  /** The parts that changed, drawn again; a bubble drawn again asks for its pictures. @param {HTMLElement} node @param {{ bubble: string, under: string }} parts */
  function paint(node, parts) {
    var was = _drawn.get(node) || { bubble: '', under: '' };
    var bubble = /** @type {HTMLElement} */ (node.firstElementChild);
    var under = /** @type {HTMLElement} */ (node.lastElementChild);
    if (was.bubble !== parts.bubble) {
      // html-safe: s/bulletins-view.js escapes every word and address it draws.
      bubble.innerHTML = parts.bubble;
      V.attach(bubble, source, { scrollRoot: scroller(node) });
    }
    // html-safe: underHtml escapes every word.
    if (was.under !== parts.under) under.innerHTML = parts.under;
    _drawn.set(node, parts);
  }

  /** The active reminder's bar, first in the tab, as the student page has it. @param {HTMLElement} feed */
  function drawPin(feed) {
    var tab = feed.parentElement;
    if (!tab) return;
    var html = V.pinBar(V.pinned(_items), true);
    var now = /** @type {HTMLElement | null} */ (tab.querySelector(':scope > .sp-bulletin-pinbar'));
    if (now && _pinHtml === html) return;
    if (now) now.remove();
    _pinHtml = html;
    if (!html) return;
    var tmp = document.createElement('div');
    // html-safe: the view escapes the reminder's words.
    tmp.innerHTML = html;
    if (tmp.firstElementChild) tab.insertBefore(tmp.firstElementChild, feed);
  }

  /** "Today", "Sunday" before each day's first bubble, drawn again each time. @param {HTMLElement} feed */
  function drawDays(feed) {
    Array.prototype.forEach.call(
      feed.querySelectorAll(':scope > .sp-bulletin-day'),
      function (/** @type {Element} */ h) {
        h.remove();
      },
    );
    var last = '';
    _items.forEach(function (it) {
      var day = MM.dayLabel(it.posted_at);
      if (!day || day === last) return;
      last = day;
      var node = feed.querySelector(':scope > .m-bubble-item[data-id="' + it.id.replace(/["\\]/g, '') + '"]');
      if (!node) return;
      var h = document.createElement('h2');
      h.className = 'sp-bulletin-day';
      h.textContent = day;
      feed.insertBefore(h, node);
    });
  }

  /** One that came in glides up into its place (200 ms); with Reduce Motion it fades in. @param {HTMLElement[]} fresh */
  function glide(fresh) {
    var calm = typeof W.matchMedia === 'function' && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
    fresh.forEach(function (n) {
      if (calm) return void (W.MotionSafety && W.MotionSafety.fade(n));
      n.style.transition = 'none';
      n.style.transform = 'translateY(12px)';
      requestAnimationFrame(function () {
        n.style.transition = 'transform 200ms ease-out';
        n.style.transform = '';
      });
    });
  }

  /* ── Taps on the feed: the reminder's bar, a page, a link ─────── */

  /** A tap the feed handles; false when it is not one. @param {Element} el the [data-act] tapped */
  function press(el) {
    var act = el.getAttribute('data-act');
    var id = el.getAttribute('data-bulletin') || '';
    if (act === 'bulletin-pin') {
      var at = document.querySelector('.m-bubble-item[data-id="' + id.replace(/["\\]/g, '') + '"]');
      var calm = typeof W.matchMedia === 'function' && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (at) at.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
      return true;
    }
    if (act === 'bulletin-page')
      return openPage(el.getAttribute('data-file') || '', Number(el.getAttribute('data-page')) || 0);
    if (act === 'bulletin-link') {
      var b = _items.filter(function (x) {
        return x.id === id;
      })[0];
      var l = b && V.linkOf(b.link_url);
      // The teacher's own link: it opens, with nothing of this page sent to it.
      if (l) W.open(l.href, '_blank', 'noopener,noreferrer');
      return true;
    }
    if (act === 'bulletin-turn') return drawPage(_page.file, Number(el.getAttribute('data-page')) || 0);
    if (act === 'bulletin-page-close') return (MC.dismissSheet(), true);
    return false;
  }

  /** @type {{ file: string, page: number }} */
  var _page = { file: '', page: 0 };

  /** A page of a file, full size, in a sheet (the student page's viewer). @param {string} fid @param {number} i */
  function openPage(fid, i) {
    if (!fileOf(fid)) return true;
    MC.presentSheet('<div class="sp-view m-bubbles m-bubble-viewer" id="m-bubble-viewer"></div>', {
      onClose: function () {
        _page = { file: '', page: 0 };
      },
    });
    return drawPage(fid, i);
  }

  /** @param {string} fid @param {number} i */
  function drawPage(fid, i) {
    var box = document.getElementById('m-bubble-viewer');
    if (!box) return true;
    _page = { file: fid, page: i };
    // html-safe: the view escapes the file's title and checks its address (PAGE_URL).
    box.innerHTML = V.body({ bulletins: model() }, { bulletinFile: fid, bulletinPage: i });
    if (!source.known(fid, i))
      source.load(fid, i).then(function (url) {
        if (url && _page.file === fid && _page.page === i) drawPage(fid, i);
      });
    return true;
  }

  /** The tab is left: the addresses go with the pictures (tab-bulletins.js lets those go). */
  function release() {
    _urls = {};
    _cid = '';
  }

  return { viewList: viewList, underHtml: underHtml, draw: draw, press: press, release: release, source: source };
})();
