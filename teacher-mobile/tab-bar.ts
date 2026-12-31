// @ts-check
/* tab-bar.ts — the phone's tab bar: which tab shows as open, and the tab
   the teacher last used on this device, so the app reopens there (speed
   assessment P6). Students the first time, or when the saved tab is not
   one of the tabs. The key starts with td-, so signing out wipes it
   (shared/supabase.ts, _clearDeviceData). teacher-mobile/shell.ts calls
   this; nothing here draws a tab's screen.

   A fourth tab, Bulletins, is last in the bar only while the build flag
   `bulletins` is on (shared/build-flags.ts; docs/plans/bulletins-plan.md,
   B1f): its button is added to the bar here, the one place it is made. With
   the flag off the page holds no fourth button, the bar has its three tabs as
   before, and a remembered Bulletins opens on Students. */
export const MTabBar = (function () {
  'use strict';

  const KEY = 'td-mobile-tab';
  const BASE = ['students', 'observe', 'grade'];

  function _bulletinsOn() {
    const flags = window.BuildFlags;
    return !!(flags && typeof flags.on === 'function' && flags.on('bulletins'));
  }

  // The tabs in the bar, in order.
  function tabs() {
    return _bulletinsOn() ? BASE.concat('bulletins') : BASE.slice();
  }

  const BULLETINS_BUTTON =
    '<button class="m-tab-item m-bulletin-tab" role="tab" aria-selected="false" data-tab="bulletins">' +
    '<svg class="m-tab-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect x="4" y="4" width="16" height="16" rx="3" /><path class="m-tab-mark" d="M9 4v5l1.5-1 1.5 1V4" /></svg>' +
    '<span class="m-tab-label">Bulletins</span></button>';

  // The Bulletins button, last in the bar, is there only with the flag on.
  function show() {
    const bar = document.getElementById('m-tab-bar');
    const has = bar && bar.querySelector('.m-tab-item[data-tab="bulletins"]');
    if (!bar || !!has === _bulletinsOn()) return;
    if (has) has.remove();
    // html-safe: fixed markup.
    else bar.insertAdjacentHTML('beforeend', BULLETINS_BUTTON);
  }

  // The tab bar shows `tab` as the open one.
  function paint(tab: string) {
    show();
    document.querySelectorAll('.m-tab-item').forEach(function (t) {
      const isActive = t.getAttribute('data-tab') === tab;
      t.classList.toggle('m-tab-active', isActive);
      t.setAttribute('aria-selected', isActive ? 'true' : 'false');
      const icon = t.querySelector('.m-tab-icon') as HTMLElement | null;
      if (icon) icon.style.fill = isActive ? 'var(--active)' : 'none';
    });
  }

  // The tab to open on: the last one used on this device, else Students.
  function saved() {
    try {
      const tab = localStorage.getItem(KEY);
      return tab && tabs().indexOf(tab) !== -1 ? tab : 'students';
    } catch (e) {
      return 'students';
    }
  }

  function remember(tab: string) {
    try {
      if (tabs().indexOf(tab) !== -1) localStorage.setItem(KEY, tab);
    } catch (e) {
      /* storage off: the next open starts on Students */
    }
  }

  let _go: ((tab: string) => void) | null = null;
  let _asked: string | null = null;

  // Hears the bar's taps from the moment it shows. The classes may still be on their way: then the last tab tapped
  // shows as the open one, and is the one the app opens on.
  function listen() {
    (document.getElementById('m-tab-bar') as HTMLElement).addEventListener('click', function (e) {
      const item = (e.target as HTMLElement).closest('.m-tab-item');
      if (!item) return;
      const tab = item.getAttribute('data-tab') as string;
      if (_go) return _go(tab);
      _asked = tab;
      paint(tab);
    });
  }

  // The classes are here: the tab to open on. Every tap from now on goes to `go`.
  function open(go: (tab: string) => void) {
    const tab = _asked || saved();
    if (_asked) remember(_asked);
    _asked = null;
    _go = go;
    return tab;
  }

  return {
    KEY: KEY,
    paint: paint,
    saved: saved,
    remember: remember,
    tabs: tabs,
    show: show,
    listen: listen,
    open: open,
  };
})();

window.MTabBar = MTabBar; // bridge until the classic files that read it import it
