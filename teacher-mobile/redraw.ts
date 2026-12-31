// @ts-check
/* redraw.ts: how the phone app reaches its data. Every file that moves to the new data layer does this:
   1. Read, save and open by name from ../data-api/, and take a page's rules from ../features/<page>/model/. Import each one
      where it is used. Nothing of shared/data*.ts, and no name of it on window.
   2. On the new database data-api/ answers in place of data-api/, under the same names (scripts/new-door.mjs). So ask only for
      what both have. Something missing is added to both, the way its neighbours are done.
   3. Keep nothing of what was read: read again each time a screen is drawn. An answer costs nothing until the data moves.
   4. A press changes its own screen in place, as it always has. It calls the save, then draws what it changed.
   5. What changed elsewhere (another device, another tab, the server) draws the open tab afresh, in the same place:
      `watchForChanges` below, called once by shell.ts. A tab listens for nothing itself, but for news of its own that
      this doesn't bring, as Bulletins has: it hears `onChange` only while it shows, and changes its screen in place.
   6. The sync dot is `paintSyncDot`. A save that can't go says so there and nowhere else.
   7. The phone's own words and grades stay as they are: a grade is the door's, never worked out here.
   8. Add the file to CROSSED in tests/phone-crossed-files.test.js, which fails if it asks today's layer again. */
import { onChange, onElsewhere } from '../data-api/changes.ts';
import { readSaving, trySavingAgain } from '../data-api/saving.ts';

const DOT = { saved: 'idle', saving: 'syncing', problem: 'error' } as const;

/** Every sync dot on the page: one for each open screen, and the one under it stays mounted. Drawn with each screen. */
export function paintSyncDot() {
  const { state, words } = readSaving();
  document.querySelectorAll<HTMLElement>('[id="sync-indicator-dot"]').forEach(dot => {
    dot.className = 'tb-sync-dot ' + DOT[state];
    dot.title = words;
    dot.setAttribute('aria-label', words);
  });
}

let tipTimer = 0;

/** A tap on the dot: its words under it for four seconds, as the desktop's hover title shows them. A red one also tries
    again. */
export function showSyncTip(button: HTMLElement) {
  const dot = button.querySelector<HTMLElement>('.tb-sync-dot');
  if (!dot) return;
  if (dot.classList.contains('error')) trySavingAgain();
  let tip = button.querySelector('.m-sync-tip');
  if (!tip) {
    tip = document.createElement('span');
    tip.className = 'm-sync-tip';
    button.append(tip);
  }
  tip.textContent = dot.title || 'All changes saved';
  clearTimeout(tipTimer);
  const shown = tip;
  tipTimer = window.setTimeout(() => shown.remove(), 4000);
}

/** `redraw` draws the open tab again. It is not called while the teacher types or presses. */
export function watchForChanges(redraw: () => void) {
  onChange(({ saving }) => saving && paintSyncDot());
  onElsewhere(redraw);
}
