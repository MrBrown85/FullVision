// @ts-check
/* app-old.js — the database refused this copy of the app as too old (shared/app-level.js says `fv:app-old`;
   docs/plans/old-app-version-check-plan.md).

   The outbox holds what it has at once: each save stays on the device, and the new app sends it after the reload. A
   tab in the background reloads by itself, once for each number asked for. A tab in use shows one card with Reload,
   which blocks nothing: the teacher can go on, and each save waits with the others. */
import { AppLevel, FV_APP_LEVEL, appSending, reloadedForLevel } from './app-level.js';
import {
  AUTO_UPDATE_SHOWN_GRACE_MS,
  _autoUpdate,
  _autoUpdateEditing,
  _autoUpdateIsField,
  _autoUpdateReload,
} from './auto-update.js';
import { _updateSyncIndicator } from './data.js';
import { html, setHtml } from './html.js';

const LOOK_AGAIN_MS = 3000;
const WAIT_FOR_SENDS_MS = 8000;
const PUT_AWAY_FOR = 'fv-app-card-away'; // in sessionStorage: the number the teacher pressed Later for

const state = { timer: 0, looks: 0, finish: false };

/** @returns {QueueStats | null} */
const outbox = () =>
  window.v2Queue ? /** @type {QueueStats} */ (/** @type {unknown} */ (window.v2Queue.stats())) : null;

/** A reload now would cut a save off, or lose one that is not on the device. Held saves are safe, so they don't
 * count, and neither do the promises waiting on them (shared/data.js counts those as unfinished for good). */
function wouldLose() {
  const s = outbox();
  return appSending() || (!!s && (!s.loaded || s.storageFull || s.signInHeld || s.flushing || s.deadLettered > 0));
}

/** The teacher is looking at this tab and has touched it since it opened or was last shown. */
function inUse() {
  if (document.visibilityState === 'hidden' || !_autoUpdate.inputAt) return false;
  return _autoUpdate.inputAt >= _autoUpdate.shownAt || Date.now() - _autoUpdate.shownAt > AUTO_UPDATE_SHOWN_GRACE_MS;
}

function putAway() {
  try {
    return sessionStorage.getItem(PUT_AWAY_FOR) === String(AppLevel.needs);
  } catch {
    return false;
  }
}

/** What the card says. Saves made directly (Report Issues, scan labels) are not kept when refused, so it speaks only
 * of changes that wait. @param {{ queued: number, storageFull: boolean } | null} s @param {boolean} finish */
export function cardWords(s, finish) {
  if (finish) return 'Finish what you are writing, then reload.';
  if (s && s.storageFull)
    return 'This device is full, so some changes are only in this tab. Copy them before you reload.';
  if (s && s.queued > 0) return 'Reload to finish saving. Changes waiting to save are kept on this device.';
  return 'Reload to keep saving.';
}

/** @param {string} words */
const cardView = words =>
  html`<h2>FullVision Was Updated</h2>
    <p>${words}</p>
    <div class="app-old-row">
      <button type="button" class="app-old-later" data-act="later">Later</button>
      <button type="button" class="app-old-reload" data-act="reload">Reload</button>
    </div>`;

function drawCard() {
  let card = document.getElementById('app-old-card');
  const words = cardWords(outbox(), state.finish);
  if (card) {
    const p = card.querySelector('p');
    if (p && p.textContent !== words) p.textContent = words;
    return;
  }
  card = document.createElement('section');
  card.id = 'app-old-card';
  card.className = 'app-old-card no-print';
  card.setAttribute('role', 'status');
  setHtml(card, cardView(words));
  card.addEventListener('click', e => {
    const act = /** @type {HTMLElement} */ (e.target).dataset.act;
    if (act === 'reload') pressReload();
    if (act === 'later') {
      try {
        sessionStorage.setItem(PUT_AWAY_FOR, String(AppLevel.needs));
      } catch {
        /* it comes back with the next look */
      }
      card?.remove();
    }
  });
  document.body.appendChild(card);
}

/** The card's Reload, and a click on the red sync dot. */
export async function pressReload() {
  // The field in use is left first, so what was typed there is saved or queued as it always is.
  const at = /** @type {HTMLElement | null} */ (document.activeElement);
  if (at && _autoUpdateIsField(at)) at.blur();
  await new Promise(resolve => setTimeout(resolve, 0));
  if (_autoUpdateEditing() && !state.finish) {
    state.finish = true;
    return drawCard();
  }
  const until = Date.now() + WAIT_FOR_SENDS_MS;
  while (AppLevel.sending > 0 && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 100));
  reloadedForLevel(true);
  _autoUpdateReload();
}

/** Reload if this is a good moment; else see that a teacher using the tab has the card. */
function look() {
  if (_autoUpdate.reloading) return;
  state.looks++;
  if (!inUse() && !reloadedForLevel() && !wouldLose() && !_autoUpdateEditing()) {
    reloadedForLevel(true);
    return _autoUpdateReload();
  }
  // In use; or in view with something a reload would lose, for more than a moment.
  if (document.visibilityState !== 'hidden' && (inUse() || state.looks > 1) && !putAway()) drawCard();
}

window.addEventListener('fv:app-old', e => {
  e.preventDefault(); // this file's reload, not the plain one
  if (window.v2Queue) window.v2Queue.holdForReload();
  AppLevel.reload = pressReload;
  _updateSyncIndicator(); // the dot says it at once
  state.looks = 0;
  if (!state.timer) state.timer = window.setInterval(look, LOOK_AGAIN_MS);
  // After the answer has reached the code that asked.
  setTimeout(look, 0);
});
document.addEventListener('visibilitychange', () => {
  if (AppLevel.needs) look();
});
if (window.v2Queue) window.v2Queue.configure({ appLevel: FV_APP_LEVEL });
