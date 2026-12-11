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
  /** @type {Record<string, string>} */
  const WORDS = {
    type: 'This file is not a picture. Choose a JPEG, PNG, WebP or HEIC picture.',
    heic: "This picture type can't be opened here. Save it as JPEG or PNG and try again.",
    unreadable: "This picture can't be opened. Choose another picture.",
    too_large: 'This picture is too large to keep, even made smaller. Choose a smaller picture.',
    empty: 'This file is empty. Choose another picture.',
  };

  /** @param {Blob} blob @returns {Promise<Uint8Array>} */
  function bytesOf(blob) {
    return blob.arrayBuffer().then(b => new Uint8Array(b));
  }

  /* The browser's own calls: decode a picture upright, draw it on white at a size, and save it as a type. */
  function browserSurface() {
    return {
      /** @param {Blob} blob */
      decode(blob) {
        return createImageBitmap(blob, { imageOrientation: 'from-image' }).then(b => ({
          width: b.width,
          height: b.height,
          source: b,
          close: () => b.close(),
        }));
      },
      /** @param {any} pic @param {number} w @param {number} h @param {string} type @param {number} quality */
      encode(pic, w, h, type, quality) {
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

  /** The size it is drawn at: 1600 px on the long side, never larger than it is. @param {number} w @param {number} h */
  function sizeFor(w, h) {
    const k = Math.min(1, LONG_SIDE / Math.max(w, h, 1));
    return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
  }

  /* What kind of picture a file is: its first bytes first, then its type and name (PhotoShrink's readers). */
  /** @param {Blob & { name?: string }} file @param {Uint8Array} head */
  function kindOf(file, head) {
    const sniffed = PhotoShrink.sniff(head);
    if (sniffed) return sniffed;
    const c = PhotoShrink.classify(file);
    return c.ok ? c.kind : null;
  }

  /**
   * The picture ready to keep: { ok: true, blob, mime, width, height } or { ok: false, reason } (a key of WORDS).
   * @param {Blob & { name?: string }} file @param {{ surface?: any }} [opts]
   * @returns {Promise<{ ok: true, blob: Blob, mime: string, width: number, height: number } | { ok: false, reason: string }>}
   */
  async function prepare(file, opts) {
    if (!file || !file.size) return { ok: false, reason: 'empty' };
    const head = await bytesOf(file.slice(0, 64));
    const kind = kindOf(file, head);
    if (!kind || !(/** @type {Record<string, boolean>} */ (KINDS)[kind])) return { ok: false, reason: 'type' };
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
          out = new Blob([/** @type {BlobPart} */ (PhotoShrink.stripMetadata(await bytesOf(out)))], { type });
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
/** @type {any} */ (window).QuizPictureShrink = QuizPictureShrink;
