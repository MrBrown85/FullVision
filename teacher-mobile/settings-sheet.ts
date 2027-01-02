// @ts-check
/* settings-sheet.ts — the phone's Settings sheet from the top bar's ⋯, drawn
   in the phone's form style (Nov 26 2026): Done at the right, the account,
   Help and Switch to Desktop as rows, Sign Out as a filled button. The time of
   the last sync is a quiet row, shown only when there is one; the sync dot
   carries every sync problem. App Icon Count (../data-api/iconCount.ts)
   is a row with a switch, only in the installed home-screen app.
   shell.ts opens it. */
import { deletionWords } from '../data-api/account.ts';
import { isDemo } from '../data-api/open.ts';
import { readIconCount, readIconCountLimit, turnIconCount } from '../data-api/iconCount.ts';

(function () {
  'use strict';
  const w = window;

  const CHEVRON =
    '<svg class="m-set-chev" width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5"/></svg>';

  /** The App Icon Count row, or '' where the icon can't have a number.
   * html-safe: fixed markup and the door's own fixed line, through MComponents.esc.
   **/
  function iconCountRow() {
    const isOn = readIconCount();
    if (isOn === null) return '';
    const limit = readIconCountLimit('phone');
    return (
      '<label class="m-form-row m-set-row m-badge-row"><span class="fv-badge-words"><span>App Icon Count</span></span>' +
      '<input type="checkbox" role="switch" data-app-badge="teacher"' +
      (isOn ? ' checked' : '') +
      '></label><p class="fv-badge-line" data-app-badge-line role="status"' +
      (limit ? '' : ' hidden') +
      '>' +
      w.MComponents.esc(limit) +
      '</p>'
    );
  }

  // Heard before today's own listener for the switch, which the desktop app has.
  document.addEventListener(
    'change',
    async function (e) {
      const input = e.target as HTMLInputElement;
      if (input.getAttribute?.('data-app-badge') !== 'teacher') return;
      e.stopImmediatePropagation();
      input.disabled = true;
      await turnIconCount(input.checked); // whether it could be turned on
      input.disabled = false;
      input.checked = readIconCount() === true;
      const line = (input.closest('label') as HTMLElement).nextElementSibling as HTMLElement;
      line.textContent = readIconCountLimit('phone');
      line.hidden = !line.textContent;
    },
    true,
  );

  /** html-safe: the name, email, time and version go through MComponents.esc; the rest is fixed markup.
   **/
  function html(o: { name?: string; email?: string; syncedAt?: string | number | Date | null; version: string }) {
    const MC = w.MComponents;
    const syncRow = o.syncedAt
      ? '<div class="m-form-row m-set-row"><span>Last Synced</span><span class="m-set-value">' +
        MC.esc(MC.relativeTime(String(o.syncedAt))) +
        '</span></div>'
      : '';
    const account =
      o.name || o.email
        ? '<div class="m-set-account">' +
          (o.name ? '<div class="m-set-name">' + MC.esc(o.name) + '</div>' : '') +
          (o.email ? '<div class="m-set-email">' + MC.esc(o.email) + '</div>' : '') +
          '</div>'
        : '';
    return (
      '<div class="m-set-sheet">' +
      '<div class="m-set-head"><h2 class="m-set-title">Settings</h2>' +
      '<button type="button" class="m-set-done" data-action="m-sheet-cancel">Done</button></div>' +
      account +
      '<div class="m-set-list">' +
      syncRow +
      iconCountRow() +
      // Help opens the help site in a new tab.
      '<a class="m-form-row m-set-row m-help-link" href="/help" target="_blank" rel="noopener"><span>Help</span>' +
      CHEVRON +
      '</a>' +
      '<button type="button" class="m-form-row m-set-row" data-action="m-switch-desktop"><span>Switch to Desktop</span>' +
      CHEVRON +
      '</button>' +
      '</div>' +
      '<button type="button" class="m-btn-primary m-set-signout" data-action="m-sign-out">Sign Out</button>' +
      (isDemo()
        ? ''
        : '<button type="button" class="m-set-delete" data-action="m-delete-account">Delete Account</button>') +
      '</div>'
    );
  }

  /** Delete Account's own question, in the sheet's place. `problem`: why the last press did not do it, or ''.
   * html-safe: the words go through MComponents.esc; the rest is fixed markup.
   **/
  function deleteHtml(problem: string) {
    const esc = w.MComponents.esc;
    return (
      '<div class="m-set-head"><h2 class="m-set-title" id="m-set-delete-title" tabindex="-1">Delete Account</h2></div>' +
      '<p class="m-set-words">' +
      esc(deletionWords()) +
      '</p><p class="m-set-problem" role="alert">' +
      esc(problem) +
      '</p>' +
      '<button type="button" class="m-btn-primary m-set-signout" data-action="m-delete-account-yes">Delete Account</button>' +
      '<button type="button" class="m-btn-primary m-set-cancel" data-action="m-sheet-cancel">Cancel</button>'
    );
  }

  w.MSettingsSheet = { html: html, deleteHtml: deleteHtml };
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
