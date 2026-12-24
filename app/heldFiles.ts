import type { Dropped } from '../features/add-work/web/drops.ts';
import { filesDropped } from '../features/add-work/web/drops.ts';

/** Files dropped on another page, on their way to Add Work. */
let held: { readonly page: string; readonly files: Promise<readonly Dropped[]> | null } | null = null;

/** Takes what was dropped, now: a browser gives up a folder only during the drop itself. `page`: where they were dropped,
 * which Add Work goes back to. */
export function holdFiles(page: string, data: DataTransfer | null): void {
  held = { page, files: data && filesDropped(data) };
}

/** Once: a reload of Add Work starts with none. */
export function takeHeld(): NonNullable<typeof held> {
  const taken = held ?? { page: '/assignments', files: null };
  held = null;
  return taken;
}
