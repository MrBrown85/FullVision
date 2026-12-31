// A picture on a quiz's question: held on this page from when it is chosen, and kept once its quiz is saved. It is a file
// of the assessment, and its title is its Description for Screen Readers.
import { fieldsOf, textOf } from '../data-api/check.ts';
import type { PickedFile } from '../data-api/pickedFiles.ts';
import { fileFrom } from '../data-api/pickedFiles.ts';
import type { FileId } from '../layer/ids.ts';
import { QuizPictureShrink } from '../shared/quiz-picture-shrink.ts';
import type { AssessmentId, ClassId, PictureId } from './ids.ts';
import { toPictureId } from './ids.ts';
import { layer } from './parts.ts';
import { keepUnsaved } from './saving.ts';

/** What the picker offers. */
export const PICTURE_FILES = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';

export interface ChosenPicture {
  /** Null when it was refused. */
  readonly id: PictureId | null;
  /** Why, in words for the teacher. */
  readonly refused: string;
}

/** The longest side in pixels, the most bytes, and the qualities to try in turn. */
export const PICTURE_LIMITS = {
  side: QuizPictureShrink.LONG_SIDE,
  bytes: QuizPictureShrink.MAX_BYTES,
  qualities: QuizPictureShrink.QUALITY,
};

/** Why the Mac app couldn't take a picture, in words for the teacher. */
export const pictureRefused = (why: string): string => QuizPictureShrink.WORDS[why] ?? '';

/** The most a Description holds. */
const LONGEST = 300;

const held = new Map<PictureId, Blob>();

/** Descriptions typed since each was last saved. */
const typed = new Map<PictureId, string>();

const addresses = new Map<PictureId, string>();

function hold(blob: Blob): PictureId {
  const id = toPictureId(crypto.randomUUID());
  held.set(id, blob);
  return id;
}

export async function choosePicture(file: File): Promise<ChosenPicture> {
  const { ok, blob, mime, reason } = fieldsOf(await QuizPictureShrink.prepare(file));
  if (ok && blob instanceof Blob) return { id: hold(new Blob([blob], { type: textOf(mime) })), refused: '' };
  const { WORDS } = QuizPictureShrink;
  return { id: null, refused: WORDS[textOf(reason)] ?? WORDS['unreadable'] ?? '' };
}

/** One the Mac app has made smaller itself, to the same limits. */
export const keepPicture = (file: PickedFile): PictureId => hold(new Blob([fileFrom(file)], { type: file.type }));

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a picture is kept as a file of the same id
const toFileId = (id: PictureId): FileId => String(id) as FileId;

const fileOf = (classId: ClassId, id: PictureId) => layer().things.read(classId, 'file', toFileId(id));

export async function pictureAddress(
  classId: ClassId,
  _assessmentId: AssessmentId | null,
  id: PictureId,
): Promise<string | null> {
  const shown = addresses.get(id);
  if (shown) return shown;
  const file = fileOf(classId, id);
  const data =
    held.get(id) ??
    (file &&
      (await layer()
        .files.open(classId, file, 'whole')
        .catch(() => null)));
  if (!data) return null;
  const address = URL.createObjectURL(data);
  addresses.set(id, address);
  return address;
}

export const pictureDescription = (classId: ClassId, id: PictureId): string | null =>
  typed.get(id) ?? fileOf(classId, id)?.title ?? null;

/** They come with the class. */
export const loadDescriptions = (_classId: ClassId, _assessmentId: AssessmentId): Promise<void> => Promise.resolve();

export const describePicture = (_classId: ClassId, id: PictureId, words: string): void =>
  void typed.set(id, words.trim().slice(0, LONGEST));

async function keep(classId: ClassId, work: AssessmentId, id: PictureId, data: Blob): Promise<void> {
  const title = typed.get(id) ?? '';
  await layer().handouts.addPicture({ classId, work }, { id: toFileId(id), title, data, type: data.type });
  held.delete(id);
  typed.delete(id);
}

/** After a quiz is saved: keeps the pictures its questions now have, with what was typed about them, and takes off those
    none has any more. One the device has no room for stays on this page, which says it isn't saved. */
export async function savePictures(classId: ClassId, work: AssessmentId, ids: readonly PictureId[]): Promise<void> {
  const { things } = layer();
  const files = things.list(classId, 'file').filter(file => file.kind === 'picture' && file.work === work);
  for (const { id } of files) if (!ids.some(each => toFileId(each) === id)) things.remove(classId, 'file', id);
  for (const id of ids) {
    const title = typed.get(id);
    const file = fileOf(classId, id);
    if (file && title !== undefined && title !== file.title) things.set(classId, 'file', file.id, { title });
    if (file) typed.delete(id);
  }
  const waiting = ids.flatMap(id => {
    const data = held.get(id);
    return data ? [{ id, data }] : [];
  });
  if (!waiting.length) return;
  const about = `pictures|${work}`;
  keepUnsaved(about, true);
  for (const { id, data } of waiting) await keep(classId, work, id, data);
  keepUnsaved(about, false);
}
