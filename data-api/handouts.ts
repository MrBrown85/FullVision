// The handouts and links students open from an assessment: reading a teacher's files, keeping them with the piece, and
// copying them with it. What a picked file holds stays here, by its key, so a form's own data is plain.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { keepUnsaved } from './saving.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import {
  addAssessmentHandoutFile,
  openAssessmentHandoutFile,
  openAssessmentHandoutOriginal,
  openAssessmentHandoutPage,
} from '../shared/data-handout-files.ts';
import {
  addAssessmentHandout,
  addAssessmentLink,
  assessmentLinkCheck,
  assessmentResourcesOffered,
  getAssessmentResources,
  refreshAssessmentResources,
  removeAssessmentResource,
  resourceHost,
} from '../shared/data-resources.ts';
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

interface Held {
  readonly blob: Blob;
  /** A PDF's pages, as pictures. */
  readonly pages: { blob: Blob; mime: string }[] | null;
}

const held = new Map<string, Held>();
let count = 0;
const newKey = (): string => {
  count += 1;
  return `new-${count}`;
};

// The class's handouts were read, or one has gone up. The data layer tells nothing else of it.
document.addEventListener('fv:resources-changed', noteChoice);

/** The class's Student Page is on, and the server can keep them. */
export const offersHandouts = kept(
  (classId: ClassId): boolean =>
    fieldsOf(getReturnSettings(classId))['student_page'] === true && Boolean(assessmentResourcesOffered(classId)),
);

/** Reads the class's handouts again, for a form that opens on one. */
export const lookForHandouts = (classId: ClassId): void => void refreshAssessmentResources(classId).catch(() => {});

export const readHandouts = kept((classId: ClassId, id: AssessmentId): readonly Handout[] =>
  getAssessmentResources(classId, id).map(row => ({
    key: row.id,
    isKept: true,
    kind: oneOf(row.kind, ['pdf', 'html', 'txt', 'epub']) ?? 'link',
    title: row.title,
    url: textOf(row.url),
    site: textOf(row.host),
    pages: row.pageCount,
    size: HandoutFiles.sizeWord(row.bytes),
    isUploading: row.status === 'uploading',
  })),
);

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

async function keep(classId: ClassId, id: AssessmentId, { key, kind, title, url }: Handout): Promise<boolean> {
  if (kind === 'link') return (await addAssessmentLink(classId, id, url, title)).ok;
  const file = held.get(key);
  if (!file) return false;
  const answer = await (kind === 'pdf'
    ? addAssessmentHandout(classId, id, title, file.pages ?? [], file.blob)
    : addAssessmentHandoutFile(classId, id, title, kind, file.blob));
  if (answer.ok) held.delete(key);
  return answer.ok;
}

/** Keeps what was added and takes off what was removed, once the piece is there. Answers with the names of any that
    could not be kept, as on a device with no room left. */
export async function saveHandouts(
  classId: ClassId,
  id: AssessmentId,
  was: readonly Handout[],
  now: readonly Handout[],
): Promise<readonly string[]> {
  const lost: string[] = [];
  const about = `handouts|${id}`;
  keepUnsaved(about, true); // leaving FullVision now would lose what is not kept yet
  for (const gone of was.filter(({ key }) => !now.some(one => one.key === key)))
    await removeAssessmentResource(classId, gone.key);
  for (const handout of now.filter(({ isKept }) => !isKept))
    if (!(await keep(classId, id, handout).catch(() => false))) lost.push(handout.title);
  keepUnsaved(about, false);
  return lost;
}

/** One handout's file, from this device or the server. Null when it can't be had. */
async function fileOf(classId: ClassId, { key, kind, pages }: Handout): Promise<Held | null> {
  if (kind !== 'pdf') {
    const file = await openAssessmentHandoutFile(classId, key);
    return file && { blob: file.blob, pages: null };
  }
  const drawn = await Promise.all(
    Array.from({ length: pages }, async (_, at) => {
      const page = await openAssessmentHandoutPage(classId, key, at);
      if (!page) return null;
      // oxlint-disable-next-line no-restricted-globals -- a blob: address of this page's own, which only fetch reads back
      const blob = await (await fetch(page.url)).blob();
      page.release();
      return { blob, mime: 'image/jpeg' };
    }),
  );
  const whole = await openAssessmentHandoutOriginal(classId, key);
  const found = drawn.flatMap(page => page ?? []);
  return found.length === pages ? { blob: whole?.blob ?? new Blob(), pages: found } : null;
}

/** Gives a copy the handouts and links of the piece it was made from. */
export async function copyHandouts(
  from: { readonly classId: ClassId; readonly id: AssessmentId },
  to: { readonly classId: ClassId; readonly id: AssessmentId },
): Promise<void> {
  if (!offersHandouts(to.classId)) return;
  await refreshAssessmentResources(from.classId).catch(() => {});
  for (const handout of readHandouts(from.classId, from.id)) {
    const file = handout.kind === 'link' ? null : await fileOf(from.classId, handout).catch(() => null);
    const key = newKey();
    if (file) held.set(key, file);
    await keep(to.classId, to.id, { ...handout, key, isKept: false }).catch(() => false);
  }
}
