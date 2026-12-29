// The files of a bulletin: one chosen, made into pages that wait on this device until it is posted, and the pictures of
// one already posted.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { BulletinFileId, BulletinId, ClassId } from './ids.ts';
import './layer.ts';
import {
  BULLETIN_NAME_MAX,
  BULLETIN_PAGES_MAX,
  getBulletinPage,
  getBulletins,
  releaseBulletinPictures,
} from '../shared/data-bulletins.ts';
import { getBulletinWaitingPicture, releaseBulletinWaitingPictures } from '../shared/data-bulletins-queue.ts';
import { PhotoReaders } from '../shared/photo-readers.ts';
import { PhotoShrink } from '../shared/photo-shrink.ts';

export const MOST_BULLETIN_PAGES = BULLETIN_PAGES_MAX;

type BulletinFileKind = 'pdf' | 'photo';

/** One chosen and not posted yet. `key` names it to `postBulletin`. */
export interface NewBulletinFile {
  readonly key: string;
  readonly kind: BulletinFileKind;
  readonly name: string;
  readonly pages: number;
}

/** Why a file can't be used. noPdfReader, noReader: what reads it didn't load. */
export type FileRefusal =
  | 'tooManyPages'
  | 'tooLarge'
  | 'locked'
  | 'heic'
  | 'noPdfReader'
  | 'noReader'
  | 'office'
  | 'unsupported'
  | 'unreadable';

interface Held {
  readonly kind: BulletinFileKind;
  readonly title: string;
  readonly pages: { blob: Blob; thumb?: Blob }[];
  /** The Mac app's own names for them. */
  readonly appsOwn?: readonly string[];
}

const held = new Map<string, Held>();
let made = 0;

/** What students see: the file's name without its ending, and with spaces for its underscores. */
function nameOf(fileName: string, kind: Held['kind']): string {
  const name = fileName
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[_\s]+/g, ' ')
    .trim();
  return (name || (kind === 'pdf' ? 'PDF' : 'Photo')).slice(0, BULLETIN_NAME_MAX);
}

function refusalOf(answer: ReturnType<typeof fieldsOf>): FileRefusal {
  const { TOO_MANY_PAGES, PDF_TOO_LARGE, NO_DECODER, OFFICE, UNSUPPORTED } = PhotoShrink.REASONS;
  const { reason, locked, kind } = answer;
  if (reason === TOO_MANY_PAGES) return 'tooManyPages';
  if (reason === PDF_TOO_LARGE) return 'tooLarge';
  if (locked) return 'locked';
  if (reason === NO_DECODER && kind === 'heic') return 'heic';
  if (reason === NO_DECODER) return kind === 'pdf' ? 'noPdfReader' : 'noReader';
  if (reason === OFFICE) return 'office';
  return reason === UNSUPPORTED ? 'unsupported' : 'unreadable';
}

function pagesOf(answer: ReturnType<typeof fieldsOf>): Held['pages'] {
  return listOf(answer['pages'])
    .map(fieldsOf)
    .flatMap(({ blob, thumb }) => (blob instanceof Blob ? [{ blob, ...(thumb instanceof Blob && { thumb }) }] : []));
}

function hold(
  fileName: string,
  kind: BulletinFileKind,
  pages: Held['pages'],
  appsOwn: readonly string[] = [],
): NewBulletinFile {
  const name = nameOf(fileName, kind);
  made += 1;
  const key = `file-${made}`;
  held.set(key, { kind, title: name, pages, appsOwn });
  return { key, kind, name, pages: pages.length };
}

/** Makes a photo or a PDF into pages. They stay in this browser until it is posted. */
export async function makeBulletinFile(file: File): Promise<NewBulletinFile | { readonly refused: FileRefusal }> {
  const options = { openPdf: PhotoReaders.openPdf, maxPages: BULLETIN_PAGES_MAX };
  try {
    const answer = fieldsOf(await PhotoShrink.prepare(file, options));
    const pages = pagesOf(answer);
    if (answer['ok'] !== true || !pages.length) return { refused: refusalOf(answer) };
    return hold(file.name, answer['kind'] === 'pdf' ? 'pdf' : 'photo', pages);
  } catch {
    return { refused: 'unreadable' };
  }
}

/** One page the Mac app has made and keeps itself: here it is only named (scripts/teacher-pack/files.mjs). */
interface MadeBulletinPage {
  readonly picture: string;
  readonly pictureBytes: number;
  readonly thumb: string;
  readonly thumbBytes: number;
}

/** A page's file as this layer takes a picture. */
function fromApp(name: string, bytes: number): Blob {
  const { file } = fieldsOf(Reflect.get(globalThis, 'FullVisionTeacher'));
  const picture: unknown = typeof file === 'function' ? Reflect.apply(file, null, [name, bytes, 'image/jpeg']) : null;
  if (picture instanceof Blob) return picture;
  throw new Error('Only the app can hand over a page.');
}

/** Holds a photo or a PDF whose pages the Mac app has made, as `makeBulletinFile` holds one it made itself. */
export function holdBulletinFile(
  fileName: string,
  kind: BulletinFileKind,
  pages: readonly MadeBulletinPage[],
): NewBulletinFile {
  return hold(
    fileName,
    kind,
    pages.map(page => ({
      blob: fromApp(page.picture, page.pictureBytes),
      thumb: fromApp(page.thumb, page.thumbBytes),
    })),
    pages.flatMap(({ picture, thumb }) => [picture, thumb]),
  );
}

/** Those still held, for posting. */
export const heldFiles = (files: readonly NewBulletinFile[]): Held[] => files.flatMap(({ key }) => held.get(key) ?? []);

/** Lets go of files taken out, or posted. */
export const letGoOfFiles = (files: readonly NewBulletinFile[]): void => {
  for (const { key } of files) {
    for (const name of held.get(key)?.appsOwn ?? []) URL.revokeObjectURL(`fullvision-file:${name}`);
    held.delete(key);
  }
};

/** The first photo of one not sent yet, from this device. */
const waitingPhoto = async (key: string): Promise<string | null> =>
  textOf(fieldsOf(await getBulletinWaitingPicture(key))['url']) || null;

/** The address of one page's picture, from 0. Null when it can't be shown. */
export async function bulletinPicture(
  classId: ClassId,
  bulletinId: BulletinId,
  fileId: BulletinFileId,
  page: number,
): Promise<string | null> {
  const bulletin = getBulletins(classId).find(({ id }) => id === bulletinId);
  const file = bulletin?.files.find(({ id }) => id === fileId);
  if (!file || page >= (numberOf(file.page_count) ?? 1)) return null;
  if (bulletin?.waiting) return page ? null : waitingPhoto(textOf(bulletin.key));
  return textOf(fieldsOf(await getBulletinPage(classId, file, page))['url']) || null;
}

/** Lets go of every picture shown, once their page is left. */
export function letGoOfPictures(): void {
  releaseBulletinPictures();
  releaseBulletinWaitingPictures();
}
