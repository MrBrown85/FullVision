// @ts-check
/* A picture on a quiz question, made ready in the teacher's browser before it is kept (Quiz Answers Board, Stage 4,
   slice T6; docs/plans/quiz-board-build-plan.md, "T6 Picture storage"; docs/decisions/2026-12-08-quiz-pictures.md).

   JPEG, PNG, WebP and HEIC are taken. The picture is drawn again at 1600 px on its long side (never enlarged) on white
   and saved as WebP; a browser that cannot save WebP from a canvas (Safari) saves a JPEG the same way. Drawing it again
   drops the photo's location and camera details; a JPEG's bytes are also cleared of any EXIF, XMP or comment
   (PhotoShrink.stripMetadata). The quality steps down until it is 2 MB at most, or it is refused.

   HEIC: Safari reads it; Chrome and Firefox cannot, and no decoder is vendored, so there the teacher is asked to save
   it as JPEG or PNG ('heic'). The browser calls sit behind a surface (PhotoShrink.browserSurface's shape plus
   `encode`), so the rest runs under the unit tests with a fake. Builds no HTML and sends nothing. */
export const QuizPictureShrink = (() => {
  'use strict';

  const LONG_SIDE = 1600;
  const MAX_BYTES = 2097152; // the bucket's limit, quiz-pictures
  const QUALITY = [0.85, 0.75, 0.65, 0.5];
  const KINDS = { jpeg: true, png: true, webp: true, heic: true };

  /** Why a picture was refused, in the words the Quiz Creator shows. */
  const WORDS: Record<string, string> = {
    type: 'This file is not a picture. Choose a JPEG, PNG, WebP or HEIC picture.',
    heic: "This picture type can't be opened here. Save it as JPEG or PNG and try again.",
    unreadable: "This picture can't be opened. Choose another picture.",
    too_large: 'This picture is too large to keep, even made smaller. Choose a smaller picture.',
    empty: 'This file is empty. Choose another picture.',
  };

  function bytesOf(blob: Blob): Promise<Uint8Array> {
    return blob.arrayBuffer().then(b => new Uint8Array(b));
  }

  /** A decoded picture: its size, what to draw from, and how to let go of it. */
  interface ShrinkPicture {
    width: number;
    height: number;
    source: CanvasImageSource;
    close?: () => void;
  }
  /** The calls that decode a picture and save it again (the browser's, or a test's). */
  interface ShrinkSurface {
    decode(blob: Blob): Promise<ShrinkPicture>;
    encode(pic: ShrinkPicture, w: number, h: number, type: string, quality: number): Promise<Blob | null>;
  }

  /* The browser's own calls: decode a picture upright, draw it on white at a size, and save it as a type. */
  function browserSurface(): ShrinkSurface {
    return {
      decode(blob: Blob) {
        return createImageBitmap(blob, { imageOrientation: 'from-image' }).then(b => ({
          width: b.width,
          height: b.height,
          source: b,
          close: () => b.close(),
        }));
      },
      encode(pic: ShrinkPicture, w: number, h: number, type: string, quality: number) {
        const el = document.createElement('canvas');
        el.width = w;
        el.height = h;
        const ctx = el.getContext('2d');
        if (!ctx) return Promise.resolve(null);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(pic.source, 0, 0, w, h);
        return new Promise(resolve =>
          el.toBlob(
            b => {
              el.width = 0;
              el.height = 0;
              resolve(b);
            },
            type,
            quality,
          ),
        );
      },
    };
  }

  /**
   * The size it is drawn at: 1600 px on the long side, never larger than it is.
   **/
  function sizeFor(w: number, h: number) {
    const k = Math.min(1, LONG_SIDE / Math.max(w, h, 1));
    return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
  }

  /* What kind of picture a file is: its first bytes first, then its type and name (PhotoShrink's readers). */
  function kindOf(file: Blob & { name?: string }, head: Uint8Array) {
    const sniffed = PhotoShrink.sniff(head);
    if (sniffed) return sniffed;
    const c = PhotoShrink.classify(file);
    return c.ok ? c.kind : null;
  }

  /**
   * The picture ready to keep: { ok: true, blob, mime, width, height } or { ok: false, reason } (a key of WORDS).
   **/
  async function prepare(
    file: Blob & { name?: string },
    opts?: { surface?: ShrinkSurface },
  ): Promise<{ ok: true; blob: Blob; mime: string; width: number; height: number } | { ok: false; reason: string }> {
    if (!file || !file.size) return { ok: false, reason: 'empty' };
    const head = await bytesOf(file.slice(0, 64));
    const kind = kindOf(file, head);
    if (!kind || !(KINDS as Record<string, boolean>)[kind]) return { ok: false, reason: 'type' };
    const s = (opts && opts.surface) || browserSurface();
    let pic;
    try {
      pic = await s.decode(file);
    } catch (e) {
      return { ok: false, reason: kind === 'heic' ? 'heic' : 'unreadable' };
    }
    try {
      const size = sizeFor(pic.width, pic.height);
      let type = 'image/webp';
      for (const q of QUALITY) {
        let out = await s.encode(pic, size.width, size.height, type, q);
        // No WebP from this browser's canvas (it gave back a PNG, or nothing): a JPEG, the same way.
        if (!out || out.type !== type) {
          if (type === 'image/jpeg') return { ok: false, reason: 'unreadable' };
          type = 'image/jpeg';
          out = await s.encode(pic, size.width, size.height, type, q);
          if (!out || out.type !== type) return { ok: false, reason: 'unreadable' };
        }
        if (type === 'image/jpeg') {
          out = new Blob([PhotoShrink.stripMetadata(await bytesOf(out)) as BlobPart], { type });
        }
        if (out.size <= MAX_BYTES) return { ok: true, blob: out, mime: type, width: size.width, height: size.height };
      }
      return { ok: false, reason: 'too_large' };
    } finally {
      if (pic && typeof pic.close === 'function') pic.close();
    }
  }

  return { prepare, sizeFor, browserSurface, WORDS, LONG_SIDE, MAX_BYTES, QUALITY };
})();
window.QuizPictureShrink = QuizPictureShrink;
