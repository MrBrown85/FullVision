// Whether stored bytes are a file this app keeps as it is, for the teacher to download, when it cannot become
// writing (2026120106; Colin, Dec 1 2026: "Pages and .doc files are kept for you as downloads too"): the server's
// own look at a file a browser uploaded, before the database hands it in. Nothing is opened, run or shown; only
// the file's directory is read.
//
//   doc    an older Word file: an OLE compound file (D0 CF 11 E0 A1 B1 1A E1) whose directory holds a stream
//          named WordDocument, and no macros (no Macros or _VBA_PROJECT_CUR storage). A password-protected .docx
//          is an OLE file too, but holds EncryptedPackage and no WordDocument: refused.
//   pages  a Pages file: a zip (docx-check.ts's reader) holding Index/Document.iwa (Pages 5 and later) or
//          index.xml (older), and no Word document inside (a .docx renamed .pages is not one).
//   ppt, xls  an older PowerPoint or Excel file (2026121901; Colin, Dec 19 2026: "student should be able to submit
//          powerpoint files and excel docs as well. they don't need to convert to anything"): an OLE file whose
//          directory holds a PowerPoint Document stream, or a Workbook (or Book) stream, and no macro storage.
//   pptx, xlsx  a PowerPoint or Excel file: a zip with [Content_Types].xml and ppt/presentation.xml, or
//          xl/workbook.xml, and no macros (no vbaProject.bin anywhere: a .pptm or .xlsm renamed is refused).
//   key, numbers  a Keynote or Numbers file, checked as a Pages file is: Apple's own, beside Pages.
//   at most MAX_BYTES (20 MB, as a Word file); anything else is refused with a reason for the log.
//
// No Deno imports.
import { MAX_BYTES, directory } from './docx-check.ts';

export type KeptKind = 'doc' | 'pages' | 'ppt' | 'pptx' | 'xls' | 'xlsx' | 'key' | 'numbers';
export type KeptCheck = { ok: true } | { ok: false; why: string };

/** The kinds kept, and the type each is stored with (the bucket allows these). */
export const KEPT_TYPES: Record<KeptKind, string> = {
  doc: 'application/msword',
  pages: 'application/vnd.apple.pages',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  key: 'application/vnd.apple.keynote',
  numbers: 'application/vnd.apple.numbers',
};

const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const FREE = 0xffffffff;
const END = 0xfffffffe;
// Sectors of directory read at most: 4,096 entries' worth at 512 bytes a sector.
const MAX_DIR_SECTORS = 1024;

const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/* The FAT: each sector's next sector, read from the sectors the DIFAT names (the header's 109 and its chain). A
   file has at most ceil(sectors / (size / 4)) FAT sectors: a DIFAT naming more, or a DIFAT sector seen twice (a
   chain that loops), is refused before anything is allocated for it, so a crafted file can't run the function
   out of memory or time. */
function fat(b: Uint8Array, size: number): Uint32Array | string {
  const sectors = Math.floor((b.length - size) / size);
  const most = Math.ceil(sectors / (size / 4));
  const at = (s: number) => size + s * size;
  const fatSectors: number[] = [];
  const add = (s: number) => {
    fatSectors.push(s);
    return fatSectors.length <= most;
  };
  for (let i = 0; i < 109; i++) {
    const s = u32(b, 76 + i * 4);
    if (s === FREE || s === END) break;
    if (!add(s)) return 'bad_fat';
  }
  const seen = new Set<number>();
  let next = u32(b, 68);
  while (next !== END && next !== FREE) {
    if (next >= sectors || seen.has(next)) return 'bad_difat';
    seen.add(next);
    const base = at(next);
    for (let i = 0; i < size / 4 - 1; i++) {
      const s = u32(b, base + i * 4);
      if (s !== FREE && s !== END && !add(s)) return 'bad_fat';
    }
    next = u32(b, base + size - 4);
  }
  const out = new Uint32Array(fatSectors.length * (size / 4));
  for (let i = 0; i < fatSectors.length; i++) {
    const s = fatSectors[i];
    if (s >= sectors) return 'bad_fat';
    for (let j = 0; j < size / 4; j++) out[i * (size / 4) + j] = u32(b, at(s) + j * 4);
  }
  return out;
}

/* The names in an OLE file's directory, with each entry's type (1 storage, 2 stream, 5 root). */
function oleNames(b: Uint8Array): { name: string; type: number }[] | string {
  if (b.length < 512 || OLE.some((x, i) => b[i] !== x)) return 'not_ole';
  const shift = u16(b, 30);
  if (shift !== 9 && shift !== 12) return 'bad_header';
  const size = 1 << shift;
  const table = fat(b, size);
  if (typeof table === 'string') return table;
  const names: { name: string; type: number }[] = [];
  const seen = new Set<number>();
  let s = u32(b, 48);
  for (let n = 0; s !== END; n++) {
    if (n >= MAX_DIR_SECTORS || s >= table.length || seen.has(s)) return 'bad_directory';
    seen.add(s);
    const base = size + s * size;
    if (base + size > b.length) return 'bad_directory';
    for (let e = base; e < base + size; e += 128) {
      const len = u16(b, e + 64);
      const type = b[e + 66];
      if (!type || len < 2 || len > 64) continue;
      let name = '';
      for (let i = 0; i < len - 2; i += 2) name += String.fromCharCode(u16(b, e + i));
      names.push({ name, type });
    }
    s = table[s];
  }
  return names;
}

/* An older Office file with no macros, holding one of these streams. */
function ole(b: Uint8Array, streams: string[], not: string): KeptCheck {
  if (!b.length || b.length > MAX_BYTES) return { ok: false, why: 'size' };
  const names = oleNames(b);
  if (typeof names === 'string') return { ok: false, why: names };
  if (names.some(x => x.type === 1 && /^(Macros|_VBA_PROJECT_CUR|_VBA_PROJECT)$/i.test(x.name))) {
    return { ok: false, why: 'macros' };
  }
  if (!names.some(x => x.type === 2 && streams.includes(x.name))) return { ok: false, why: not };
  return { ok: true };
}

/* A zip's directory names, or why there are none. */
function zipNames(b: Uint8Array): string[] | KeptCheck {
  if (!b.length || b.length > MAX_BYTES) return { ok: false, why: 'size' };
  if (u32(b, 0) !== 0x04034b50) return { ok: false, why: 'not_zip' };
  const entries = directory(b);
  return typeof entries === 'string' ? { ok: false, why: entries } : entries.map(e => e.name);
}

/** Whether these bytes are an older Word file (.doc) with no macros. */
export function inspectDoc(b: Uint8Array): KeptCheck {
  return ole(b, ['WordDocument'], 'not_doc');
}

/* An Office file of the newer kind: a zip holding this part, and no macros. */
function office(b: Uint8Array, part: string, not: string): KeptCheck {
  const names = zipNames(b);
  if (!Array.isArray(names)) return names;
  if (!names.includes('[Content_Types].xml') || !names.includes(part)) return { ok: false, why: not };
  if (names.some(n => /(^|\/)vbaProject\.bin$/i.test(n))) return { ok: false, why: 'macros' };
  return { ok: true };
}

/** Whether these bytes are a Pages, Keynote or Numbers file: Apple's, and not an Office file inside. */
export function inspectPages(b: Uint8Array): KeptCheck {
  const names = zipNames(b);
  if (!Array.isArray(names)) return names;
  if (names.includes('word/document.xml') || names.includes('[Content_Types].xml'))
    return { ok: false, why: 'not_pages' };
  if (!['Index/Document.iwa', 'index.xml', 'index.apxl'].some(n => names.includes(n)))
    return { ok: false, why: 'not_pages' };
  return { ok: true };
}

/** The check for a kind. */
export function inspectKept(kind: KeptKind, b: Uint8Array): KeptCheck {
  switch (kind) {
    case 'doc':
      return inspectDoc(b);
    case 'ppt':
      return ole(b, ['PowerPoint Document'], 'not_ppt');
    case 'xls':
      return ole(b, ['Workbook', 'Book'], 'not_xls');
    case 'pptx':
      return office(b, 'ppt/presentation.xml', 'not_pptx');
    case 'xlsx':
      return office(b, 'xl/workbook.xml', 'not_xlsx');
    default:
      return inspectPages(b);
  }
}
