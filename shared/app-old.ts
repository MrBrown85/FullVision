// @ts-check
/* app-old.js — the database refused this copy of the app as too old (shared/app-level.js says `fv:app-old`;
   docs/plans/old-app-version-check-plan.md).

   The outbox holds what it has at once: each save stays on the device, and the new app sends it after the reload. A
   tab in the background reloads by itself, once for each number asked for. A tab in use shows one card with Reload,
   which blocks nothing: the teacher can go on, and each save waits with the others. The new app draws that card itself
   (drawCardWith); when it shows, what it says and what its buttons do are here for both. */
import { AppLevel, FV_APP_LEVEL, appSending, reloadedForLevel } from './app-level.ts';
import {
  AUTO_UPDATE_SHOWN_GRACE_MS,
  _autoUpdate,
  _autoUpdateEditing,
  _autoUpdateIsField,
  _autoUpdateReload,
} from './auto-update.ts';
import { _updateSyncIndicator } from './data-sync-status.ts';
import { html, setHtml } from './html.ts';

const LOOK_AGAIN_MS = 3000;
const WAIT_FOR_SENDS_MS = 8000;
const PUT_AWAY_FOR = 'fv-app-card-away'; // in sessionStorage: the number the teacher pressed Later for

const state = { timer: 0, looks: 0, finish: false };

const outbox = (): QueueStats | null => (window.v2Queue ? (window.v2Queue.stats() as unknown as QueueStats) : null);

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
 * of changes that wait.*/
export function cardWords(s: { queued: number; storageFull: boolean } | null, finish: boolean) {
  if (finish) return 'Finish what you are writing, then reload.';
  if (s && s.storageFull)
    return 'This device is full, so some changes are only in this tab. Copy them before you reload.';
  if (s && s.queued > 0) return 'Reload to finish saving. Changes waiting to save are kept on this device.';
  return 'Reload to keep saving.';
}

const cardView = (words: string) =>
  html`<h2>FullVision Was Updated</h2>
    <p>${words}</p>
    <div class="app-old-row">
      <button type="button" class="app-old-later" data-act="later">Later</button>
      <button type="button" class="app-old-reload" data-act="reload">Reload</button>
    </div>`;

/** Today's card. No words: it goes. */
function drawCard(words: string) {
  let card = document.getElementById('app-old-card');
  if (!words) return card?.remove();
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
    const act = (e.target as HTMLElement).dataset.act;
    if (act === 'reload') pressReload();
    if (act === 'later') pressLater();
  });
  document.body.appendChild(card);
}

let draw: (words: string) => void = drawCard;
/** The page draws the card its own way (data-api/updated.ts). It hears the words, or none when the card goes. */
export const drawCardWith = (own: (words: string) => void) => void (draw = own);
const showCard = () => draw(cardWords(outbox(), state.finish));

/** The card's Later: it stays away until a newer number is asked for. */
export function pressLater() {
  try {
    sessionStorage.setItem(PUT_AWAY_FOR, String(AppLevel.needs));
  } catch {
    /* it comes back with the next look */
  }
  draw('');
}

/** The card's Reload, and a click on the red sync dot. */
export async function pressReload() {
  // The field in use is left first, so what was typed there is saved or queued as it always is.
  const at = document.activeElement as HTMLElement | null;
  if (at && _autoUpdateIsField(at)) at.blur();
  await new Promise(resolve => setTimeout(resolve, 0));
  if (_autoUpdateEditing() && !state.finish) {
    state.finish = true;
    return showCard();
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
  if (document.visibilityState !== 'hidden' && (inUse() || state.looks > 1) && !putAway()) showCard();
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
