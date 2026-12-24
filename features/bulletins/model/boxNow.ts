// A class's box for a screen in another engine (the Mac's): all it says, and what each press in it does. The web draws the
// box itself (web/Composer.tsx), by the same rules (box.ts, boxes.ts).
import { letGoOfFiles } from '../../../data-api/bulletinFiles.ts';
import type { BulletinWords, LinkableWork } from '../../../data-api/bulletinPosts.ts';
import { readLinkableWork, readReturned } from '../../../data-api/bulletinPosts.ts';
import { readDeviceDay } from '../../../data-api/bulletins.ts';
import { REACTIONS } from '../../../data-api/bulletinSeen.ts';
import { noteChoice } from '../../../data-api/changes.ts';
import type { BulletinId, ClassId } from '../../../data-api/ids.ts';
import type { Box, FileInBox } from './box.ts';
import { boxShown, ended, losesWork, returnedWords } from './box.ts';
import { comingBack, post, putBack, readBox, saveEdit, setBox } from './boxes.ts';

/** One that was not posted, waiting under the box. */
interface NotPosted {
  readonly key: string;
  readonly words: string;
}

interface BoxNow {
  readonly isOpen: boolean;
  readonly isEditing: boolean;
  readonly isBusy: boolean;
  /** A chosen file is still being made into pages. */
  readonly isReading: boolean;
  readonly words: BulletinWords;
  readonly className: string;
  /** "1900 of 2000", near the most and past it. '' before. */
  readonly count: string;
  readonly isOver: boolean;
  /** Why the last thing asked was not done, or what keeps it from being posted. */
  readonly says: string;
  readonly canPost: boolean;
  readonly files: readonly FileInBox[];
  readonly hasNewPhoto: boolean;
  readonly hasLastDay: boolean;
  readonly firstLastDay: string;
  readonly work: readonly LinkableWork[];
  /** The six a student can give. */
  readonly reactions: string;
  readonly returned: readonly NotPosted[];
  /** Cancel has just emptied it, and Undo can fill it again. */
  readonly canUndo: boolean;
}

/** What Cancel emptied, until Undo is no longer offered. */
const cancelled = new Map<ClassId, Box>();

/** One that was not posted goes into an empty box first. */
export function readBoxNow(classId: ClassId): BoxNow {
  const back = comingBack(classId);
  if (back) putBack(classId, back.key, true);
  const box = readBox(classId);
  const { className, count, isOver, problem, canPost, files, hasNewPhoto, hasLastDay, firstLastDay } = boxShown(
    classId,
    box,
  );
  const today = readDeviceDay();
  return {
    isOpen: box.isOpen,
    isEditing: box.editing !== null,
    isBusy: box.isBusy,
    isReading: box.making > 0,
    words: box.words,
    className,
    count,
    isOver,
    says: box.note || problem,
    canPost,
    files,
    hasNewPhoto,
    hasLastDay,
    firstLastDay,
    work: readLinkableWork(classId),
    reactions: REACTIONS.join(' '),
    returned: readReturned(classId).map(each => ({ key: each.key, words: returnedWords(each, today) })),
    canUndo: cancelled.has(classId),
  };
}

/** Opens it, at Link Address when `hasLink`. */
export function boxOpened(classId: ClassId, hasLink: boolean): void {
  boxForgotten(classId);
  setBox(classId, box => ({
    ...box,
    isOpen: true,
    words: { ...box.words, hasLink: hasLink || box.words.hasLink },
  }));
}

/** What is typed and chosen in it. */
export const boxWrote = (classId: ClassId, words: BulletinWords): void => setBox(classId, box => ({ ...box, words }));

export function boxCancelled(classId: ClassId): void {
  boxForgotten(classId);
  const box = readBox(classId);
  if (losesWork(classId, box)) cancelled.set(classId, box);
  setBox(classId, ended);
}

/** Undo after Cancel. */
export function boxRestored(classId: ClassId): void {
  const box = cancelled.get(classId);
  cancelled.delete(classId);
  if (box) setBox(classId, () => box);
}

/** Undo is no longer offered. */
export function boxForgotten(classId: ClassId): void {
  letGoOfFiles(cancelled.get(classId)?.files ?? []);
  cancelled.delete(classId);
}

/** Takes a file out. One the bulletin already has goes at Save. */
export function fileRemoved(classId: ClassId, file: FileInBox): void {
  const { key, id } = file;
  letGoOfFiles(readBox(classId).files.filter(each => each.key === key));
  setBox(classId, box => ({
    ...box,
    note: '',
    files: box.files.filter(each => each.key !== key),
    removed: id ? [...box.removed, id] : box.removed,
  }));
}

/** An edit the server refused while another was open. */
interface EditRefused {
  readonly id: BulletinId;
  readonly why: string;
}

/** Posts what is in the box, or saves the edit. The screen reads again as it goes, and once it has an answer. */
export async function boxSent(classId: ClassId): Promise<EditRefused | null> {
  const { editing } = readBox(classId);
  const refused: EditRefused[] = [];
  const sending = editing ? saveEdit(classId, editing, (id, why) => void refused.push({ id, why })) : post(classId);
  noteChoice();
  await sending;
  noteChoice();
  return refused[0] ?? null;
}
