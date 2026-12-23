// FullVision Was Updated: this copy is too old for the server to take its saves, which wait on this device. When the card
// shows, what it says, and what Later and Reload do are today's app's (shared/app-old.ts). The web only.
import { drawCardWith, tellData } from './layer.ts';

export { pressLater, pressReload } from './layer.ts';

let words = '';
drawCardWith(now => {
  words = now;
  tellData('saving');
});

/** What the card says. '' while there is none. */
export const readUpdated = (): string => words;
