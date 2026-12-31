// Shapes for the strict-typing batch 24: shared/obs-card.ts, teacher/competency-evidence.ts,
// teacher/markup.ts, shared/photo-shrink.ts, shared/data-student-cards.ts, shared/data-feedback-live.ts,
// teacher/student-page-students.ts and teacher/report-scores.ts.
// Types only; no running code reads this.

/** An error PhotoShrink throws: the refusal reason it ends as, and extra facts for the refusal. */
interface PsFail extends Error {
  reason?: string;
  extra?: Record<string, unknown>;
}

/** Raw RGBA pixels a decoder may hand back. */
interface PsPixels {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** A decoded picture the page is drawn from: a bitmap, an image or a canvas, with a way to free it. */
interface PsPicture {
  width: number;
  height: number;
  source: CanvasImageSource;
  close(): void;
}

/** A canvas a page is drawn on. */
interface PsCanvas {
  width: number;
  height: number;
  source: CanvasImageSource;
  draw(source: CanvasImageSource, matrix: number[], w: number, h: number): void;
  pixels(): ArrayLike<number>;
  toJpeg(quality: number): Promise<Blob>;
  release(): void;
}

/** The size a decode is asked to come back at. */
type PsHint = { resizeWidth?: number; resizeHeight?: number };

/** The only browser picture calls PhotoShrink makes (browserSurface, or a fake in a test). */
interface PsSurface {
  decode(blob: Blob, hint?: PsHint | null): Promise<PsPicture>;
  canvas(w: number, h: number): PsCanvas;
  fromPixels(px: PsPixels): PsPicture;
  _fvRotates?: Promise<boolean>;
  _fvQuality?: number;
}

/** What a decoder seam may hand back: a Blob (taken apart elsewhere), raw pixels, or something a canvas can draw. */
interface PsRaw extends Partial<Blob> {
  width?: number;
  height?: number;
  data?: ArrayLike<number>;
  source?: CanvasImageSource;
  close?: () => void;
}

/** An open PDF, as the openPdf seam gives it. */
interface PsPdfDoc {
  pages: number;
  page(n: number): Promise<Blob | PsRaw>;
  close?: () => void;
}

type PsDecodeHeic = (blob: Blob) => Promise<Blob | PsRaw>;
type PsOpenPdf = (blob: Blob, opts: { longSide: number }) => Promise<PsPdfDoc>;

/** Options for PhotoShrink.prepare. */
interface PsOpts {
  surface?: PsSurface | null;
  decodeHeic?: PsDecodeHeic | null;
  openPdf?: PsOpenPdf | null;
  maxPages?: number;
  onProgress?: (p: { page: number; pages: number }) => void;
}

/** A file's refusal, as the screen turns it into words. */
interface PsRefusal {
  ok: false;
  reason: string;
  [extra: string]: unknown;
}

/** A file that is taken: its kind. */
interface PsKind {
  ok: true;
  kind: string;
}

/** One header segment of a JPEG. */
interface PsSegment {
  marker: number;
  start: number;
  end: number;
}

/** What a JPEG's header says about the photo. */
interface PsExif {
  exif: boolean;
  orientation: number;
  gps: boolean;
  metadata: boolean;
}

/** One page ready to queue. */
interface PsPage {
  blob: Blob;
  thumb: Blob;
  hash: string;
  width: number;
  height: number;
  bytes: number;
  quality: number;
  sharpness: number | null;
  blurry: boolean;
  name?: string;
  page?: number;
  pages?: number;
}

/** A decoded picture and the EXIF orientation still to apply. */
interface PsLoaded {
  img: PsPicture;
  turn: number;
}

/** The answer of PhotoShrink.prepare when the file is taken. */
interface PsDone {
  ok: true;
  kind: string;
  pages: PsPage[];
}

/** A page's marks: a version and the marks on it. */
interface FlMarks {
  v?: number;
  marks: MkMark[];
}
