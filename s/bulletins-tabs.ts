// @ts-check
/* bulletins-tabs.js — Bulletins: the bottom tab bar's labels. Moved from s/bulletins-view.js
   on 2026-12-06 with scripts/split/cut.mjs, as text, unchanged. StudentBulletinsView hands
   over what this file uses through configure(). It loads before bulletins-view.js. */
export const StudentBulletinsTabs = (function () {
  'use strict';

  function configure() {}

  /* ── The tab bar with Bulletins in it ──────────────────────── */

  /* How wide a label's longest word is, in ems, in the widest face it may be
     drawn in (Verdana or DejaVu Sans, bold when its tab is on): 0.69 em a
     letter, "Assignments" 7.6 em (s/page-view.css measured 7.3 and kept 7.6). */
  const EM_A_LETTER = 0.69;
  function wordEms(label: string) {
    let longest = 0;
    String(label || '')
      .split(/\s+/)
      .forEach(function (w) {
        longest = Math.max(longest, w.length);
      });
    return Math.max(1, longest) * EM_A_LETTER;
  }

  /* Sizes the bottom bar that has Bulletins in it, from the bar as drawn.
     The tabs are equal, so the icons are evenly spaced (Colin, Nov 24 2026:
     they sat off-centre when each tab was as wide as its label's longest
     word). Each label is as wide as its longest word and centred under its
     icon; it may reach past its tab into a neighbour's room, never into the
     neighbour's label or off the bar. One label size for all, the largest
     that keeps every two neighbours apart (2 px each side of every tab, on
     the screen) and the end labels on the bar, 12 px at most. Counts the
     tabs that are there (three, four, five), and measures the bar's own
     width and zoom, so it holds in the student's page and in the preview's
     phone frame at every Text Size. A bar without Bulletins is left as
     s/page-view.css draws it. */
  function fitTabs(root: Element) {
    if (!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll('.sp-tabs-bottom'), function (bar) {
      if (!bar.querySelector(':scope > .sp-tab[data-tab="bulletins"]')) return;
      const tabs = Array.prototype.slice.call(bar.querySelectorAll(':scope > .sp-tab'));
      const r = bar.getBoundingClientRect();
      const icon = bar.querySelector('.sp-tab-icon');
      const ir = icon ? icon.getBoundingClientRect() : null;
      if (!r.width || !ir || !ir.width || !tabs.length) return;
      // Screen pixels per CSS pixel: the icon is drawn 22 CSS px wide.
      const z = ir.width / 22;
      const ems = tabs.map(function (t) {
        const l = t.querySelector('.sp-tab-label');
        return wordEms(l ? l.textContent : '');
      });
      // A tab's width less 2 px a side on the screen, in the page's pixels:
      // the room an end label has, and two neighbours share.
      const room = r.width / z / tabs.length - 4 / z;
      let font = Math.min(12, room / ems[0], room / ems[ems.length - 1]);
      for (let k = 0; k + 1 < ems.length; k++) font = Math.min(font, (2 * room) / (ems[k] + ems[k + 1]));
      bar.classList.add('sp-bulletin-tabs');
      bar.style.setProperty('--sp-bulletin-tab-font', font + 'px');
      bar.style.setProperty('--sp-bulletin-tab-pad', 2 / z + 'px');
      const widths = ems.map(function (e) {
        return e * font;
      });
      tabs.forEach(function (t, i) {
        t.style.flexGrow = '';
        const l = t.querySelector('.sp-tab-label');
        if (l) l.style.width = widths[i] + 'px';
      });
      // A label of two words ("My Learning") stays on one line where it
      // fits whole, as drawn, beside its neighbours and on the bar.
      tabs.forEach(function (t, i) {
        const l = t.querySelector('.sp-tab-label');
        if (!l || !/\s/.test(l.textContent.trim())) return;
        l.style.width = 'max-content';
        const whole = Math.ceil(l.getBoundingClientRect().width / z) + 1;
        const fits =
          whole <= (i === 0 || i === tabs.length - 1 ? room : 2 * room) &&
          (i === 0 || (whole + widths[i - 1]) / 2 <= room) &&
          (i === tabs.length - 1 || (whole + widths[i + 1]) / 2 <= room);
        if (fits) widths[i] = Math.max(widths[i], whole);
        l.style.width = widths[i] + 'px';
      });
    });
  }

  /* The reminder's bar sticks just under the header, however tall the header is at this Text Size. And how tall
     the bar is, so a bulletin brought into view stops below it, never under it. */
  function fitPin(root: Element) {
    const view = root.querySelector<HTMLElement>('.sp-view');
    if (!view) return;
    const head = root.querySelector<HTMLElement>('.sp-head');
    if (head && head.offsetHeight) view.style.setProperty('--sp-bulletin-under', head.offsetHeight + 'px');
    const pinbar = root.querySelector<HTMLElement>('.sp-bulletin-pinbar');
    view.style.setProperty('--sp-bulletin-pin', (pinbar ? pinbar.offsetHeight : 0) + 'px');
  }

  return {
    configure: configure,
    fitTabs: fitTabs,
    fitPin: fitPin,
    wordEms: wordEms,
  };
})();

window.StudentBulletinsTabs = StudentBulletinsTabs; // bridge until the classic files that read it import it
