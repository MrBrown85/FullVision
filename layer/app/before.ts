// What the iPhone app before Dec 29 2026 had yet to send: its saves, in the app's own storage or in the rows the app after
// it kept them in, and its photos, beside the new layer's files. Nothing sends them now, and they stay on the phone until
// their teacher signs out (browser-store.ts, forgetAccount), which counts them first.
import type { TeacherId } from '../ids.ts';
import { shelf } from './shelf.ts';

interface Save {
  readonly id: string;
  readonly owner?: string | null;
  readonly endpoint?: string;
}

/** Only says which class was looked at. */
const SAVES_NOTHING = 'note_course_opened';

/** How many changes and photos of this teacher's signing out would lose. */
export async function countBefore(teacher: TeacherId | null): Promise<number> {
  const kept = teacher ? shelf().read<Save>(`fullvision ${teacher} from before`) : [];
  const saves = [...kept.map(([, save]) => save), ...shelf().outboxAtStart<Save>()];
  const photos = (await shelf().files.list()).filter(isOfBefore(teacher));
  const isTheirs = ({ owner }: Save): boolean => !owner || !teacher || owner === teacher;
  const changes = saves.filter(each => each.endpoint !== SAVES_NOTHING && isTheirs(each));
  return new Set(changes.map(({ id }) => id)).size + photos.length;
}

/** Whether a file is a photo of that app's, and this teacher's. Only those have `ids`. */
export const isOfBefore =
  (teacher: TeacherId | null) =>
  ({ ids, owner }: { readonly ids?: unknown; readonly owner?: string | null }): boolean =>
    Boolean(ids) && (!owner || !teacher || owner === teacher);
