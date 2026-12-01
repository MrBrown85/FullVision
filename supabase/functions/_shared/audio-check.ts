// What the server checks about a recording's part before it is taken (docs/plans/audio-submissions-plan.md, slice A9;
// migrations/2026120102_audio_routes.sql, student_submit.rec_part_finish).
//
// A part reaches storage through an upload link. The Storage service checks only the upload's Content-Type (the
// bucket takes eleven audio types) and its size (100 MB), never its bytes, so a file stored as audio/webm can hold
// anything. Before rec-part-finish takes a part, the function reads the stored file's first bytes (the whole file
// when it is 20 MB or less, so its sha256 can be kept too) and this decides whether they start the kind of audio
// file its type says:
//
//   WebM (audio/webm)                         an EBML header (1A 45 DF A3) whose DocType is "webm"
//   Ogg (audio/ogg)                           "OggS", stream structure version 0
//   MP4 and M4A (audio/mp4, audio/x-m4a)      a box of type "ftyp" first
//   MP3 (audio/mpeg)                          an ID3v2 tag, or an MPEG audio frame (layer I, II or III)
//   AAC (audio/aac)                           an ID3v2 tag, or an ADTS frame
//   WAV (audio/wav, audio/x-wav, audio/wave)  "RIFF", then "WAVE"
//   FLAC (audio/flac, audio/x-flac)           "fLaC"
//
// It reads the file's start; it does not decode the sound. A file that passes is one a player will start on; a
// file damaged further in can still pass, and plays badly or stops (the student hears that when they listen back).
// A video file never gets here: the page keeps only its sound (the plan: audio only, no video is stored).
//
// No Deno and no Node imports, so the tests run it under Node.

/** The types the bucket student-audio takes (2026120101), as the database's check lists them. */
export const AUDIO_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/aac',
  'audio/flac',
  'audio/x-flac',
] as const;
export type AudioType = (typeof AUDIO_TYPES)[number];

/** A part is at most 100 MB (the bucket's limit and the database's). */
export const MAX_AUDIO_BYTES = 104_857_600;
/** A part is at most 3 hours. */
export const MAX_PART_MS = 10_800_000;
/** How much of a larger file is read: its first 64 KB, enough for every header above. */
export const HEAD_BYTES = 65_536;
/** A file this size or smaller is read whole, and its sha256 kept. */
export const WHOLE_BYTES = 20_000_000;

export type AudioKind = 'webm' | 'ogg' | 'mp4' | 'mp3' | 'aac' | 'id3' | 'wav' | 'flac';

/** Which kinds each type may be. An ID3 tag starts both MP3 and AAC files. */
const KINDS: Record<AudioType, AudioKind[]> = {
  'audio/webm': ['webm'],
  'audio/ogg': ['ogg'],
  'audio/mp4': ['mp4'],
  'audio/x-m4a': ['mp4'],
  'audio/mpeg': ['mp3', 'id3'],
  'audio/wav': ['wav'],
  'audio/x-wav': ['wav'],
  'audio/wave': ['wav'],
  'audio/aac': ['aac', 'id3'],
  'audio/flac': ['flac'],
  'audio/x-flac': ['flac'],
};

export function isAudioType(v: unknown): v is AudioType {
  return typeof v === 'string' && (AUDIO_TYPES as readonly string[]).includes(v);
}

const ascii = (b: Uint8Array, at: number, text: string): boolean =>
  b.length >= at + text.length && [...text].every((ch, i) => b[at + i] === ch.charCodeAt(0));

/* The DocType element (42 82) inside an EBML header, read as text: "webm" for WebM, "matroska" for a Matroska file.
   Null when the header is not whole in the bytes read. */
function ebmlDocType(b: Uint8Array): string | null {
  const end = Math.min(b.length - 3, 64);
  for (let i = 4; i < end; i++) {
    if (b[i] !== 0x42 || b[i + 1] !== 0x82) continue;
    const size = b[i + 2];
    // A one-byte size (1xxx xxxx), as every DocType a browser writes has.
    if ((size & 0x80) === 0) return null;
    const n = size & 0x7f;
    if (n < 1 || n > 16 || i + 3 + n > b.length) return null;
    return String.fromCharCode(...b.subarray(i + 3, i + 3 + n));
  }
  return null;
}

/** Which kind of audio file the bytes start, or null when they start none of them. */
export function audioKind(b: Uint8Array): AudioKind | null {
  if (b.length < 12) return null;
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3)
    return ebmlDocType(b) === 'webm' ? 'webm' : null;
  if (ascii(b, 0, 'OggS')) return b[4] === 0 ? 'ogg' : null;
  if (ascii(b, 4, 'ftyp')) return 'mp4';
  if (ascii(b, 0, 'RIFF')) return ascii(b, 8, 'WAVE') ? 'wav' : null;
  if (ascii(b, 0, 'fLaC')) return 'flac';
  // ID3v2: "ID3", a version 2 to 4, and a size of four 7-bit bytes.
  if (ascii(b, 0, 'ID3')) return b[3] >= 2 && b[3] <= 4 && [6, 7, 8, 9].every(i => b[i] < 0x80) ? 'id3' : null;
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) {
    const layer = (b[1] >> 1) & 0x03;
    // ADTS (AAC): the sync word, MPEG-2 or MPEG-4, layer 00. MPEG audio: layer I, II or III, a bitrate that is not
    // "bad" and a sampling rate that is not reserved.
    if (layer === 0) return (b[1] & 0xf6) === 0xf0 ? 'aac' : null;
    const bitrate = b[2] >> 4;
    const rate = (b[2] >> 2) & 0x03;
    return ((b[1] >> 3) & 0x03) !== 1 && bitrate !== 0x0f && rate !== 0x03 ? 'mp3' : null;
  }
  return null;
}

export type AudioCheck = { ok: true; kind: AudioKind } | { ok: false; why: string };

/** Whether a stored file's first bytes are audio of the type it was declared (and stored) as. */
export function checkAudio(head: Uint8Array, type: unknown): AudioCheck {
  if (!isAudioType(type)) return { ok: false, why: 'type' };
  const kind = audioKind(head);
  if (!kind) return { ok: false, why: 'not_audio' };
  if (!KINDS[type].includes(kind)) return { ok: false, why: 'kind' };
  return { ok: true, kind };
}
