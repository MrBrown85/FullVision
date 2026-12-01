// Whether stored bytes are a Word document this app keeps (2026113001; docs/plans/word-files-plan.md): the
// server's own look at a file a browser uploaded, before the database marks it ready. Nothing is opened, run or
// shown; only the zip's directory and one small part are read.
//
//   - a zip: the local file signature first, and an end-of-central-directory record at the end;
//   - its central directory names [Content_Types].xml and word/document.xml;
//   - no macros: no word/vbaProject.bin (nor any vbaProject part), and [Content_Types].xml declares no
//     macro-enabled type (a .docm renamed .docx);
//   - the main part is a Word document's (wordprocessingml.document.main+xml), not a template's or another
//     Office file's;
//   - at most MAX_BYTES, and at most MAX_ENTRIES parts; [Content_Types].xml inflates to at most MAX_TYPES bytes.
// An encrypted or rights-managed Word file is an OLE file, not a zip, and is refused as not_zip.
//
// No Deno imports: DecompressionStream is in Deno and in Node.

export const MAX_BYTES = 20 * 1024 * 1024;
const MAX_ENTRIES = 10_000;
const MAX_TYPES = 1024 * 1024;

export type DocxCheck = { ok: true } | { ok: false; why: string };

const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

export type Entry = { name: string; method: number; size: number; packed: number; local: number };

/* The central directory's entries, or a reason it cannot be read. Also read by kept-file-check.ts (a Pages file). */
export function directory(b: Uint8Array): Entry[] | string {
  // The end record is 22 bytes plus a comment of up to 65,535.
  let end = -1;
  for (let at = b.length - 22; at >= Math.max(0, b.length - 22 - 65_535); at--) {
    if (u32(b, at) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) return 'no_directory';
  const count = u16(b, end + 10);
  const size = u32(b, end + 12);
  const start = u32(b, end + 16);
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) return 'zip64';
  if (count > MAX_ENTRIES || start + size > end) return 'bad_directory';
  const out: Entry[] = [];
  const names = new TextDecoder('utf-8', { fatal: false });
  let at = start;
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || u32(b, at) !== 0x02014b50) return 'bad_directory';
    const n = u16(b, at + 28);
    const extra = u16(b, at + 30);
    const comment = u16(b, at + 32);
    if (at + 46 + n > end) return 'bad_directory';
    out.push({
      name: names.decode(b.subarray(at + 46, at + 46 + n)),
      method: u16(b, at + 10),
      packed: u32(b, at + 20),
      size: u32(b, at + 24),
      local: u32(b, at + 42),
    });
    at += 46 + n + extra + comment;
  }
  return out;
}

/* One part's bytes, from its local header, inflated if it is deflated; null past `most` bytes or when damaged. */
async function part(b: Uint8Array, e: Entry, most: number): Promise<Uint8Array | null> {
  if (e.size > most || e.local + 30 > b.length || u32(b, e.local) !== 0x04034b50) return null;
  const from = e.local + 30 + u16(b, e.local + 26) + u16(b, e.local + 28);
  if (from + e.packed > b.length) return null;
  const packed = b.slice(from, from + e.packed);
  if (e.method === 0) return packed;
  if (e.method !== 8) return null;
  try {
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > most) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const out = new Uint8Array(n);
    let at = 0;
    for (const c of chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  } catch {
    return null;
  }
}

/** Whether these bytes are a Word document (.docx) with no macros. */
export async function inspectDocx(b: Uint8Array): Promise<DocxCheck> {
  if (!b.length || b.length > MAX_BYTES) return { ok: false, why: 'size' };
  if (u32(b, 0) !== 0x04034b50) return { ok: false, why: 'not_zip' };
  const entries = directory(b);
  if (typeof entries === 'string') return { ok: false, why: entries };
  const named = (n: string) => entries.find(e => e.name === n);
  const types = named('[Content_Types].xml');
  if (!types || !named('word/document.xml')) return { ok: false, why: 'not_word' };
  if (entries.some(e => /(^|\/)vbaProject\.bin$/i.test(e.name) || /(^|\/)vbaData\.xml$/i.test(e.name))) {
    return { ok: false, why: 'macros' };
  }
  const raw = await part(b, types, MAX_TYPES);
  if (!raw) return { ok: false, why: 'bad_types' };
  const text = new TextDecoder('utf-8', { fatal: false }).decode(raw);
  if (/macroEnabled/i.test(text)) return { ok: false, why: 'macros' };
  if (!/wordprocessingml\.document\.main\+xml/.test(text)) return { ok: false, why: 'not_word' };
  return { ok: true };
}
