// FullVision Was Updated: this copy is too old for the server to take its saves, which wait on this device. When the card
// shows, what it says, and what Later and Reload do are today's app's (shared/app-old.ts). The Mac asks only whether it is.
import './layer.ts';
import { AppLevel } from '../shared/app-level.ts';
import { drawCardWith } from '../shared/app-old.ts';
import { tellData } from '../shared/data-heard.ts';

export { pressLater, pressReload } from '../shared/app-old.ts';

let words = '';
drawCardWith(now => {
  words = now;
  tellData('saving');
});

/** What the card says. '' while there is none. */
export const readUpdated = (): string => words;

/** Whether this copy is too old to save. The Mac can't load a newer one in its own place, so it has its own words for it. */
export const isTooOld = (): boolean => AppLevel.needs > 0;
