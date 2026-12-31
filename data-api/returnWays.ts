// What a change to a class's student page does to its drafts.
import type { PageChange } from './pageSwitches.ts';

/** Whether the change stops the class holding grades back, which returns every draft waiting. */
export const releasesDrafts = (change: PageChange): boolean =>
  'isOn' in change ? !change.isOn : change.returns === 'on_save';
