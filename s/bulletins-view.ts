// @ts-check
/* Bulletins on the student's page: the first tab (docs/plans/bulletins-plan.md,
   slice B1d; the Bulletins Artboard, C1 to C3).

   The teacher's bulletins as bubbles, oldest at the top, under day headings,
   with a red New line before the first one this student had not seen. A
   reminder says until when, carries the status band of the assignment it is
   linked to and opens that card; the active one also stays as a slim bar at
   the top of the tab, and a tap brings it into view. A link is a card with
   the site's name (a tap asks first: s/bulletins.js, shared/website-ask.js).
   A file's pages swipe sideways in the bubble, and a tap opens a page full
   size. With Reactions on, three words, one tap, the student's own choice
   shown; nothing about classmates is ever in the view.

   One drawing for three places: the student page (s/bulletins.js builds the
   view's `bulletins`), the teacher's Preview as Student
   (teacher/preview-student.js) and the teacher's phone, a bubble at a time
   (teacher-mobile/bulletins-bubbles.js). Two halves, as s/page-carousel.js:
     body(view, ui)  pure: the tab's HTML, every word through esc
                     (shared/html.js); a teacher's words are text, never HTML
     press(next, view, act, el, ui)  what a press on the tab changes
                     ({ ui, focus, stay }), or null
     attach(root, source)  once the page is drawn: each file's strip follows
                     its swipe, and asks source.load(fileId, i) for a page's
                     picture as the strip comes near the screen
   view.bulletins: { list: [ { id, kind, body, link_url, link_title, pinned,
     pinned_until, assessment_id, reactions_on, posted_at, edited_at, files:
     [ { id, kind, title, page_count } ], seen, fresh, reaction, glide } ],
     pictures: { fileId: [ address by page ] }, now, preview }.
   `seen`: this student has seen it (the server's seen_at, or told since);
   `fresh`: it was not seen when this class was opened (the New line sits
   before the first one). Nothing here is a grade (plan rule 14). */
import { StudentBulletinsTabs } from './bulletins-tabs.ts';

export const StudentBulletinsView = (function () {
  'use strict';
  /* In bulletins-tabs.js (moved 2026-12-06). */
  var fitTabs = StudentBulletinsTabs.fitTabs;

  var w = window as unknown as SBulletinsViewWindow;
  var SEP = ' · ';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  // Messages' six reactions, as the server takes them (the contract, bulletin_react; 2026121902).
  var WORDS = [
    { id: 'heart', emoji: '\u2764\ufe0f', label: 'Heart' },
    { id: 'thumbs_up', emoji: '\ud83d\udc4d', label: 'Thumbs Up' },
    { id: 'thumbs_down', emoji: '\ud83d\udc4e', label: 'Thumbs Down' },
    { id: 'haha', emoji: '\ud83d\ude02', label: 'Ha Ha' },
    { id: 'emphasize', emoji: '\u203c\ufe0f', label: 'Exclamation Marks' },
    { id: 'question', emoji: '\u2753', label: 'Question Mark' },
  ];
  // The only addresses a page is drawn from: this device's own copy, or Demo Mode's pictures.
  var PAGE_URL =
    /^(blob:[^"'<>\s]+|(\.\.)?\/assets\/sample-bulletins\/[\w.-]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/;

  var PIN =
    '<svg class="sp-bulletin-pin-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/></svg>';
  var OUT =
    '<svg class="sp-bulletin-link-go" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14 5h5v5M19 5l-8 8M18 14v5H5V6h5"/></svg>';
  var BACK =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7"/></svg>';

  /* ── Words for times (the teacher's page words them the same way:
     teacher/page-bulletins.js dayHeading and timeLabel's time; that file is
     teacher code and is not loaded here, so the rule is written again, and
     tests/bulletins-student.test.js holds the two to the same words) ── */

  function pad(n: number | string): string {
    return String(n).padStart(2, '0');
  }
  // A time from the server, parsed: the server writes its own offset (-07:00, +00:00), so text is never compared.
  function dateOf(iso: unknown): Date | null {
    var t = Date.parse(String(iso || ''));
    return isNaN(t) ? null : new Date(t);
  }
  function nowOf(model: SBulletinsModel | null | undefined): Date {
    var n = model && model.now;
    var t = n instanceof Date ? n.getTime() : Number(n);
    return isFinite(t) && t > 0 ? new Date(t) : new Date();
  }
  // Days from `now` back to the device's own day of `at`.
  function daysBack(at: Date, now: Date): number {
    var a = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
    var t = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return Math.round((t - a) / 86400000);
  }
  // The heading a bulletin sits under: Today, Yesterday, a weekday for the last six days, else the date ("Fri, Dec 4").
  function dayHeading(iso: unknown, now: Date): string {
    var at = dateOf(iso);
    if (!at) return '';
    var today = now || new Date();
    var back = daysBack(at, today);
    if (back === 0) return 'Today';
    if (back === 1) return 'Yesterday';
    if (back > 1 && back < 7) return DAY_NAMES[at.getDay()];
    var year = at.getFullYear() !== today.getFullYear() ? ', ' + at.getFullYear() : '';
    return DAYS[at.getDay()] + ', ' + MONTHS[at.getMonth()] + ' ' + at.getDate() + year;
  }
  // The time on a bulletin, on the device's clock: "8:42 a.m." (the day is its heading's).
  function timeOf(iso: unknown): string {
    var d = dateOf(iso);
    if (!d) return '';
    var h = d.getHours();
    return (h % 12 || 12) + ':' + pad(d.getMinutes()) + (h < 12 ? ' a.m.' : ' p.m.');
  }
  // A day (YYYY-MM-DD, a date with no time) as the device's own day.
  function dayOf(ymd: unknown): Date | null {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  }
  // "Thu, Nov 19", as the teacher's page says a reminder's last day.
  function dateLabel(ymd: unknown): string {
    var d = dayOf(ymd);
    return d ? DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() : '';
  }
  function kindLabel(b: SBulletin): string {
    if (b.kind === 'reminder')
      return b.pinned_until ? 'Reminder' + SEP + 'Until ' + dateLabel(b.pinned_until) : 'Reminder';
    var files = b.files || [];
    if (!b.link_url && files.length === 1 && files[0].kind === 'photo') return 'Photo of the Board';
    return '';
  }

  /* A link as the card shows it: its address and the site's name, from a real
     parse of the address (the host only). Null when it is not a web address:
     then no card is drawn that could open it. */
  function linkOf(url: unknown): { href: string; host: string } | null {
    var u;
    try {
      u = new URL(String(url || ''));
    } catch (e) {
      return null;
    }
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname) return null;
    return { href: u.href, host: u.hostname.replace(/^www\./i, '') };
  }

  /* ── The pure half ─────────────────────────────────────────── */

  function listOf(model: SBulletinsModel | null | undefined): SBulletin[] {
    return model && Array.isArray(model.list) ? model.list : [];
  }
  // The red count on the tab: the bulletins this student has not seen.
  function count(model: SBulletinsModel | null | undefined): number {
    return listOf(model).filter(function (b) {
      return b && !b.seen;
    }).length;
  }
  /* The reminder on the bar: of those pinned now and not ticked off on this device, the one due soonest
     (a reminder with no Until date after those with one), the newest of a tie. Ticked, the next one takes
     its place. */
  function pinnedReminder(list: SBulletin[]): SBulletin | null {
    var on = list.filter(function (b) {
      return b.kind === 'reminder' && b.pinned && !b.pin_done;
    });
    if (!on.length) return null;
    return on.slice().sort(function (a, b) {
      var x = a.pinned_until || '9999-12-31';
      var y = b.pinned_until || '9999-12-31';
      if (x !== y) return x < y ? -1 : 1;
      return String(b.posted_at || '') < String(a.posted_at || '') ? -1 : 1;
    })[0];
  }
  function cssId(id: unknown): string {
    return String(id).replace(/[^A-Za-z0-9_-]/g, '');
  }
  function fileIn(model: SBulletinsModel | null | undefined, fid: string | null | undefined): SBulletinFile | null {
    var out: SBulletinFile | null = null;
    listOf(model).forEach(function (b) {
      (b.files || []).forEach(function (f) {
        if (f && f.id === fid) out = f;
      });
    });
    return out;
  }
  function pictureOf(model: SBulletinsModel | null | undefined, fid: string, i: number): string {
    var all = model && model.pictures && model.pictures[fid];
    var u = all && all[i];
    return typeof u === 'string' && PAGE_URL.test(u) ? u : '';
  }
  function pagesWord(n: number): string {
    return n === 1 ? '1 page' : n + ' pages';
  }

  // The piece a reminder is linked to, as a small card with its band; a tap opens the card.
  function pieceHtml(view: SBulletinsView | null | undefined, b: SBulletin): string {
    if (!b.assessment_id || !view || !Array.isArray(view.work)) return '';
    var p = view.work.filter(function (x) {
      return x && x.id === b.assessment_id;
    })[0];
    if (!p) return '';
    var band = w.StudentPageView && w.StudentPageView.bandHtml ? w.StudentPageView.bandHtml(p, view) : '';
    var opens =
      !!(w.StudentPageView && w.StudentPageView.segmentOf && w.StudentPageView.segmentOf(p, view)) || p.kind === 'sent';
    var inner = band + '<span class="sp-bulletin-piece-title">' + esc(p.title) + '</span>';
    return opens
      ? '<button type="button" class="sp-bulletin-piece" data-act="pick" data-piece="' +
          esc(p.id) +
          '">' +
          inner +
          '</button>'
      : '<div class="sp-bulletin-piece">' + inner + '</div>';
  }

  function linkHtml(b: SBulletin): string {
    var l = b.link_url ? linkOf(b.link_url) : null;
    if (!l) return '';
    var title = String(b.link_title || '').trim() || l.host;
    return (
      '<button type="button" class="sp-bulletin-link" data-act="bulletin-link" data-bulletin="' +
      esc(b.id) +
      '" aria-label="' +
      esc(title + ', ' + l.host + '. Opens a website') +
      '"><span class="sp-bulletin-link-words"><span class="sp-bulletin-link-title">' +
      esc(title) +
      '</span><span class="sp-bulletin-link-host">' +
      esc(l.host) +
      '</span></span>' +
      OUT +
      '</button>'
    );
  }

  // A file's pages, one wide, to swipe through; the pictures as they are here.
  function fileHtml(model: SBulletinsModel, f: SBulletinFile): string {
    var n = Math.max(1, Math.min(20, Math.floor(Number(f.page_count) || 1)));
    var title = String(f.title || '').trim() || (f.kind === 'photo' ? 'Photo' : 'File');
    var slides = '';
    for (var i = 0; i < n; i++) {
      var url = pictureOf(model, f.id, i);
      slides +=
        '<button type="button" class="sp-bulletin-file-slide" data-act="bulletin-page" data-file="' +
        esc(f.id) +
        '" data-page="' +
        i +
        '" aria-label="' +
        esc(title + ', page ' + (i + 1) + ' of ' + n + '. Open full size') +
        '">' +
        (url ? '<img class="sp-bulletin-file-img" src="' + esc(url) + '" alt="" draggable="false">' : '') +
        '</button>';
    }
    var dots = '';
    for (var k = 0; n > 1 && k < n; k++)
      dots += '<span class="sp-bulletin-file-dot' + (k ? '' : ' sp-bulletin-file-dot-on') + '"></span>';
    var named = f.kind !== 'photo' || title !== 'Photo';
    return (
      '<section class="sp-bulletin-file sp-bulletin-file-' +
      (f.kind === 'pdf' ? 'pdf' : 'photo') +
      '" data-bulletin-file="' +
      esc(f.id) +
      '" aria-label="' +
      esc(title) +
      '"><div class="sp-bulletin-file-frame"><div class="sp-bulletin-file-track" tabindex="0" role="group" aria-roledescription="carousel" aria-label="' +
      esc(title + SEP + pagesWord(n)) +
      '">' +
      slides +
      '</div>' +
      (n > 1 ? '<span class="sp-bulletin-file-count" aria-hidden="true">1 / ' + n + '</span>' : '') +
      '</div>' +
      (n > 1 ? '<div class="sp-bulletin-file-dots" aria-hidden="true">' + dots + '</div>' : '') +
      (named ? '<p class="sp-bulletin-file-name">' + esc(title) + '</p>' : '') +
      '</section>'
    );
  }

  function reactsHtml(b: SBulletin, preview: boolean | undefined): string {
    if (!b.reactions_on) return '';
    return (
      '<div class="sp-bulletin-reacts" role="group" aria-label="React">' +
      WORDS.map(function (w) {
        var on = b.reaction === w.id;
        return (
          '<button type="button" class="sp-bulletin-react' +
          (on ? ' sp-bulletin-react-on' : '') +
          '" data-act="bulletin-react" data-bulletin="' +
          esc(b.id) +
          '" data-word="' +
          w.id +
          '" aria-pressed="' +
          (on ? 'true' : 'false') +
          '" aria-label="' +
          esc(w.label) +
          '"' +
          (preview ? ' disabled' : '') +
          '>' +
          w.emoji +
          '</button>'
        );
      }).join('') +
      '</div>'
    );
  }

  function bubbleHtml(view: SBulletinsView | null | undefined, model: SBulletinsModel, b: SBulletin): string {
    var label = kindLabel(b);
    var words = String(b.body || '');
    var watch = !b.seen && !model.preview;
    return (
      '<article class="sp-bulletin' +
      (b.kind === 'reminder' ? ' sp-bulletin-reminder' : '') +
      (b.glide ? ' sp-bulletin-glide' : '') +
      '" id="sp-bulletin-' +
      cssId(b.id) +
      '" data-bulletin="' +
      esc(b.id) +
      '"' +
      (watch ? ' data-bulletin-unseen="' + esc(b.id) + '"' : '') +
      ' tabindex="-1">' +
      (label
        ? '<span class="sp-bulletin-kind' +
          (b.kind === 'reminder' ? ' sp-bulletin-kind-reminder">' + PIN : '">') +
          esc(label) +
          '</span>'
        : '') +
      (words.trim() ? '<p class="sp-bulletin-words">' + esc(words) + '</p>' : '') +
      (b.kind === 'reminder' ? pieceHtml(view, b) : '') +
      linkHtml(b) +
      (b.files || [])
        .map(function (f) {
          return fileHtml(model, f);
        })
        .join('') +
      reactsHtml(b, model.preview) +
      '<span class="sp-bulletin-time"><time datetime="' +
      esc(b.posted_at) +
      '">' +
      esc(timeOf(b.posted_at)) +
      '</time>' +
      (b.edited_at ? esc(SEP + 'Edited') : '') +
      '</span></article>'
    );
  }

  // The active reminder as a slim bar under the header: a tap brings it into view.
  /* The bar's words: the reminder's first line, cut at a space near 48
     characters with an ellipsis, so the bar stays slim and nothing is
     clipped by its box (the whole reminder is a tap away). */
  function shortWords(line: string): string {
    if (line.length <= 48) return line;
    var cut = line.lastIndexOf(' ', 48);
    return line.slice(0, cut > 20 ? cut : 48).replace(/[\s,.;:]+$/, '') + '…';
  }

  // The tick at the end of the bar: an empty circle that fills with a check when pressed (s/bulletins.css).
  var TICK =
    '<svg class="sp-bulletin-pinbar-tick-icon" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>';

  /* The bar: a press on the words brings the reminder into view; the tick hides it from the bar on this
     device (s/bulletins.js). Preview as Student shows the bar without the tick: it keeps nothing. */
  function pinBarHtml(b: SBulletin | null, preview: boolean): string {
    if (!b) return '';
    var d = dayOf(b.pinned_until);
    var words =
      shortWords(
        String(b.body || '')
          .split('\n')[0]
          .trim(),
      ) || 'Reminder';
    return (
      '<div class="sp-bulletin-pinbar">' +
      '<button type="button" class="sp-bulletin-pinbar-open" data-act="bulletin-pin" data-bulletin="' +
      esc(b.id) +
      '">' +
      PIN +
      // The words, and Until under them, so the words keep the bar's width at every Text Size.
      '<span class="sp-bulletin-pinbar-text"><span class="sp-bulletin-pinbar-words">' +
      esc(words) +
      '</span>' +
      (d ? '<span class="sp-bulletin-pinbar-until">' + esc('Until ' + DAYS[d.getDay()]) + '</span>' : '') +
      '</span></button>' +
      (preview
        ? ''
        : '<button type="button" class="sp-bulletin-pinbar-tick" data-act="bulletin-pin-done" data-bulletin="' +
          esc(b.id) +
          '" aria-label="Hide This Reminder">' +
          TICK +
          '</button>') +
      '</div>'
    );
  }

  // A page of a file, full size, with the way back and the way between its pages.
  function viewerHtml(model: SBulletinsModel | null | undefined, ui: SBulletinsUi): string {
    var f = fileIn(model, ui.bulletinFile);
    if (!f) return '';
    var n = Math.max(1, Math.min(20, Math.floor(Number(f.page_count) || 1)));
    var i = Math.max(0, Math.min(n - 1, Math.floor(Number(ui.bulletinPage) || 0)));
    var title = String(f.title || '').trim() || (f.kind === 'photo' ? 'Photo' : 'File');
    var url = pictureOf(model, f.id, i);
    var dots = '';
    for (var k = 0; k < n; k++)
      dots += '<span class="sp-bulletin-viewer-dot' + (k === i ? ' sp-bulletin-viewer-dot-on' : '') + '"></span>';
    var turn = function (to: number, label: string, extra: string) {
      return (
        '<button type="button" class="sp-bulletin-viewer-turn' +
        extra +
        '" data-act="bulletin-turn" data-page="' +
        to +
        '" aria-label="' +
        label +
        '"' +
        (to < 0 || to >= n ? ' disabled' : '') +
        '>' +
        BACK +
        '</button>'
      );
    };
    return (
      '<section class="sp-bulletin-viewer" aria-labelledby="sp-bulletin-viewer-title">' +
      '<div class="sp-bulletin-viewer-head"><button type="button" class="sp-bulletin-viewer-back" data-act="bulletin-page-close" aria-label="Back">' +
      BACK +
      '</button><div class="sp-bulletin-viewer-words"><h1 class="sp-bulletin-viewer-title" id="sp-bulletin-viewer-title" tabindex="-1">' +
      esc(title) +
      '</h1><p class="sp-bulletin-viewer-sub">' +
      esc('Page ' + (i + 1) + ' of ' + n) +
      '</p></div></div>' +
      (url
        ? '<figure class="sp-bulletin-viewer-page"><img class="sp-bulletin-viewer-img" src="' +
          esc(url) +
          '" alt="' +
          esc(title + ', page ' + (i + 1)) +
          '"></figure>'
        : '<figure class="sp-bulletin-viewer-page sp-bulletin-viewer-wait"><p class="sp-lead sp-msg-calm" role="status">Getting this page…</p></figure>') +
      (n > 1
        ? '<div class="sp-bulletin-viewer-bar">' +
          turn(i - 1, 'Previous Page', '') +
          '<span class="sp-bulletin-viewer-dots" role="img" aria-label="' +
          esc('Page ' + (i + 1) + ' of ' + n) +
          '">' +
          dots +
          '</span>' +
          turn(i + 1, 'Next Page', ' sp-bulletin-viewer-next') +
          '</div>'
        : '') +
      '</section>'
    );
  }

  /* The tab's body. The feed, oldest at the top; a day heading where the
     day changes; the New line before the first bulletin not seen when the
     class was opened. Empty, it says so. */
  function body(view: SBulletinsView, ui: SBulletinsUi | null): string {
    var model = (view && view.bulletins) as SBulletinsModel;
    var list = listOf(model);
    var u = ui || {};
    if (u.bulletinFile) {
      var open = viewerHtml(model, u);
      if (open) return '<div class="sp-bulletin-tab">' + open + '</div>';
    }
    if (!list.length) {
      return (
        '<div class="sp-bulletin-tab"><h1 class="sp-page-title" tabindex="-1">Bulletins</h1>' +
        '<p class="sp-lead sp-empty">Bulletins from your teacher will show here.</p></div>'
      );
    }
    var now = nowOf(model);
    var name = (view.course && view.course.teacherName) || '';
    var from = name ? '<p class="sp-bulletin-from">' + esc(name) + '</p>' : '';
    var lastDay = '';
    var newDrawn = false;
    var feed = list
      .map(function (b) {
        var out = '';
        // The New line first, so the day under it shows when the tab opens there.
        if (b.fresh && !newDrawn) {
          newDrawn = true;
          out += '<p class="sp-bulletin-new" id="sp-bulletin-new"><span>New</span></p>';
        }
        var day = dayHeading(b.posted_at, now);
        // A day's first bubble: the day, and the teacher's name, as Messages names a sender.
        if (day && day !== lastDay) out += '<h2 class="sp-bulletin-day">' + esc(day) + '</h2>' + from;
        lastDay = day;
        return out + bubbleHtml(view, model, b);
      })
      .join('');
    return (
      '<div class="sp-bulletin-tab">' +
      '<h1 class="sp-page-title sp-hidden-title" tabindex="-1">Bulletins</h1>' +
      pinBarHtml(pinnedReminder(list), !!(model && model.preview)) +
      '<div class="sp-bulletin-feed">' +
      feed +
      '</div></div>'
    );
  }

  /* What a press on the tab changes: a page of a file opened full size,
     turned, or closed; the reminder's bar brings the reminder into view.
     `next` is the page's ui with every other open thing closed; `was` the ui
     before the press. A link and a reaction are the student page's own
     (s/bulletins.js): nothing here sends anything. */
  function press(
    next: SBulletinsUi,
    view: SBulletinsView | null | undefined,
    act: string,
    el: Element | null | undefined,
    was: SBulletinsUi | null | undefined,
  ) {
    var model = view && view.bulletins;
    var attr = function (name: string) {
      return (el && el.getAttribute && el.getAttribute(name)) || '';
    };
    var whole = function (v: unknown, n: number) {
      var x = Number(v);
      return x >= 0 && x < n && Math.floor(x) === x;
    };
    if (act === 'bulletin-page') {
      var f = fileIn(model, attr('data-file'));
      if (!f || !whole(attr('data-page'), Number(f.page_count) || 1)) return null;
      next.tab = 'bulletins';
      next.bulletinFile = f.id;
      next.bulletinPage = Number(attr('data-page'));
      return { ui: next, focus: '#sp-bulletin-viewer-title', bulletinFile: f.id };
    }
    if (act === 'bulletin-turn') {
      var on = fileIn(model, next.bulletinFile);
      if (!on || !whole(attr('data-page'), Number(on.page_count) || 1)) return null;
      next.bulletinPage = Number(attr('data-page'));
      return { ui: next, focus: '#sp-bulletin-viewer-title', bulletinFile: on.id };
    }
    if (act === 'bulletin-page-close') {
      var fid = (was && was.bulletinFile) || '';
      var pg = Number(was && was.bulletinPage) || 0;
      return {
        ui: next,
        stay: true,
        focus: fid
          ? '.sp-bulletin-file-slide[data-file="' + cssId(fid) + '"][data-page="' + pg + '"]'
          : '.sp-page-title',
        file: fid,
        page: pg,
      };
    }
    if (act === 'bulletin-pin') {
      var id = attr('data-bulletin');
      var b = listOf(model).filter(function (x) {
        return x && x.id === id;
      })[0];
      if (!b) return null;
      return { ui: next, stay: true, focus: '#sp-bulletin-' + cssId(b.id) };
    }
    return null;
  }

  /* ── The page's half: the strips ───────────────────────────── */

  var at: Record<string, number> = {}; // file id → the page its strip shows, kept across a redraw
  var watching: WeakMap<Element, IntersectionObserver> = new WeakMap(); // a page drawn → its observer

  function clamp(i: unknown, n: number): number {
    var x = Math.floor(Number(i) || 0);
    return n > 0 ? Math.max(0, Math.min(n - 1, x)) : 0;
  }

  // A page's picture into its slide (and into the full-size page, when it is that one), in place.
  function put(root: Element | null, fid: string, i: number, url: string) {
    if (!url || !PAGE_URL.test(url) || !root || !root.querySelectorAll) return;
    var sel = '.sp-bulletin-file-slide[data-file="' + cssId(fid) + '"][data-page="' + i + '"]';
    Array.prototype.forEach.call(root.querySelectorAll(sel), function (slide) {
      var img = slide.querySelector('img');
      if (img && img.getAttribute('src') === url) return;
      if (!img) {
        img = document.createElement('img');
        img.className = 'sp-bulletin-file-img';
        img.alt = '';
        img.draggable = false;
        slide.appendChild(img);
      }
      img.src = url;
    });
  }

  function fetchPage(root: Element, fid: string, i: number, source: SBulletinSource) {
    var known = source.known ? source.known(fid, i) : '';
    if (known) return put(root, fid, i, known);
    Promise.resolve(source.load(fid, i)).then(
      function (url) {
        put(root, fid, i, url);
      },
      function () {
        /* stays grey */
      },
    );
  }

  function mark(el: Element, i: number, n: number) {
    var dots = el.querySelectorAll('.sp-bulletin-file-dot');
    for (var k = 0; k < dots.length; k++) dots[k].classList.toggle('sp-bulletin-file-dot-on', k === i);
    var c = el.querySelector('.sp-bulletin-file-count');
    if (c) c.textContent = i + 1 + ' / ' + n;
  }

  function wire(root: Element, el: Element, source: SBulletinSource): (() => void) | null {
    var track = el.querySelector('.sp-bulletin-file-track') as HTMLElement;
    if (!track) return null;
    var fid = el.getAttribute('data-bulletin-file') || '';
    var n = el.querySelectorAll('.sp-bulletin-file-slide').length;
    var cur = clamp(at[fid], n);
    if (cur && track.clientWidth) track.scrollLeft = cur * track.clientWidth;
    mark(el, cur, n);
    function want() {
      fetchPage(root, fid, cur, source);
      if (cur + 1 < n) fetchPage(root, fid, cur + 1, source);
    }
    function follow() {
      var w = track.clientWidth;
      var i = w > 0 ? clamp(Math.round(track.scrollLeft / w), n) : 0;
      if (i !== cur) {
        cur = i;
        at[fid] = i;
        mark(el, i, n);
      }
      want();
    }
    track.addEventListener('scroll', follow, { passive: true });
    track.addEventListener('keydown', function (e: KeyboardEvent) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var to = clamp(cur + (e.key === 'ArrowLeft' ? -1 : 1), n);
      track.scrollTo({ left: to * track.clientWidth, behavior: window.MotionSafety.reduced() ? 'auto' : 'smooth' });
    });
    return want;
  }

  /* After the page is drawn into `root`: each strip is wired, and asks for
     its pictures once it comes within 200 px of the screen. The full-size
     page asks for its own. source: { known(fid, i) -> an address here or '',
     load(fid, i) -> Promise of an address, or '' }. opts.scrollRoot: the box
     the page scrolls in, when it is not the window (the preview's device). */
  function attach(root: HTMLElement | null, source: SBulletinSource | null, opts: SBulletinsAttachOpts) {
    if (!root || !root.querySelectorAll || !source) return;
    var was = watching.get(root);
    if (was) was.disconnect();
    watching.delete(root);
    var viewer = root.querySelector('.sp-bulletin-viewer');
    if (viewer && opts && opts.open && opts.open.file) fetchPage(root, opts.open.file, opts.open.page, source);
    var els = Array.prototype.slice.call(root.querySelectorAll('.sp-bulletin-file'));
    if (!els.length) return;
    var wants = new Map();
    els.forEach(function (el) {
      var w = wire(root, el, source);
      if (w) wants.set(el, w);
    });
    if (typeof IntersectionObserver !== 'function') {
      wants.forEach(function (w) {
        w();
      });
      return;
    }
    var near = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e: IntersectionObserverEntry) {
          var w = e.isIntersecting && wants.get(e.target);
          if (w) w();
        });
      },
      { root: (opts && opts.scrollRoot) || null, rootMargin: '200px 0px' },
    );
    els.forEach(function (el) {
      near.observe(el);
    });
    watching.set(root, near);
  }

  /* ── The link's question, placed ───────────────────────────── */

  /* Puts the question (shared/website-ask.js's box) wholly below the card
     that was tapped, or wholly above it, whichever has room for it; when
     neither has, on the larger side with the address shortened to fit (it
     scrolls inside), and if it is still too tall, inside the screen over the
     card but never over the point that was tapped (the tap point wins over the
     screen's edge). So the finger is never under the question, Open Website
     included. Lengths in the screen's own pixels: the
     question is on <body>, outside the zoomed page. */
  function placeAsk(box: HTMLElement | null, card: Element | null) {
    if (!box || !card || !card.getBoundingClientRect || typeof window === 'undefined') return;
    var H = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
    if (!H) return;
    var GAP = 8;
    var EDGE = 8;
    var r = card.getBoundingClientRect();
    var top = Math.max(0, r.top);
    var bottom = Math.min(H, r.bottom);
    var url = box.querySelector('.sp-bulletin-ask-url') as HTMLElement | null;
    box.style.bottom = 'auto';
    box.style.top = EDGE + 'px';
    if (url) {
      url.style.maxHeight = '';
      url.style.overflowY = '';
    }
    var h = box.getBoundingClientRect().height;
    var above = top - GAP - EDGE;
    var below = H - bottom - GAP - EDGE;
    var down = below >= h ? true : above >= h ? false : below >= above;
    var room = down ? below : above;
    if (h > room && url) {
      var uh = url.getBoundingClientRect().height;
      url.style.maxHeight = Math.max(16, uh - (h - room)) + 'px';
      url.style.overflowY = 'auto';
      h = box.getBoundingClientRect().height;
    }
    var t = down ? bottom + GAP : top - GAP - h;
    // Still too tall for either side (a long title at Larger on a short phone): kept inside the
    // screen, over the card if it must, but never over the point the finger tapped (the card's middle).
    if (h > room) {
      t = Math.min(Math.max(t, EDGE), H - EDGE - h);
      var tap = (top + bottom) / 2;
      if (t < tap + GAP && t + h > tap - GAP) {
        var over = tap - GAP - h; // ending above the tap
        var under = tap + GAP; // starting below it
        if (over >= EDGE) t = over;
        else if (under + h <= H - EDGE) t = under;
        // Neither fits the screen: the tap point wins, on the side with more of the question shown.
        else t = tap > H / 2 ? over : under;
      }
    }
    box.style.top = Math.round(t) + 'px';
  }

  /* ── The page full size, fitted ────────────────────────────── */

  /* The picture as tall as the room between where it starts (the page
     scrolled to its top, as it is when the page opens) and the tab bar, less
     the way between pages under it: measured, at this width, Text Size and
     font. opts.scrollRoot: the box the page scrolls in, when it is not the
     window (the preview's device). */
  function fitViewer(root: HTMLElement, opts: SBulletinsAttachOpts) {
    var img = (root && root.querySelector ? root.querySelector('.sp-bulletin-viewer-img') : null) as HTMLElement | null;
    if (!img || typeof window === 'undefined') return;
    var fig = img.parentElement;
    if (!fig || !fig.getBoundingClientRect || !fig.offsetWidth) return;
    var box = opts && opts.scrollRoot;
    var frame = box ? box.getBoundingClientRect() : { top: 0, bottom: window.innerHeight || 0 };
    var scrolled = box ? box.scrollTop : window.scrollY || window.pageYOffset || 0;
    var fr = fig.getBoundingClientRect();
    // The zoom the page is drawn at (Text Size): screen pixels per CSS pixel of the picture.
    var z = fr.width / fig.offsetWidth || 1;
    var floor = frame.bottom;
    var tabs = root.querySelector('.sp-tabs-bottom');
    var tr = tabs && tabs.getBoundingClientRect ? tabs.getBoundingClientRect() : null;
    if (tr && tr.height && tr.top > frame.top + (frame.bottom - frame.top) / 2) floor = Math.min(floor, tr.top);
    var bar = root.querySelector('.sp-bulletin-viewer-bar');
    var under = bar ? bar.getBoundingClientRect().height + 10 * z : 0;
    var start = fr.top + scrolled;
    var room = floor - 8 * z - under - start;
    img.style.maxHeight = Math.max(80, Math.floor(room / z)) + 'px';
  }

  return {
    body: body,
    fitTabs: fitTabs,
    placeAsk: placeAsk,
    fitViewer: fitViewer,
    press: press,
    attach: attach,
    count: count,
    linkOf: linkOf,
    dayHeading: dayHeading,
    timeOf: timeOf,
    PAGE_URL: PAGE_URL,
    // One bubble and the reminder's bar, for the teacher's phone (teacher-mobile/bulletins-bubbles.js).
    bubble: bubbleHtml,
    pinBar: pinBarHtml,
    pinned: pinnedReminder,
  };
})();

window.StudentBulletinsView = StudentBulletinsView; // bridge until the classic files that read it import it
