// @ts-check
/* top-bar.js — the top bar (renderDock in ui.js), drawn on each page change.

   The bar is drawn once. Moving between pages lights the new tab in place,
   so the sidebar button, the sync dot, Help and the teacher's name stay as
   they are and never flash (Colin, Nov 26, 2026); the bar is drawn again
   only when more than its lit tab has changed. The lit tab's pill glides
   over from the tab just left (shared/seg-glide.js). */
export const TopBar = (function () {
  'use strict';

  /** Where the lit tab's pill sits in its row, read before the bar changes.
   * A pill still gliding (a page that loads its scripts draws the bar twice)
   * is read where it has got to, so the glide carries on.
   **/
  function _litTab(mount: HTMLElement) {
    var seg = mount.querySelector('.tb-seg');
    var on = seg && seg.querySelector<HTMLElement>('.tb-seg-active');
    if (!seg || !on) return null;
    var glide = seg.querySelector('.seg-glide');
    var box = (glide || on).getBoundingClientRect();
    return {
      href: glide ? '' : on.getAttribute('data-href'),
      x: box.left - seg.getBoundingClientRect().left + seg.scrollLeft,
      width: box.width,
    };
  }

  /** The bar without its tabs, and with Help's open state left out (Help
   * changes its button in place): equal when only the lit tab differs.
   **/
  function barKey(html: string) {
    return html
      .replace(/<div class="seg tb-seg">[\s\S]*?<\/div>/, '')
      .replace(/tb-help-btn( is-open)?"/, 'tb-help-btn"')
      .replace(/aria-expanded="(true|false)" aria-controls="help-panel"/, 'aria-controls="help-panel"');
  }

  /** Lights the tab the new bar lights, in place, when the tabs are the same
   * ones. False when they are not.
   **/
  function _relight(mount: HTMLElement, html: string) {
    var seg = mount.querySelector('.tb-seg');
    var part = html.match(/<div class="seg tb-seg">([\s\S]*?)<\/div>/);
    if (!seg || !part) return false;
    var tabs = seg.querySelectorAll('.tb-seg-link');
    var want = part[1].match(/<a [^>]*>/g) || [];
    if (want.length !== tabs.length) return false;
    for (var i = 0; i < tabs.length; i++) {
      if (want[i].indexOf('data-href="' + tabs[i].getAttribute('data-href') + '"') < 0) return false;
    }
    tabs.forEach(function (a, k) {
      var on = want[k].indexOf('tb-seg-active') >= 0;
      a.classList.toggle('tb-seg-active', on);
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    return true;
  }

  function draw(activePage: string) {
    var w = window;
    var mount = document.getElementById('dock-mount') as (HTMLElement & { _fvDock?: string }) | null;
    if (!mount || typeof w.renderDock !== 'function') return;
    var was = typeof mount.querySelector === 'function' ? _litTab(mount) : null;
    var html = w.renderDock(activePage);
    var kept = !!mount._fvDock && barKey(mount._fvDock) === barKey(html) && _relight(mount, html);
    mount._fvDock = html;
    // html-safe: renderDock's tabs, labels and icons are fixed markup (ui.js)
    if (!kept) mount.innerHTML = html;
    // On a phone the tabs scroll sideways; keep the open one in view.
    var seg = typeof mount.querySelector === 'function' ? mount.querySelector<HTMLElement>('.tb-seg') : null;
    var on = seg && seg.querySelector<HTMLElement>('.tb-seg-active');
    if (!seg || !on) return finish(kept);
    if (seg.scrollWidth > seg.clientWidth) {
      seg.scrollLeft = on.offsetLeft - seg.offsetLeft - (seg.clientWidth - on.offsetWidth) / 2;
    }
    if (was && was.href !== on.getAttribute('data-href') && w.SegGlide) {
      var from = { left: seg.getBoundingClientRect().left + was.x - seg.scrollLeft, width: was.width };
      w.SegGlide.run(seg, from, on.getBoundingClientRect());
    }
    finish(kept);
  }

  /** A bar drawn new gets the teacher's name and the sync dot's state. A bar
   * kept shows its sidebar button again: Gradebook and My Sentence Starters
   * hide it while they are open (an inline display), and the next page draws
   * it afresh.
   **/
  function finish(kept: boolean) {
    if (kept) {
      var btn = document.querySelector('#app-dock [data-action="toggleSidebar"]') as HTMLElement | null;
      if (btn) btn.style.display = '';
      return;
    }
    var w = window;
    if (typeof w._populateDockUser === 'function') w._populateDockUser();
    if (w.UI && typeof w.UI.refreshSyncStatusUI === 'function') w.UI.refreshSyncStatusUI();
  }

  return { draw: draw, barKey: barKey };
})();

window.TopBar = TopBar; // bridge until the classic files that read it import it
