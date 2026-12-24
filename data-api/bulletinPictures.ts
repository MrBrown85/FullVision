// A bulletin's photo, for a note that has no words, and how many students a class's bulletins reach.
import { kept } from './changes.ts';
import type { BulletinId, ClassId } from './ids.ts';
import './layer.ts';
import {
  bulletinsOffered,
  bulletinsState,
  getBulletinPage,
  getBulletins,
  getBulletinsMeta,
} from '../shared/data-bulletins.ts';

/** Whether the server has ever answered for the class: until it has, nothing is said of its bulletins. A later read that
 * fails leaves what was read. */
export const readHasBulletins = (classId: ClassId): boolean =>
  bulletinsState(classId) === 'ok' && bulletinsOffered(classId);

export const readReach = kept((classId: ClassId): { readonly canSee: number; readonly paused: number } => {
  const { can_see: canSee, paused } = getBulletinsMeta(classId);
  return { canSee, paused };
});

/** An address for its first photo, on this device alone. Null when there is none, or it can't be read now. */
export async function openBulletinPhoto(classId: ClassId, id: BulletinId): Promise<string | null> {
  const [file] = getBulletins(classId).find(bulletin => String(bulletin.id) === id)?.files ?? [];
  const page = file && file.kind === 'photo' ? await getBulletinPage(classId, file, 0) : null;
  return page?.url ?? null;
}
