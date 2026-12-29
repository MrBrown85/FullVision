// What a teacher picks to hand out, made ready: a PDF as its pages, a web page with its pictures, or a link. What a picked
// file holds stays here, by its key, so a form's own data is plain.
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import './layer.ts';
import { assessmentLinkCheck, resourceHost } from '../shared/data-resources.ts';
import { RESOURCE_MAX_PAGES } from '../shared/data-resources-state.ts';
import { HandoutFiles } from '../shared/handout-files.ts';
import { PhotoReaders } from '../shared/photo-readers.ts';
import { PhotoShrink } from '../shared/photo-shrink.ts';

type HandoutKind = 'pdf' | 'html' | 'txt' | 'epub' | 'link';

export interface Handout {
  /** Its own id once it is kept, or a key of this form's. */
  readonly key: string;
  readonly isKept: boolean;
  readonly kind: HandoutKind;
  /** What students see. */
  readonly title: string;
  /** A link's address, '' for a file. */
  readonly url: string;
  /** A link's site, '' for a file. */
  readonly site: string;
  readonly pages: number;
  /** "52 KB" */
  readonly size: string;
  /** Students don't see it until it is there. */
  readonly isUploading: boolean;
}

export interface Held {
  readonly blob: Blob;
  /** A PDF's pages, as pictures. */
  readonly pages: { blob: Blob; mime: string }[] | null;
}

const held = new Map<string, Held>();
let count = 0;
/** For one of a form's own. */
export const newKey = (): string => {
  count += 1;
  return `new-${count}`;
};

export type LinkProblem = 'empty' | 'not_web' | 'too_long';

/** A link as typed, or what is wrong with it. With no name students see the address. */
export function linkFrom(address: string, name: string): Handout | LinkProblem {
  const check = assessmentLinkCheck(address);
  if (!check.ok) return oneOf(check.reason, ['empty', 'too_long']) ?? 'not_web';
  const { url } = check;
  const named = name.replace(/\s+/g, ' ').trim();
  const title = named || url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  const file = { pages: 0, size: '', isUploading: false };
  return { key: newKey(), isKept: false, kind: 'link', title, url, site: resourceHost(url), ...file };
}

const REFUSED: Readonly<Record<string, string>> = {
  too_many_pages: 'That PDF has more than 20 pages. A PDF can have up to 20 pages.',
  pdf_too_large: 'That PDF is too large to add. Save a smaller copy, then add it.',
  no_decoder: 'The PDF reader couldn’t load. Check the connection and try again.',
  office: 'Save it as a PDF first.',
};

/** A PDF made into pages, or the sentence that says why not. */
async function pdfFrom(file: File): Promise<Handout | string> {
  const how = { openPdf: PhotoReaders.openPdf, maxPages: RESOURCE_MAX_PAGES };
  const read = fieldsOf(await PhotoShrink.prepare(file, how).catch(() => null));
  if (read['ok'] !== true) {
    if (read['locked']) return 'That PDF has a password. Save a copy without one, then add it.';
    return REFUSED[textOf(read['reason'])] ?? 'That PDF couldn’t be read. Try another copy of it.';
  }
  if (read['kind'] !== 'pdf') return 'Choose a PDF. A photo can be added to a student’s work instead.';
  const key = newKey();
  const pages = listOf(read['pages']).flatMap(page => {
    const { blob, mime } = fieldsOf(page);
    return blob instanceof Blob ? [{ blob, mime: textOf(mime) }] : [];
  });
  held.set(key, { blob: file, pages });
  const link = { url: '', site: '', size: '', isUploading: false };
  return { key, isKept: false, kind: 'pdf', title: HandoutFiles.titleOf(file.name), pages: pages.length, ...link };
}

/** A PDF whose pages the Mac app has made, held as one made here is. */
export function holdPdf(file: File, pages: readonly Blob[]): Handout {
  const key = newKey();
  held.set(key, { blob: file, pages: pages.map(blob => ({ blob, mime: 'image/jpeg' })) });
  const link = { url: '', site: '', size: '', isUploading: false };
  return { key, isKept: false, kind: 'pdf', title: HandoutFiles.titleOf(file.name), pages: pages.length, ...link };
}

export interface FilesRead {
  readonly handouts: readonly Handout[];
  /** What could not be added, and what a web page will miss. '' for nothing to say. */
  readonly words: string;
}

/** What the teacher picked, made ready. A web page takes the pictures picked with it. */
export async function readFiles(files: readonly File[]): Promise<FilesRead> {
  const read = await HandoutFiles.prepare([...files]);
  const words = [HandoutFiles.sayAbout(read)];
  const handouts: Handout[] = read.ready.map(({ kind, title, bytes, blob }) => {
    const key = newKey();
    held.set(key, { blob, pages: null });
    const size = HandoutFiles.sizeWord(bytes);
    const known = oneOf(kind, ['html', 'epub']) ?? 'txt';
    return { key, isKept: false, kind: known, title, url: '', site: '', pages: 0, size, isUploading: false };
  });
  // One after another: each PDF is drawn page by page, which takes most of a tablet's memory.
  for (const file of read.pdfs) {
    const pdf = await pdfFrom(file);
    if (typeof pdf !== 'string') handouts.push(pdf);
    else words.push(files.length > 1 ? `${file.name}: ${pdf}` : pdf);
  }
  return { handouts, words: words.filter(Boolean).join(' ') };
}

/** What a picked file holds, until it is kept with the piece. */
export const heldFile = (key: string): Held | undefined => held.get(key);
export const holdFile = (key: string, file: Held): void => void held.set(key, file);
export const letFileGo = (key: string): void => void held.delete(key);
