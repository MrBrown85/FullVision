// A bulletin's photo, for a note that has no words, and how many students a class's bulletins reach.
import { readAudience } from './bulletinReaders.ts';
import type { FileId } from '../layer/ids.ts';
import { kept } from './changes.ts';
import type { BulletinId, ClassId } from './ids.ts';
import { layer } from './parts.ts';

/** Whether the server has ever said who can see them: until it has, nothing is said of its bulletins. */
export const readHasBulletins = (classId: ClassId): boolean => readAudience(classId) !== null;

export const readReach = kept((classId: ClassId): { readonly canSee: number; readonly paused: number } => {
  const { canSee, paused } = readAudience(classId) ?? { canSee: [], paused: [] };
  return { canSee: canSee.length, paused: paused.length };
});

const addresses = new Map<FileId, string>();

/** An address for one page, on this device alone. Null when it can't be read now. */
export async function openPage(classId: ClassId, id: FileId): Promise<string | null> {
  const { files, things } = layer();
  const file = things.read(classId, 'file', id);
  const picture = file && !addresses.has(id) ? await files.open(classId, file, 'whole').catch(() => null) : null;
  if (picture && !addresses.has(id)) addresses.set(id, URL.createObjectURL(picture));
  return addresses.get(id) ?? null;
}

/** Lets go of every picture shown, once their page is left. */
export function letGoOfPictures(): void {
  for (const address of addresses.values()) URL.revokeObjectURL(address);
  addresses.clear();
}

/** An address for its first photo. Null when there is none, or it can't be read now. */
export async function openBulletinPhoto(classId: ClassId, id: BulletinId): Promise<string | null> {
  const [photo] = layer().things.read(classId, 'bulletin', id)?.files ?? [];
  const page = photo?.kind === 'photo' && photo.pages[0];
  return page ? openPage(classId, page) : null;
}
