// @ts-check
/* bulletins-bubbles.js — the teacher's Bulletins feed on the phone, drawn as
   the students' bubbles (the Teacher Bulletins Board, option B; Colin, Dec 6
   2026; docs/decisions/2026-12-06-teacher-bulletins-bubbles.md).

   Each bulletin is drawn by the student page's own code (s/bulletins-view.js),
   as Preview as Student draws it: every one seen. The students' reaction
   buttons are not drawn (Colin, Dec 6 2026: "teachers don't need to see these
   buttons, either"). Oldest at the top under day headings, the active
   reminder's amber bar held under the top bar, as on the student page. Under
   each bubble is the teacher's own line, "8 Not Seen" or "All Seen", and no
   grey counts (Colin, Dec 6: "help text slop"); a tap on it opens who has seen
   it and who answered what (teacher-mobile/tab-bulletins.js), then ⋯ with
   Edit and Delete (bulletins-edit.js). One still on this phone says Not Sent
   Yet, with Take It Back. Nothing about one student
   is ever drawn on a bubble.

   Drawn in place: a bubble that did not change is left as it is, so its
   pictures stay; the line under it changes alone; one that came in glides up
   (Reduce Motion: fades). The feed opens at its newest, at the bottom, with
   Post a Photo and Write a Bulletin under it; a feed already scrolled is left
   where it is. A page of a file opens full size in a sheet. */
import { bulletinPicture } from '../data-api/bulletinFiles.ts';
import type { ClassId } from '../data-api/ids.ts';
import type { PhoneBulletin } from './bulletins-model.ts';

/** A bulletin in the shape s/bulletins-view.ts draws, with the class's own bulletin kept as `src`. */
interface BubbleItem extends SBulletin {
  key: string;
  waiting: boolean;
  src: PhoneBulletin;
}

/** What the feed is drawn from (tab-bulletins.ts _drawFeed). */
interface BubbleDrawInput {
  cid: ClassId;
  list: PhoneBulletin[];
  offered: boolean;
  noteOf: (id: string) => string;
}

export const MBulletinBubbles = (function () {
  'use strict';

  const W = window;
  const V = W.StudentBulletinsView;
  const MM = W.MBulletinsModel;
  const MC = W.MComponents;

  let _cid: ClassId | null = null;
  let _items: BubbleItem[] = []; // the bulletins as the view draws them, oldest first
  let _urls: Record<string, string[]> = {}; // file id → its pages' addresses, as they come
  const _drawn: WeakMap<Element, { bubble: string; under: string }> = new WeakMap();
  let _pinHtml = ''; // the reminder's bar as drawn

  const esc: (s: string) => string = MC.esc;

  /**
   * The one place this file turns markup into nodes. html-safe: every caller's markup escapes its words, here
   * (underHtml) or in s/bulletins-view.js, which escapes every word and checks every address it draws.
   **/
  function nodesOf(html: string): DocumentFragment {
    const t = document.createElement('template');
    // html-safe: every caller's markup escapes its words (underHtml here, s/bulletins-view.js for the rest).
    t.innerHTML = html;
    return t.content;
  }

  /** When a bulletin happened: when it was made, for one still on this phone.*/
  function timeOf(b: PhoneBulletin) {
    return String((b.waiting ? b.created_at : b.posted_at || b.created_at) || '');
  }

  /**
   * The class's bulletins in the shape s/bulletins-view.js draws, oldest first.
   * Pure. @param list readPhoneBulletins' answer
   */
  function viewList(list: PhoneBulletin[]) {
    return (list || [])
      .slice()
      .sort(function (a, b) {
        const d = (Date.parse(timeOf(a)) || 0) - (Date.parse(timeOf(b)) || 0);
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
          reactions_on: false, // the students' buttons are theirs; the answers are in the Seen sheet
          posted_at: timeOf(b),
          edited_at: b.edited_at,
          files: (b.files || [])
            .filter(function (f) {
              return b.waiting || f.status === 'ready';
            })
            .map(function (f) {
              return { id: String(f.id), kind: f.kind, title: f.title, page_count: f.page_count } as SBulletinFile;
            }),
          seen: true,
          fresh: false,
          reaction: null,
          src: b,
        } as BubbleItem;
      });
  }

  /** Who has seen it. html-safe: every word through esc.*/
  function seenButton(b: PhoneBulletin, line: { text: string; main: string; rest: string }, allSeen: boolean) {
    return (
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
      '</button>'
    );
  }

  /**
   * The line under a bubble: html-safe, every word through esc.
   * @param b the class's bulletin @param note a refused delete's sentence, or ''
   **/
  function underHtml(b: PhoneBulletin, note: string, canTakeBack: boolean) {
    const line = MM.seenLine(b);
    const allSeen = !line.waiting && !line.rest && /^Seen by All/.test(line.main);
    const seen = line.waiting
      ? '<span class="m-bulletin-seen is-waiting">Not Sent Yet</span>' +
        (canTakeBack
          ? '<button type="button" class="m-bulletin-text-btn" data-m-bulletin="take-back" data-key="' +
            esc(b.key!) +
            '">Take It Back</button>'
          : '')
      : // "8 Not Seen" or "All Seen" is all it says; the full count is read out ("Seen by 19 of 27").
        (b.seen ? seenButton(b, line, allSeen) : '') +
        // Edit and Delete, behind ⋯ (bulletins-edit.js).
        W.MBulletinsEdit.moreButton(b);
    return seen + (note ? '<p class="m-bulletin-note-line" role="status">' + esc(note) + '</p>' : '');
  }

  function model() {
    return { list: _items, pictures: _urls, now: Date.now(), preview: true };
  }

  /* ── Pictures: the student page's strips, fed by the teacher's own reader ── */

  function fileOf(fid: string) {
    for (let i = 0; i < _items.length; i++) {
      const b = _items[i].src;
      const f = (b.files || []).filter(function (x) {
        return String(x.id) === fid;
      })[0];
      if (f) return { b: b, f: f };
    }
    return null;
  }

  const source = {
    known: function (fid: string, i: number) {
      return (_urls[fid] && _urls[fid][i]) || '';
    },
    /**
     * A page from the server (Demo Mode: the device), or a waiting photo from the phone.
     **/
    load: function (fid: string, i: number) {
      const cid = _cid;
      const hit = fileOf(fid);
      if (!hit || !cid) return Promise.resolve('');
      // Of one not sent yet, the first page of a photo is here.
      if (hit.b.waiting && (i !== 0 || hit.f.kind !== 'photo')) return Promise.resolve('');
      return bulletinPicture(cid, hit.b.id, hit.f.id, i).then(
        function (url) {
          if (!url || cid !== _cid) return '';
          (_urls[fid] = _urls[fid] || [])[i] = url;
          return url;
        },
        function () {
          return '';
        },
      );
    },
  };

  /** The box the feed scrolls in.*/
  function scroller(feed: Element) {
    return feed.closest('.m-screen-content') as HTMLElement | null;
  }

  /* ── Drawing ─────────────────────────────────────────────────── */

  /**
   * The feed, drawn again in place.
   **/
  function draw(o: BubbleDrawInput) {
    const feed = document.getElementById('m-bulletin-feed');
    if (!feed) return;
    if (o.cid !== _cid) _urls = {};
    _cid = o.cid;
    _items = o.offered ? viewList(o.list) : [];
    const box = scroller(feed);
    const first = !feed.querySelector('.m-bubble-item');
    const atEnd = !!box && box.scrollHeight - box.scrollTop - box.clientHeight < 48;
    drawPin(feed);
    if (!_items.length) {
      const none = o.offered ? '<p class="m-bulletin-empty">Nothing Posted Yet</p>' : '';
      if (feed.innerHTML !== none) feed.replaceChildren(nodesOf(none));
      return;
    }
    const empty = feed.querySelector('.m-bulletin-empty');
    if (empty) empty.remove();
    const fresh = drawItems(feed, o);
    drawDays(feed);
    // Opened, it shows the newest; at the newest, it stays there as one comes in.
    if (box && ((first && box.scrollTop === 0) || atEnd)) box.scrollTop = box.scrollHeight;
    if (!first) glide(fresh);
  }

  /**
   * Each bulletin's bubble and line, in order; the ones new to the feed.
   **/
  function drawItems(feed: HTMLElement, o: BubbleDrawInput) {
    const had: Record<string, HTMLElement> = {};
    Array.prototype.forEach.call(feed.querySelectorAll(':scope > .m-bubble-item'), function (n: HTMLElement) {
      had[n.getAttribute('data-id') || ''] = n;
    });
    // No pictures in the drawing: the strips are given theirs (source.known), so a picture that came in
    // since does not change a bubble's html and draw it again.
    const m = { list: _items, pictures: {}, now: Date.now(), preview: true };
    const view = { work: [] };
    const fresh: HTMLElement[] = [];
    _items.forEach(function (it) {
      const parts = {
        bubble: V.bubble(view, m, it),
        under: underHtml(it.src, o.noteOf(it.id), it.src.canTakeBack),
      };
      let node = had[it.id];
      delete had[it.id];
      if (!node) {
        node = document.createElement('div');
        node.className = 'm-bubble-item';
        node.setAttribute('data-id', it.id);
        const part = document.createElement('div');
        part.className = 'm-bubble-part';
        const line = document.createElement('div');
        line.className = 'm-bubble-under';
        node.append(part, line);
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

  /**
   * The parts that changed, drawn again; a bubble drawn again asks for its pictures.
   **/
  function paint(node: HTMLElement, parts: { bubble: string; under: string }) {
    const was = _drawn.get(node) || { bubble: '', under: '' };
    const bubble = node.firstElementChild as HTMLElement;
    const under = node.lastElementChild as HTMLElement;
    if (was.bubble !== parts.bubble) {
      bubble.replaceChildren(nodesOf(parts.bubble));
      V.attach(bubble, source, { scrollRoot: scroller(node) });
    }
    if (was.under !== parts.under) under.replaceChildren(nodesOf(parts.under));
    _drawn.set(node, parts);
  }

  /** The active reminder's bar, first in the tab, with the tick that clears it from this phone, as the student page
   * has it (bulletins-pin-done.js).*/
  function drawPin(feed: HTMLElement) {
    const tab = feed.parentElement;
    if (!tab) return;
    const html = V.pinBar(V.pinned(W.MBulletinPinDone.mark(_items)), false);
    const now = tab.querySelector(':scope > .sp-bulletin-pinbar') as HTMLElement | null;
    if (now && _pinHtml === html) return;
    if (now) now.remove();
    _pinHtml = html;
    if (!html) return;
    tab.insertBefore(nodesOf(html), feed);
  }

  /** "Today", "Sunday" before each day's first bubble, drawn again each time.*/
  function drawDays(feed: HTMLElement) {
    Array.prototype.forEach.call(feed.querySelectorAll(':scope > .sp-bulletin-day'), function (h: Element) {
      h.remove();
    });
    let last = '';
    _items.forEach(function (it) {
      const day = MM.dayLabel(it.posted_at);
      if (!day || day === last) return;
      last = day;
      const node = feed.querySelector(':scope > .m-bubble-item[data-id="' + it.id.replace(/["\\]/g, '') + '"]');
      if (!node) return;
      const h = document.createElement('h2');
      h.className = 'sp-bulletin-day';
      h.textContent = day;
      feed.insertBefore(h, node);
    });
  }

  /** One that came in glides up into its place (200 ms); with Reduce Motion it fades in.*/
  function glide(fresh: HTMLElement[]) {
    const calm = typeof W.matchMedia === 'function' && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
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

  /** A tap the feed handles; false when it is not one. @param el the [data-act] tapped */
  function press(el: Element) {
    const act = el.getAttribute('data-act');
    const id = el.getAttribute('data-bulletin') || '';
    if (act === 'bulletin-pin') {
      const at = document.querySelector('.m-bubble-item[data-id="' + id.replace(/["\\]/g, '') + '"]');
      const calm = typeof W.matchMedia === 'function' && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (at) at.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
      return true;
    }
    if (act === 'bulletin-pin-done') {
      const feed = document.getElementById('m-bulletin-feed');
      if (feed) W.MBulletinPinDone.play(el, () => drawPin(feed), scroller(feed));
      return true;
    }
    if (act === 'bulletin-page')
      return openPage(el.getAttribute('data-file') || '', Number(el.getAttribute('data-page')) || 0);
    if (act === 'bulletin-link') {
      const b = _items.filter(function (x) {
        return x.id === id;
      })[0];
      const l = b && V.linkOf(b.link_url);
      // The teacher's own link: it opens, with nothing of this page sent to it.
      if (l) W.open(l.href, '_blank', 'noopener,noreferrer');
      return true;
    }
    if (act === 'bulletin-turn') return drawPage(_page.file, Number(el.getAttribute('data-page')) || 0);
    if (act === 'bulletin-page-close') return (MC.dismissSheet(), true);
    return false;
  }

  let _page: { file: string; page: number } = { file: '', page: 0 };

  /**
   * A page of a file, full size, in a sheet (the student page's viewer).
   **/
  function openPage(fid: string, i: number) {
    if (!fileOf(fid)) return true;
    MC.presentSheet('<div class="sp-view m-bubbles m-bubble-viewer" id="m-bubble-viewer"></div>', {
      onClose: function () {
        _page = { file: '', page: 0 };
      },
    });
    return drawPage(fid, i);
  }

  function drawPage(fid: string, i: number) {
    const box = document.getElementById('m-bubble-viewer');
    if (!box) return true;
    _page = { file: fid, page: i };
    box.replaceChildren(nodesOf(V.body({ bulletins: model() }, { bulletinFile: fid, bulletinPage: i })));
    if (!source.known(fid, i))
      source.load(fid, i).then(function (url) {
        if (url && _page.file === fid && _page.page === i) drawPage(fid, i);
      });
    return true;
  }

  /** The tab is left: the addresses go with the pictures (tab-bulletins.js lets those go). */
  function release() {
    _urls = {};
    _cid = null;
  }

  return { viewList: viewList, underHtml: underHtml, draw: draw, press: press, release: release, source: source };
})();

window.MBulletinBubbles = MBulletinBubbles; // bridge until the classic files that read it import it
