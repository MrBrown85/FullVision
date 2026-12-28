// The files of a bulletin: one chosen is made into pages as today, and waits on this page until it is posted. The pictures
// of one already posted are read here.
import type { BulletinFileId, BulletinId, ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { openPage } from './bulletinPictures.ts';

export {
  heldFiles,
  holdBulletinFile,
  letGoOfFiles,
  makeBulletinFile,
  MOST_BULLETIN_PAGES,
} from '../data-api/bulletinFiles.ts';
export type { FileRefusal, NewBulletinFile } from '../data-api/bulletinFiles.ts';
export { letGoOfPictures } from './bulletinPictures.ts';

/** The address of one page's picture, from 0. Null when it can't be shown. */
export async function bulletinPicture(
  classId: ClassId,
  bulletinId: BulletinId,
  fileId: BulletinFileId,
  page: number,
): Promise<string | null> {
  const files = layer().things.read(classId, 'bulletin', bulletinId)?.files ?? [];
  const id = files.find(({ pages }) => String(pages[0]) === fileId)?.pages[page];
  return id ? openPage(classId, id) : null;
}
