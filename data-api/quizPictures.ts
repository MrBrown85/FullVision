// A picture on a quiz's question: made smaller and kept on this page as it is chosen, sent after its quiz is saved, and
// shown from an address that lasts a while. What the photo says of where it was taken goes as it is made smaller.
import type { AssessmentId, ClassId, PictureId } from './ids.ts';
import { toPictureId } from './ids.ts';
import { fieldsOf, textOf } from './check.ts';
import './layer.ts';
import type { PickedFile } from './pickedFiles.ts';
import { fileFrom } from './pickedFiles.ts';
import '../shared/data-quiz-pictures.ts';
import { QuizPictures } from '../shared/data-quiz-pictures-send.ts';
import { QuizPictureShrink } from '../shared/quiz-picture-shrink.ts';

/** What the picker offers. */
export const PICTURE_FILES = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';

export interface ChosenPicture {
  /** Null when it was refused. */
  readonly id: PictureId | null;
  /** Why, in words for the teacher. */
  readonly refused: string;
}

export async function choosePicture(file: File): Promise<ChosenPicture> {
  const { ok, blob, mime, reason } = fieldsOf(await QuizPictureShrink.prepare(file));
  if (ok && blob instanceof Blob) return { id: toPictureId(QuizPictures.hold(blob, textOf(mime))), refused: '' };
  const { WORDS } = QuizPictureShrink;
  return { id: null, refused: WORDS[textOf(reason)] ?? WORDS['unreadable'] ?? '' };
}

/** One the Mac app has made smaller itself, to the same limits (`PICTURE_LIMITS`). */
export const keepPicture = (file: PickedFile): PictureId =>
  toPictureId(QuizPictures.hold(fileFrom(file), textOf(file.type)));

/** The longest side in pixels, the most bytes, and the qualities to try in turn. */
export const PICTURE_LIMITS = {
  side: QuizPictureShrink.LONG_SIDE,
  bytes: QuizPictureShrink.MAX_BYTES,
  qualities: QuizPictureShrink.QUALITY,
};

/** Why the Mac app couldn't take a picture, in words for the teacher. */
export const pictureRefused = (why: string): string => QuizPictureShrink.WORDS[why] ?? '';

/** The address to show it from. Null when it can't be read now: asked again, it may be. */
export const pictureAddress = async (
  classId: ClassId,
  assessmentId: AssessmentId | null,
  id: PictureId,
): Promise<string | null> => textOf(await QuizPictures.url(classId, id, assessmentId ?? '')) || null;

/** Its Description for Screen Readers. Null while this device hasn't read it. */
export const pictureDescription = (classId: ClassId, id: PictureId): string | null => {
  const words: unknown = QuizPictures.description(classId, id);
  return typeof words === 'string' ? words : null;
};

/** Reads the descriptions of a saved quiz's pictures. */
export async function loadDescriptions(classId: ClassId, assessmentId: AssessmentId): Promise<void> {
  await QuizPictures.read(classId, assessmentId);
}

/** Kept for the save that follows, which sends it. */
export const describePicture = (classId: ClassId, id: PictureId, words: string): void => {
  QuizPictures.describe(classId, id, words);
};
