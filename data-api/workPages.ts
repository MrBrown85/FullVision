// A teacher's files made into pages of work, and a page turned or cut to its top. All of it stays in this browser until
// sendWork.ts sends the pages: a file's own name goes no further than the function that opens it.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import './layer.ts';
import { BLANK_BELOW, MOST_SCAN_PAGES, TOO_BIG, UNREADABLE } from './scanLimits.ts';
import { AddWorkFiles } from '../shared/add-work-files.ts';
import { PhotoReaders } from '../shared/photo-readers.ts';
import { PhotoShrink } from '../shared/photo-shrink.ts';

/** One page, made smaller, upright and without where it was taken. */
export interface WorkPage {
  readonly blob: Blob;
  /** The same, small. */
  readonly thumb: Blob;
  readonly hash: string;
  readonly width: number;
  readonly height: number;
}

function pageOf(value: unknown): readonly WorkPage[] {
  const { blob, thumb, hash, width, height } = fieldsOf(value);
  if (!(blob instanceof Blob) || !(thumb instanceof Blob)) return [];
  return [{ blob, thumb, hash: textOf(hash), width: numberOf(width) ?? 0, height: numberOf(height) ?? 0 }];
}

/** A file as pages of work. */
export interface PagesMade {
  readonly pages: readonly WorkPage[];
  /** Why it can't be used, '' when it can. */
  readonly refusal: string;
}

const none = (refusal: string): PagesMade => ({ pages: [], refusal });

export async function makePages(file: File): Promise<PagesMade> {
  try {
    const made = fieldsOf(await AddWorkFiles.prepare([file]));
    const pages = listOf(made['pages']).flatMap(pageOf);
    const refusal = textOf(made['said']) || (pages.length ? '' : UNREADABLE);
    return refusal ? none(refusal) : { pages, refusal };
  } catch {
    return none(UNREADABLE);
  }
}

/** Why the phone app, which has its own words for each, can't use a file. */
export type WhyNotMade = 'office' | 'locked' | 'no_pdf_reader' | 'too_long' | 'no_heic_reader' | 'unreadable';

function whyNot(made: ReturnType<typeof fieldsOf>): WhyNotMade {
  const { OFFICE, NO_DECODER, TOO_MANY_PAGES, PDF_TOO_LARGE } = PhotoShrink.REASONS;
  const { reason, kind, locked } = made;
  if (reason === OFFICE) return 'office';
  if (locked) return 'locked';
  // The reader comes the first time it is needed, so it may not be here without the internet.
  if (kind === 'pdf' && reason === NO_DECODER) return 'no_pdf_reader';
  if (reason === TOO_MANY_PAGES || reason === PDF_TOO_LARGE) return 'too_long';
  return kind === 'heic' && reason === NO_DECODER ? 'no_heic_reader' : 'unreadable';
}

type Prepare = (file: File, options: { readonly openPdf: typeof PhotoReaders.openPdf }) => Promise<unknown>;

/** A photo or a PDF as pages, for the phone app. `prepare`: a test's own. */
export async function pagesFrom(
  file: File,
  prepare: Prepare = PhotoShrink.prepare,
): Promise<{ readonly pages: readonly WorkPage[]; readonly why: WhyNotMade | null }> {
  try {
    const made = fieldsOf(await prepare(file, { openPdf: PhotoReaders.openPdf }));
    if (!made['ok']) return { pages: [], why: whyNot(made) };
    return { pages: listOf(made['pages']).flatMap(pageOf), why: null };
  } catch {
    return { pages: [], why: 'unreadable' };
  }
}

export interface ScanPage {
  readonly page: WorkPage;
  readonly isBlank: boolean;
}

export interface ScanRead {
  readonly pages: readonly ScanPage[];
  readonly refusal: string;
}

/** How far the reading is: the page, of how many. `blank` while it looks for blank ones. */
export type ScanProgress = (step: 'read' | 'blank', page: number, pages: number) => void;

/** Opens each page only while the scan is still wanted, so closing it ends the reading. */
const openWhile =
  (signal: AbortSignal): typeof PhotoReaders.openPdf =>
  async (blob, options) => {
    const pdf = await PhotoReaders.openPdf(blob, options);
    const page: typeof pdf.page = async n => {
      if (signal.aborted) throw new Error('Closed');
      return pdf.page(n);
    };
    return { ...pdf, page };
  };

/** A PDF of the whole pile, page by page. Null when it was closed meanwhile. */
export async function readScan(file: File, signal: AbortSignal, tell: ScanProgress): Promise<ScanRead | null> {
  const { REASONS } = PhotoShrink;
  const read: unknown = await PhotoShrink.prepare(file, {
    openPdf: openWhile(signal),
    maxPages: MOST_SCAN_PAGES,
    onProgress: ({ page, pages }: { readonly page: number; readonly pages: number }) => tell('read', page, pages),
  });
  if (signal.aborted) return null;
  const { ok, reason, pages } = fieldsOf(read);
  const made = listOf(pages).flatMap(pageOf);
  if (!ok || !made.length) {
    const isTooBig = reason === REASONS.TOO_MANY_PAGES || reason === REASONS.PDF_TOO_LARGE;
    return { pages: [], refusal: isTooBig ? TOO_BIG : textOf(AddWorkFiles.refusal(fieldsOf(read))) };
  }
  const looked: ScanPage[] = [];
  for (const page of made) {
    if (signal.aborted) return null;
    tell('blank', looked.length + 1, made.length);
    looked.push({ page, isBlank: await isBlank(page) });
  }
  return { pages: looked, refusal: '' };
}

/** A canvas of this size, drawn on and then let go: a scan's worth of full-size ones can end a tab. */
async function drawn<T>(
  [width, height]: readonly [number, number],
  draw: (on: CanvasRenderingContext2D) => void,
  take: (canvas: HTMLCanvasElement, on: CanvasRenderingContext2D) => T | Promise<T>,
): Promise<T> {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  try {
    const on = canvas.getContext('2d');
    if (!on) throw new Error('No canvas');
    draw(on);
    return await take(canvas, on);
  } finally {
    Object.assign(canvas, { width: 0, height: 0 });
  }
}

const asJpeg = (quality: number) => (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) => {
    canvas.toBlob(blob => (blob ? done(blob) : fail(new Error('No JPEG'))), 'image/jpeg', quality);
  });

/** Measured on the small picture: its JPEG takes the scanner's noise out. One that can't be measured isn't blank. */
async function isBlank({ thumb }: WorkPage): Promise<boolean> {
  try {
    const picture = await createImageBitmap(thumb);
    const { width, height } = picture;
    const change = await drawn(
      [width, height],
      on => on.drawImage(picture, 0, 0),
      (_, on) => PhotoShrink.sharpness(on.getImageData(0, 0, width, height).data, width, height),
    );
    picture.close();
    return change < BLANK_BELOW;
  } catch {
    return false;
  }
}

/** A quarter turn clockwise, or a half. Made smaller again like any photo. Null when it couldn't be. */
export async function turnPage({ blob }: WorkPage, by: 'quarter' | 'half'): Promise<WorkPage | null> {
  try {
    const picture = await createImageBitmap(blob);
    const { width, height } = picture;
    const isHalf = by === 'half';
    const turned = await drawn(
      isHalf ? [width, height] : [height, width],
      on => {
        on.translate(isHalf ? width : height, isHalf ? height : 0);
        on.rotate(isHalf ? Math.PI : Math.PI / 2);
        on.drawImage(picture, 0, 0);
      },
      asJpeg(0.92),
    );
    picture.close();
    const { pages } = fieldsOf(await PhotoShrink.prepare(new File([turned], 'page-1.jpg', { type: 'image/jpeg' })));
    return pageOf(listOf(pages)[0])[0] ?? null;
  } catch {
    return null;
  }
}

/** The top left of a page, where the name is written, sharp enough to read. Null when it couldn't be made. */
export async function topOf({ blob, width, height }: WorkPage): Promise<Blob | null> {
  try {
    const wide = Math.round(width * 0.625);
    const tall = Math.min(height, Math.round(wide / 1.8));
    const picture = await createImageBitmap(blob, Math.round(width * 0.025), 0, wide, tall, {
      resizeWidth: Math.min(640, wide),
      resizeQuality: 'high',
    });
    const top = await drawn([picture.width, picture.height], on => on.drawImage(picture, 0, 0), asJpeg(0.8));
    picture.close();
    return top;
  } catch {
    return null;
  }
}
