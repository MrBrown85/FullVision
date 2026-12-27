// A bulletin's photo, for a note that has no words, and how many students a class's bulletins reach.
import { readAudience } from './bulletinReaders.ts';
import { kept } from './changes.ts';
import type { BulletinId, ClassId } from './ids.ts';
import { layer } from './parts.ts';

/** Whether the server has ever said who can see them: until it has, nothing is said of its bulletins. */
export const readHasBulletins = (classId: ClassId): boolean => readAudience(classId) !== null;

export const readReach = kept((classId: ClassId): { readonly canSee: number; readonly paused: number } => {
  const { canSee, paused } = readAudience(classId) ?? { canSee: [], paused: [] };
  return { canSee: canSee.length, paused: paused.length };
});

const addresses = new Map<string, string>();

/** An address for its first photo, on this device alone. Null when there is none, or it can't be read now. */
export async function openBulletinPhoto(classId: ClassId, id: BulletinId): Promise<string | null> {
  const { bulletins, files, things } = layer();
  const photo = bulletins.list(classId).find(each => each.id === id)?.files[0];
  const page = photo?.kind === 'photo' && photo.pages[0];
  const file = page ? things.read(classId, 'file', page) : null;
  if (!file) return null;
  const had = addresses.get(file.id);
  if (had) return had;
  const picture = await files.open(classId, file, 'whole').catch(() => null);
  if (!picture) return null;
  const address = URL.createObjectURL(picture);
  addresses.set(file.id, address);
  return address;
}
