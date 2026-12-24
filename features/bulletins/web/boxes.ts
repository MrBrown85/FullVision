// Each class's box, kept while FullVision is open, so another page or class leaves it as it was, and one on its way with
// its files ends in its own class whatever is on screen.
import { useSyncExternalStore } from 'react';
import { letGoOfFiles, makeBulletinFile } from '../../../data-api/bulletinFiles.ts';
import { changeBulletin, keepBulletinWords, postBulletin, readReturned } from '../../../data-api/bulletinPosts.ts';
import type { BulletinId, ClassId } from '../../../data-api/ids.ts';
import { keepUnsaved } from '../../../data-api/saving.ts';
import type { Box } from '../model/box.ts';
import { ended, firstBox, fits, isBlank, wordsToKeep } from '../model/box.ts';
import { refusedFile, TOO_MANY_IN_ALL } from '../model/refusals.ts';

const boxes = new Map<ClassId, Box>();
const listeners = new Set<() => void>();

export function readBox(classId: ClassId): Box {
  const box = boxes.get(classId) ?? firstBox(classId);
  boxes.set(classId, box);
  return box;
}

export function setBox(classId: ClassId, change: (box: Box) => Box): void {
  const box = change(readBox(classId));
  boxes.set(classId, box);
  keepBulletinWords(classId, wordsToKeep(box));
  keepUnsaved(
    'bulletin',
    [...boxes.values()].some(each => !isBlank(each)),
  );
  for (const listener of listeners) listener();
}

const hear = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useBox = (classId: ClassId): Box => useSyncExternalStore(hear, () => readBox(classId));

/** Makes each into pages, one after another: a PDF's take much memory. One that can't be used is refused, and the others stay. */
export async function addFiles(classId: ClassId, chosen: readonly File[]): Promise<void> {
  setBox(classId, box => ({ ...box, making: box.making + chosen.length, note: '' }));
  for (const file of chosen) {
    const made = await makeBulletinFile(file);
    setBox(classId, box => {
      if (!box.making) return box; // cancelled since
      const next = { ...box, making: box.making - 1 };
      if ('refused' in made) return { ...next, note: refusedFile(made.refused) };
      if (fits(classId, box, made.pages)) return { ...next, files: [...box.files, made] };
      letGoOfFiles([made]);
      return { ...next, note: TOO_MANY_IN_ALL };
    });
  }
}

/** Posts a new one. Of words alone the box is empty at once: one refused comes back by itself (`readReturned`). With a
    file it waits, and keeps everything if it fails. */
export async function post(classId: ClassId): Promise<void> {
  const box = readBox(classId);
  const hasFiles = box.files.length > 0;
  setBox(classId, now => (hasFiles ? { ...now, isBusy: true, note: '' } : ended(now)));
  const { isDone, why } = await postBulletin(classId, box.words, box.files);
  if (hasFiles) {
    if (isDone) letGoOfFiles(box.files);
    setBox(classId, now => (isDone ? ended(now) : { ...now, isBusy: false, note: why }));
  } else if (!isDone && why && isBlank(readBox(classId)) && !readReturned(classId).length)
    setBox(classId, () => ({ ...box, note: why }));
}

/** Saves an edit. Of words alone the box shuts at once, with or without the internet; if the server says no, the edit is
    back in it with why, or `onRefused` says so when another edit is in the way. */
export async function saveEdit(
  classId: ClassId,
  id: BulletinId,
  onRefused: (id: BulletinId, why: string) => void,
): Promise<void> {
  const box = readBox(classId);
  const hasFiles = box.files.length + box.removed.length > 0;
  setBox(classId, now => (hasFiles ? { ...now, isBusy: true, note: '' } : ended(now)));
  const answer = await changeBulletin(classId, id, box.words, { add: box.files, remove: box.removed });
  const { isDone, why: note, left } = answer;
  if (hasFiles) {
    letGoOfFiles(box.files.filter(file => !left.add.includes(file)));
    const kept = { isBusy: false, note, files: left.add, removed: left.remove };
    setBox(classId, now => (isDone ? ended(now) : { ...now, ...kept }));
    return;
  }
  if (isDone) return;
  const now = readBox(classId);
  if (now.editing) onRefused(id, note);
  else setBox(classId, () => ({ ...box, note, aside: isBlank(now) ? null : now }));
}
