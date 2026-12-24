import type { Handed } from '../features/add-work/web/useAddWork.ts';
import { droppedIn } from '../features/add-work/web/drops.ts';

let held: Handed = null;

/** Files dropped on another page for a class's assessment, on their way to Add Work. Nothing is saved: they are gone with a
 * reload. A page calls `hold` in the drop itself, before it goes to ADD_WORK_PAGE. */
export const handedFiles = {
  hold: (data: DataTransfer): void => {
    held = droppedIn(data);
  },
  take: (): Handed => {
    // React may ask twice as it draws the page.
    queueMicrotask(() => {
      held = null;
    });
    return held;
  },
};
