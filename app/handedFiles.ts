import type { Handed } from '../features/add-work/web/useAddWork.ts';
import { droppedIn, foundFrom } from '../features/add-work/web/drops.ts';

let held: Handed = null;

/** Files given on another page for a class's assessment, on their way to Add Work. Nothing is saved: they are gone with a
 * reload. A page calls one of these before it goes to ADD_WORK_PAGE. */
export const handedFiles = {
  /** What was dropped, in the drop itself, folders and all; or the files a chooser gave, a folder's too. */
  hold: (given: DataTransfer | readonly File[]): void => {
    held = { files: given instanceof DataTransfer ? droppedIn(given) : foundFrom(given), isScan: false };
  },
  /** One PDF of the whole pile, whatever it is called: Split the Scan opens on it. */
  holdScan: (scan: File): void => {
    held = { files: foundFrom([scan]), isScan: true };
  },
  take: (): Handed => {
    // React may ask twice as it draws the page.
    queueMicrotask(() => {
      held = null;
    });
    return held;
  },
};
