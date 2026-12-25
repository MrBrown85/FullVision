// A class's box on the screen, and the files chosen for it, which this browser makes into pages.
import { useSyncExternalStore } from 'react';
import { makeBulletinFile } from '../../../data-api/bulletinFiles.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Box } from '../model/box.ts';
import { fileCame, filesComing, hearBoxes, readBox } from '../model/boxes.ts';

export const useBox = (classId: ClassId): Box => useSyncExternalStore(hearBoxes, () => readBox(classId));

/** Makes each into pages, one after another: a PDF's take much memory. One that can't be used is refused, and the others stay. */
export async function addFiles(classId: ClassId, chosen: readonly File[]): Promise<void> {
  filesComing(classId, chosen.length);
  for (const file of chosen) {
    const made = await makeBulletinFile(file);
    if ('refused' in made) fileCame(classId, null, made.refused);
    else fileCame(classId, made, null);
  }
}
