// What the iPhone app before Dec 29 2026 had yet to send: its saves, in the app's own storage or in the rows the app after
// it kept them in, and its photos, beside the new layer's files. Nothing sends them now, and they stay on the phone until
// their teacher signs out (browser-store.ts, forgetAccount), which counts them first.
import type { TeacherId } from '../ids.ts';
import type { OldSave } from '../old-save.ts';
import { isWork } from '../old-save.ts';
import { shelf } from './shelf.ts';

/** Nothing: that app had no Report a Problem, the one kind of save still sent (../before.ts). */
export const takeBefore = async (): Promise<void> => undefined;

/** How many changes, photos and `reports` of this teacher's signing out would lose. */
export async function countBefore(teacher: TeacherId | null, reports: () => readonly string[]): Promise<number> {
  const kept = teacher ? shelf().read<OldSave>(`fullvision ${teacher} from before`) : [];
  const saves = [...kept.map(([, save]) => save), ...shelf().outboxAtStart<OldSave>()];
  const photos = (await shelf().files.list()).filter(isOfBefore(teacher));
  const isTheirs = ({ owner }: OldSave): boolean => !owner || !teacher || owner === teacher;
  const changes = saves.filter(each => isWork(each) && isTheirs(each));
  return new Set([...changes.map(({ id }) => id), ...reports()]).size + photos.length;
}

/** Whether a file is a photo of that app's, and this teacher's. Only those have `ids`. */
export const isOfBefore =
  (teacher: TeacherId | null) =>
  ({ ids, owner }: { readonly ids?: unknown; readonly owner?: string | null }): boolean =>
    Boolean(ids) && (!owner || !teacher || owner === teacher);
