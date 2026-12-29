// The student-photos bucket, through the Storage service's own HTTP API,
// with the service key (Batch B's contract, "Storage").
//
// Six things are done with it (and, for a teacher's handout file, signDownloads
// and remove in the bucket handout-files; for a bulletin's page, the same two
// in the bucket bulletin-files), and nothing else:
//   signUpload     a link that lets one file be put at one path, once. Never
//                  with upsert: no x-upsert header is sent when it is made,
//                  so a second upload to a path that holds a file is refused.
//   signDownloads  links that let each named file be read for `seconds`.
//                  Storage's sign request takes only expiresIn and paths,
//                  and the link's GET only its token and `download`: there
//                  is no way to ask for a response that is not cacheable.
//                  Storage answers a signed GET with Expires set to the
//                  link's end and no Cache-Control from the stored file
//                  (supabase/storage, src/storage/renderer/renderer.ts:
//                  with `expires` set, only no-transform is passed on). So a
//                  copy cached from a link can live at most to the link's
//                  end, 60 seconds (E8); whether Supabase's CDN keeps one at all
//                  is a live check.
//   read           the file's bytes, stopping at `maxBytes` + 1: a larger
//                  file is never read whole, it is answered 'too_large'.
//   overwrite      a file that is already there, replaced by the bytes the
//                  check passed, typed image/jpeg, with Cache-Control
//                  "private, no-store" (Storage keeps a binary upload's
//                  cache-control header as sent; without one it stores
//                  "no-cache"). So no stored file keeps a cache header the
//                  phone chose.
//   remove         files deleted, by their exact names.
// The bucket is fixed here and is never taken from a caller. Nothing lists
// the bucket (the contract: listing it is slow and nothing needs it).
//
// Every path is checked against the bucket's layout before it is used:
//   <course>/<assessment>/<enrollment>/<submission>/<file>.jpg
//   <course>/<assessment>/<enrollment>/<submission>/<file>-thumb.jpg
// each part a lower-case id. A teacher's handout page (Handouts and Links,
// migrations/2026111170_handouts_links.sql) is
//   <course>/handouts/<resource>/<n>.jpg      n from 1 to 20
// and is taken only by signDownloads and remove: a student never uploads
// one, and nothing here reads or overwrites one. A teacher's handout file
// (a web page, a text file or an EPUB; migrations/2026111706_handout_files.sql)
// is in a second bucket, handout-files, as
//   <course>/<resource>.<html|txt|epub>
// and a PDF handout's original (migrations/2026112408_handout_pdf_original.sql) is <course>/<resource>.pdf there,
// and is taken by signDownloads and remove only, each told that bucket
// (FILE_BUCKET); in it no other shape is taken, and in student-photos no
// handout file's. A page of a file on a teacher's bulletin (Bulletins,
// migrations/2026111801_bulletins.sql) is in a third bucket, bulletin-files,
// as
//   <course>/<bulletin_file>/<n>.jpg          n from 1 to 20
// and is taken by signDownloads and remove only, each told that bucket
// (BULLETIN_BUCKET); in it no other shape is taken, and in the other two
// buckets no bulletin page's. A picture on a quiz question
// (migrations/2026120804_quiz_pictures.sql) is in quiz-pictures, as
//   <course>/<assessment>/<picture>.<webp|jpg>
// and is taken by signDownloads and remove only (QUIZ_PICTURE_BUCKET). Only the database names paths; this is a
// second look, so a path with anything else in it (a dot-dot, a slash too
// many, a query) never reaches the Storage service, from any caller.
//
// An error thrown here names the step and the status, never a path, a link
// or a key: the handler logs only an error's class.
//
// Every call has a deadline, TIMEOUT_MS unless the caller gives another
// (review L4): the request is aborted, a read's body let go, and the call
// throws a StorageError ("<step>-timeout"). Nothing waits on a Storage
// service that does not answer.
//
// No Deno imports: `fetcher` is fetch, so the tests can run it under Node.

import type { KeptKind } from './kept-file-check.ts';
export const BUCKET = 'student-photos';
/** The teachers' handout files (2026111706): private, 20 MB, text/html, text/plain, application/epub+zip (and, 2026112408, application/pdf). */
export const FILE_BUCKET = 'handout-files';

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const PATH = new RegExp(`^(${ID})/(${ID})/(${ID})/(${ID})/(${ID})(-thumb)?\\.jpg$`);

export type PathParts = {
  course: string;
  assessment: string;
  enrollment: string;
  submission: string;
  file: string;
  thumb: boolean;
};

/** A teacher's handout page: <course>/handouts/<resource>/<n>.jpg, n from 1 to 20. */
export const HANDOUT_PATH = new RegExp(`^(${ID})/handouts/(${ID})/([1-9]|1[0-9]|20)\\.jpg$`);

/** A handout page's parts, or null when it is not one. */
export function handoutPathParts(path: unknown): { course: string; resource: string; page: number } | null {
  if (typeof path !== 'string') return null;
  const m = HANDOUT_PATH.exec(path);
  return m ? { course: m[1], resource: m[2], page: Number(m[3]) } : null;
}

/** A teacher's handout file in FILE_BUCKET: <course>/<resource>.<html|txt|epub>, or a PDF handout's original, .pdf. */
export const HANDOUT_FILE_PATH = new RegExp(`^(${ID})/(${ID})\\.(html|txt|epub|pdf)$`);

/** A handout file's parts, or null when it is not one. */
export function handoutFilePathParts(path: unknown): { course: string; resource: string; kind: string } | null {
  if (typeof path !== 'string') return null;
  const m = HANDOUT_FILE_PATH.exec(path);
  return m ? { course: m[1], resource: m[2], kind: m[3] } : null;
}

/** The Word files writing came from (2026113001), and .doc and Pages files handed in as they are (2026120106):
    private, 20 MB, those three types only, closed to every role but this function's service key. */
export const ORIGINAL_BUCKET = 'work-originals';
export const ORIGINAL_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** A file kept in ORIGINAL_BUCKET: <course>/<submission>.docx, a Word file's original (2026113001), or .doc or
    .pages, a file handed in as it is (2026120106). */
export const ORIGINAL_PATH = new RegExp(`^(${ID})/(${ID})\\.(docx|doc|pages|pptx|ppt|xlsx|xls|key|numbers)$`);

/** A kept file's parts, or null when it is not one. */
export function originalPathParts(
  path: unknown,
): { course: string; submission: string; kind: 'docx' | KeptKind } | null {
  if (typeof path !== 'string') return null;
  const m = ORIGINAL_PATH.exec(path);
  return m ? { course: m[1], submission: m[2], kind: m[3] as 'docx' | KeptKind } : null;
}

/** Students' recordings (2026120101): private, 100 MB, audio types only; a teacher reads a sent part through its
    policy, a student's page only through this function. */
export const AUDIO_BUCKET = 'student-audio';

/** A recording's part in AUDIO_BUCKET: <course>/<assessment>/<enrollment>/<part>. */
export const AUDIO_PATH = new RegExp(`^(${ID})/(${ID})/(${ID})/(${ID})$`);

/** A part's file's parts, or null when it is not one. */
export function audioPathParts(
  path: unknown,
): { course: string; assessment: string; enrollment: string; part: string } | null {
  if (typeof path !== 'string') return null;
  const m = AUDIO_PATH.exec(path);
  return m ? { course: m[1], assessment: m[2], enrollment: m[3], part: m[4] } : null;
}

/** A recording's safety copy as it is recorded (2026120108): private, 256 KB a piece, application/octet-stream only (a
    type no browser renders), closed to every role but this function's service key. */
export const TAKE_BUCKET = 'student-takes';

/** A take's piece in TAKE_BUCKET: <course>/<assessment>/<enrollment>/<take>/<n>, n from 0 to 1099, no leading zero. */
export const TAKE_PATH = new RegExp(`^(${ID})/(${ID})/(${ID})/(${ID})/(0|[1-9][0-9]{0,2}|10[0-9][0-9])$`);

/** A piece's parts, or null when it is not one. */
export function takePathParts(
  path: unknown,
): { course: string; assessment: string; enrollment: string; take: string; seq: number } | null {
  if (typeof path !== 'string') return null;
  const m = TAKE_PATH.exec(path);
  return m ? { course: m[1], assessment: m[2], enrollment: m[3], take: m[4], seq: Number(m[5]) } : null;
}

/** The pages of the files on teachers' bulletins (2026111801): private, 2 MB a page, image/jpeg only. */
export const BULLETIN_BUCKET = 'bulletin-files';

/** A bulletin file's page in BULLETIN_BUCKET: <course>/<bulletin_file>/<n>.jpg, n from 1 to 20, no leading zero. */
export const BULLETIN_PATH = new RegExp(`^(${ID})/(${ID})/([1-9]|1[0-9]|20)\\.jpg$`);

/** A bulletin page's parts, or null when it is not one. */
export function bulletinPathParts(path: unknown): { course: string; file: string; page: number } | null {
  if (typeof path !== 'string') return null;
  const m = BULLETIN_PATH.exec(path);
  return m ? { course: m[1], file: m[2], page: Number(m[3]) } : null;
}

/** The pictures on quiz questions (2026120804): private, 2 MB, image/webp and image/jpeg only. */
export const QUIZ_PICTURE_BUCKET = 'quiz-pictures';

/** A picture on a quiz question in QUIZ_PICTURE_BUCKET: <course>/<assessment>/<picture>.webp, or .jpg for a JPEG. */
export const QUIZ_PICTURE_PATH = new RegExp(`^(${ID})/(${ID})/(${ID})\\.(webp|jpg)$`);

/** A quiz picture's parts (its type from the extension), or null when it is not one. */
export function quizPicturePathParts(
  path: unknown,
): { course: string; assessment: string; picture: string; mime: 'image/webp' | 'image/jpeg' } | null {
  if (typeof path !== 'string') return null;
  const m = QUIZ_PICTURE_PATH.exec(path);
  return m
    ? { course: m[1], assessment: m[2], picture: m[3], mime: m[4] === 'webp' ? 'image/webp' : 'image/jpeg' }
    : null;
}

/** The new database's one bucket (work-store.ts): <class>/<file>, or <class>/<file>-small. */
export const WORK_BUCKET = 'work';
const WORK_PATH = new RegExp(`^${ID}/${ID}(-small)?$`);
export const isWorkPath = (path: unknown): boolean => typeof path === 'string' && WORK_PATH.test(path);

/** A path's parts, or null when it is not one of the bucket's two shapes. */
export function pathParts(path: unknown): PathParts | null {
  if (typeof path !== 'string') return null;
  const m = PATH.exec(path);
  if (!m) return null;
  return { course: m[1], assessment: m[2], enrollment: m[3], submission: m[4], file: m[5], thumb: !!m[6] };
}

// Bytes backed by a plain ArrayBuffer (never a SharedArrayBuffer), as fetch's body and Web Crypto take them.
export type Read = { bytes: Uint8Array<ArrayBuffer> } | 'missing' | 'too_large';

export type Store = {
  // bucket: ORIGINAL_BUCKET for a Word file's original, AUDIO_BUCKET for a recording's part; left out, student-photos.
  signUpload: (path: string, bucket?: string) => Promise<string>;
  // bucket: FILE_BUCKET for a handout file, BULLETIN_BUCKET for a bulletin page, QUIZ_PICTURE_BUCKET for a quiz
  // picture; left out, student-photos.
  signDownloads: (paths: string[], seconds: number, bucket?: string) => Promise<Record<string, string>>;
  // head: only the file's first maxBytes (a Range request), never 'too_large' (a recording's part, 2026120101).
  read: (path: string, maxBytes: number, bucket?: string, head?: boolean) => Promise<Read>;
  // bucket: WORK_BUCKET, or left out.
  overwrite: (path: string, bytes: Uint8Array<ArrayBuffer>, bucket?: string) => Promise<void>;
  remove: (paths: string[], bucket?: string) => Promise<void>;
};

class StorageError extends Error {
  constructor(step: string, status: number) {
    super(`storage ${step} ${status}`);
    this.name = 'StorageError';
  }
}

function checked(path: string): string {
  if (!PATH.test(path)) throw new StorageError('path', 0);
  return path;
}

// A path signDownloads and remove take: in student-photos a student's page or thumbnail, or a
// teacher's handout page; in handout-files a handout file; in bulletin-files a bulletin page; in
// work-originals a Word file's original; in student-audio a recording's part; in student-takes a take's piece; in
// quiz-pictures a picture on a quiz question; and nothing else. Any other bucket: none.
function checkedOrHandout(path: string, bucket: string): string {
  if (bucket === FILE_BUCKET) {
    if (!HANDOUT_FILE_PATH.test(path)) throw new StorageError('path', 0);
  } else if (bucket === ORIGINAL_BUCKET) {
    if (!ORIGINAL_PATH.test(path)) throw new StorageError('path', 0);
  } else if (bucket === AUDIO_BUCKET) {
    if (!AUDIO_PATH.test(path)) throw new StorageError('path', 0);
  } else if (bucket === TAKE_BUCKET) {
    if (!TAKE_PATH.test(path)) throw new StorageError('path', 0);
  } else if (bucket === BULLETIN_BUCKET) {
    if (!BULLETIN_PATH.test(path)) throw new StorageError('path', 0);
  } else if (bucket === QUIZ_PICTURE_BUCKET) {
    if (!QUIZ_PICTURE_PATH.test(path)) throw new StorageError('path', 0);
  } else if (bucket === WORK_BUCKET) {
    if (!WORK_PATH.test(path)) throw new StorageError('path', 0);
  } else if (bucket !== BUCKET || (!PATH.test(path) && !HANDOUT_PATH.test(path))) {
    throw new StorageError('path', 0);
  }
  return path;
}

/** How long one call to the Storage service may take. */
export const TIMEOUT_MS = 10_000;

/* Runs one call with its own deadline. The call is given the signal (for
   fetch, and to let a body go); whatever it is doing when the deadline
   comes, the answer is a StorageError, never what it had so far. */
function deadline<T>(step: string, ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const signal = AbortSignal.timeout(ms);
  const late = () => new StorageError(step + '-timeout', 0);
  let off = () => {};
  const timedOut = new Promise<never>((_, reject) => {
    const on = () => reject(late());
    signal.addEventListener('abort', on, { once: true });
    off = () => signal.removeEventListener('abort', on);
  });
  const done = run(signal).catch(e => {
    throw signal.aborted ? late() : e;
  });
  return Promise.race([done, timedOut]).finally(off);
}

async function drop(res: Response): Promise<void> {
  try {
    if (res.body) await res.body.cancel();
  } catch {
    /* nothing to release */
  }
}

export function storageRest(
  fetcher: typeof fetch,
  supabaseUrl: string,
  serviceKey: string,
  opts: { timeoutMs?: number } = {},
): Store {
  const ms = opts.timeoutMs || TIMEOUT_MS;
  const api = supabaseUrl.replace(/\/+$/, '') + '/storage/v1';
  const auth = { Authorization: 'Bearer ' + serviceKey, apikey: serviceKey };
  // Every part of a path is an id, a slash or ".jpg"; nothing to encode. Checked again here.
  const object = (path: string, bucket = BUCKET) =>
    [ORIGINAL_BUCKET, AUDIO_BUCKET, TAKE_BUCKET, WORK_BUCKET].includes(bucket)
      ? `${bucket}/${checkedOrHandout(path, bucket)}`
      : `${BUCKET}/${checked(path)}`;

  async function json(res: Response, step: string): Promise<unknown> {
    if (!res.ok) {
      await drop(res);
      throw new StorageError(step, res.status);
    }
    return res.json();
  }

  // A link the Storage service gives as "/object/...?token=…", made absolute.
  function absolute(link: unknown, step: string): string {
    if (typeof link !== 'string' || !link.startsWith('/object/')) throw new StorageError(step, 0);
    return api + link;
  }

  return {
    async signUpload(path, bucket = BUCKET) {
      const url = `${api}/object/upload/sign/${object(path, bucket)}`;
      return deadline('sign-upload', ms, async signal => {
        const res = await fetcher(url, {
          method: 'POST',
          headers: { ...auth, 'Content-Type': 'application/json' },
          body: '{}',
          signal,
        });
        const said = (await json(res, 'sign-upload')) as { url?: unknown };
        return absolute(said && said.url, 'sign-upload');
      });
    },

    async signDownloads(paths, seconds, bucket = BUCKET) {
      if (!paths.length) return {};
      paths.forEach(p => checkedOrHandout(p, bucket));
      const said = await deadline('sign-download', ms, async signal => {
        const res = await fetcher(`${api}/object/sign/${bucket}`, {
          method: 'POST',
          headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiresIn: seconds, paths }),
          signal,
        });
        return json(res, 'sign-download');
      });
      if (!Array.isArray(said)) throw new StorageError('sign-download', 0);
      const out: Record<string, string> = {};
      for (const item of said as { path?: unknown; signedURL?: unknown; error?: unknown }[]) {
        if (!item || typeof item.path !== 'string' || item.error) continue;
        if (paths.includes(item.path)) out[item.path] = absolute(item.signedURL, 'sign-download');
      }
      // Every path asked for has its link, or none is given.
      if (paths.some(p => !out[p])) throw new StorageError('sign-download', 0);
      return out;
    },

    async read(path, maxBytes, bucket = BUCKET, head = false) {
      const url = `${api}/object/authenticated/${object(path, bucket)}`;
      return deadline('read', ms, async (signal): Promise<Read> => {
        const headers = head ? { ...auth, Range: `bytes=0-${maxBytes - 1}` } : auth;
        const res = await fetcher(url, { method: 'GET', headers, signal });
        // The Storage service answers a file that is not there with 404, or with 400 and a body saying 404.
        if (res.status === 404) {
          await drop(res);
          return 'missing';
        }
        // Any other 400 (a wrong or rotated key answers 400 too) is an error, never "missing" (send routes
        // review 2, N2): a phone told its pages are missing would retake them while nothing was wrong with them.
        if (res.status === 400) {
          const said = (await res.json().catch(() => null)) as { statusCode?: unknown } | null;
          if (said && String(said.statusCode) === '404') return 'missing';
          throw new StorageError('read', 400);
        }
        if (!res.ok || !res.body) {
          await drop(res);
          throw new StorageError('read', res.status);
        }
        const told = Number(res.headers.get('content-length'));
        if (!head && Number.isFinite(told) && told > maxBytes) {
          await drop(res);
          return 'too_large';
        }
        const reader = res.body.getReader();
        // At the deadline the body is let go; the deadline's error is the answer, never what was read so far.
        signal.addEventListener('abort', () => reader.cancel().catch(() => {}), { once: true });
        const parts: Uint8Array[] = [];
        let size = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > maxBytes && head) {
            // A server that ignored the Range: the start is enough.
            await reader.cancel();
            parts.push(value.subarray(0, value.length - (size - maxBytes)));
            size = maxBytes;
            break;
          }
          if (size > maxBytes) {
            await reader.cancel();
            return 'too_large';
          }
          parts.push(value);
        }
        const bytes = new Uint8Array(size);
        let at = 0;
        for (const p of parts) {
          bytes.set(p, at);
          at += p.length;
        }
        return { bytes };
      });
    },

    async overwrite(path, bytes, bucket = BUCKET) {
      const url = `${api}/object/${object(path, bucket)}`;
      await deadline('overwrite', ms, async signal => {
        const res = await fetcher(url, {
          method: 'PUT',
          headers: { ...auth, 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'Cache-Control': 'private, no-store' },
          body: bytes,
          signal,
        });
        await json(res, 'overwrite');
      });
    },

    async remove(paths, bucket = BUCKET) {
      if (!paths.length) return;
      paths.forEach(p => checkedOrHandout(p, bucket));
      await deadline('remove', ms, async signal => {
        const res = await fetcher(`${api}/object/${bucket}`, {
          method: 'DELETE',
          headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefixes: paths }),
          signal,
        });
        await json(res, 'remove');
      });
    },
  };
}
