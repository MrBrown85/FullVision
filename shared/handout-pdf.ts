// @ts-check
/* shared/handout-pdf.js — one PDF file from a handout's JPEG pages

   A handout's pages are JPEGs (shared/photo-shrink.js turned the teacher's
   PDF into them). A PDF can hold a JPEG as it is (/Filter /DCTDecode), so
   this writes a small PDF around the pictures: the bytes of each picture
   go in untouched, one page per picture, the page the picture's own shape
   with its long side 792 points (US Letter's long side at 72 points to the
   inch). No library, nothing sent anywhere.

   HandoutPdf.jpegInfo(bytes) → { width, height, components } or null
   HandoutPdf.build([{ bytes, width, height, components }]) → Uint8Array
*/
export type HandoutPdfPage = { bytes?: Uint8Array | null; width?: number; height?: number; components?: number };
export const HandoutPdf = (function () {
  'use strict';

  const LONG_SIDE = 792;

  /* The size of a JPEG, read from its start-of-frame marker; null when
     these bytes are not a JPEG this writer can hold as it is (1 or 3
     colour parts). */
  function jpegInfo(bytes: Uint8Array | null | undefined) {
    if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    let i = 2;
    while (i + 3 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      const m = bytes[i + 1];
      if (m === 0xff) {
        i += 1;
        continue;
      }
      // A marker with no length: a stuffed zero, restart marks, start of picture.
      if (m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xd8)) {
        i += 2;
        continue;
      }
      if (m === 0xd9 || m === 0xda) return null;
      const len = (bytes[i + 2] << 8) | bytes[i + 3];
      const isFrame = m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
      if (isFrame) {
        if (i + 9 >= bytes.length) return null;
        const height = (bytes[i + 5] << 8) | bytes[i + 6];
        const width = (bytes[i + 7] << 8) | bytes[i + 8];
        const components = bytes[i + 9];
        if (!width || !height || (components !== 1 && components !== 3)) return null;
        return { width: width, height: height, components: components };
      }
      i += 2 + len;
    }
    return null;
  }

  function ascii(text: string) {
    const out = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
    return out;
  }

  // The page's size in points: the picture's shape, its long side 792.
  function pageSize(width: number, height: number) {
    const long = Math.max(width, height);
    const w = Math.max(1, Math.round((width * LONG_SIDE) / long));
    const h = Math.max(1, Math.round((height * LONG_SIDE) / long));
    return { w: w, h: h };
  }

  function build(pages: HandoutPdfPage[]): Uint8Array {
    if (!Array.isArray(pages) || !pages.length) throw new Error('no pages');
    const chunks: Uint8Array[] = [];
    let size = 0;
    const offsets: number[] = [];
    function put(part: string | Uint8Array) {
      const b = typeof part === 'string' ? ascii(part) : part;
      chunks.push(b);
      size += b.length;
    }
    function begin(num: number) {
      offsets[num] = size;
    }
    const n = pages.length;
    // Objects: 1 catalog, 2 page tree, then for page k (from 0): 3+3k the page, 4+3k its drawing, 5+3k its picture.
    const kids = [];
    for (let k = 0; k < n; k++) kids.push(3 + 3 * k + ' 0 R');
    // Four bytes above 127 after the header tell a program this file is binary.
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    begin(1);
    put('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    begin(2);
    put('2 0 obj\n<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>\nendobj\n');
    for (let p = 0; p < n; p++) {
      const pg = pages[p];
      const info = pg && pg.bytes ? jpegInfo(pg.bytes) : null;
      const width = (pg && pg.width) || (info && info.width) || 0;
      const height = (pg && pg.height) || (info && info.height) || 0;
      const comps = (pg && pg.components) || (info && info.components) || 0;
      if (!width || !height || (comps !== 1 && comps !== 3) || !pg.bytes)
        throw new Error('page ' + (p + 1) + ' is not a JPEG');
      const sz = pageSize(width, height);
      const pageNum = 3 + 3 * p;
      const drawNum = pageNum + 1;
      const imgNum = pageNum + 2;
      const draw = 'q ' + sz.w + ' 0 0 ' + sz.h + ' 0 0 cm /Im0 Do Q';
      begin(pageNum);
      put(
        pageNum +
          ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
          sz.w +
          ' ' +
          sz.h +
          '] /Resources << /XObject << /Im0 ' +
          imgNum +
          ' 0 R >> >> /Contents ' +
          drawNum +
          ' 0 R >>\nendobj\n',
      );
      begin(drawNum);
      put(drawNum + ' 0 obj\n<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream\nendobj\n');
      begin(imgNum);
      put(
        imgNum +
          ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' +
          width +
          ' /Height ' +
          height +
          ' /ColorSpace /' +
          (comps === 1 ? 'DeviceGray' : 'DeviceRGB') +
          ' /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
          pg.bytes.length +
          ' >>\nstream\n',
      );
      put(pg.bytes);
      put('\nendstream\nendobj\n');
    }
    const total = 3 + 3 * n;
    const xref = size;
    let table = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (let o = 1; o < total; o++) table += ('0000000000' + offsets[o]).slice(-10) + ' 00000 n \n';
    put(table);
    put('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const out = new Uint8Array(size);
    let at = 0;
    chunks.forEach(function (c) {
      out.set(c, at);
      at += c.length;
    });
    return out;
  }

  return { jpegInfo: jpegInfo, build: build, LONG_SIDE: LONG_SIDE };
})();

window.HandoutPdf = HandoutPdf; // bridge until the classic files that read it import it
