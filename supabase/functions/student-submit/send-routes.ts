// The routes a student's phone sends work through (docs/plans/student-page-
// build-plan.md 1.7, 1.8, slice S5, plan id S5-F4), and the teacher's
// `sweep`. The database side is Batch B (migrations/2026111101,
// 2026111102 and 2026111104; its contract is migrations/local-test/
// batch-b-contract.md on the batch-b branches). Not applied when this was
// written: until it is, each of these routes answers a plain server error
// and every other route carries on.
//
//   {route: 'work', session, enrollment_id}
//        -> student_submit.work. What the page shows about sending.
//   {route: 'send-start' | 'replace', session, enrollment_id, assessment_id,
//    request_id, pages, note?, followed_plan?}
//        -> student_submit.send_start | student_submit.replace; then one
//           upload link for each path the database named, and the worker.
//   {route: 'send-finish', session, enrollment_id, submission_id,
//    files: [file_id, …]}
//        -> student_submit.send_paths (read-only: this student's own
//           unfinished send's paths), every file read and checked, then
//           student_submit.send_finish; then the worker.
//   {route: 'unsend', session, enrollment_id, assessment_id}
//        -> student_submit.unsend; then the worker.
//   {route: 'file-links', session, enrollment_id, assessment_id}
//        -> student_submit.file_links; then a 60-second link for each path
//           it named.
//   {route: 'sweep', access_token}
//        -> a signed-in teacher only: Auth says whose the token is, and that
//           id must have a row in public.teacher that is not deleted. Then
//           student_submit.removal_batch, the files deleted,
//           student_submit.removal_done: the worker, and nothing else.
//   {route: 'scheduled-sweep', secret}
//        -> the database's own timer (pg_cron through pg_net,
//           migrations/2026111140_photo_lifecycle.sql, section 6) only: the
//           secret must be PHOTO_SWEEP_SECRET exactly. Then the worker, for
//           up to 40 seconds, after the answer where the runtime allows it.
//           Nothing else in the body is read.
//
// The rules every route keeps:
//   - The session is checked as `page` checks it, before anything else: a
//     session token and an enrollment id of the right shape, and then the
//     database's own check, which every one of these functions makes first.
//     Who the student is comes only from that check. Nothing the phone says
//     about a class, a teacher, a path, a file it does not own or a link is
//     read: a field the route does not name is never looked at.
//   - Each route names its statements here and nowhere else, built from the
//     checked request. Every value goes as a parameter, never into the text.
//   - A path given to the Storage service comes from the database's answer
//     in this same request (the contract, 3, 4 and 7), and only after its
//     parts are checked to be this student's: the bucket's layout, this
//     enrollment, this assessment, and, for a send, this send and this file.
//   - A reply is copied field by field, as card-routes.ts does. A refusal is
//     its code, with the one extra field the contract gives that code.
//   - Every request the database would raise 22023 for is refused here
//     first, as bad_request: 22023 is a bug in this function (the contract,
//     9), so it is answered as a plain server error if it ever comes.
//   - A log line holds the route, the outcome, the time, and counts. Never a
//     session token, a sign-in token, an id, a path, a link, a hash or a
//     byte of a file.
//
// Kept free of Deno and database imports, as handler.ts is.
import { inspectJpeg, sha256Hex, type JpegOk } from '../_shared/jpeg-check.ts';
import {
  AUDIO_BUCKET,
  BUCKET,
  BULLETIN_BUCKET,
  FILE_BUCKET,
  ORIGINAL_BUCKET,
  QUIZ_PICTURE_BUCKET,
  TAKE_BUCKET,
  WORK_BUCKET,
  audioPathParts,
  bulletinPathParts,
  isWorkPath,
  originalPathParts,
  handoutFilePathParts,
  handoutPathParts,
  pathParts,
  quizPicturePathParts,
  takePathParts,
  type Store,
} from '../_shared/storage-rest.ts';
import { tokenShape } from '../_shared/teacher-auth.ts';

type Json = Record<string, unknown>;
type Param = string | null;

export type SendOptions = {
  db: { call: (sql: string, params: Param[]) => Promise<unknown> };
  // The removal worker to share with Batch C's revision routes (revision-routes.ts), so one runs at a time in
  // this instance; absent, these routes make their own.
  removal?: Removal | null;
  // Today's database and buckets, once the page is on the new one (_shared/which-data.ts): what is deleted there is taken
  // out of storage too.
  before?: { db: SendOptions['db']; store: Store | null } | null;
  // The student-photos bucket with the service key, or null when it is not set up: then every route that
  // needs it answers a server error and asks the database nothing.
  store: Store | null;
  // Who a teacher's sign-in token belongs to (Supabase Auth), for sweep. Null: sweep answers a server error.
  whoIs: ((token: string) => Promise<string | null>) | null;
  log: (entry: Record<string, unknown>) => void;
  now: () => number;
  // Runs the removal worker after the answer is sent, where the runtime allows it (EdgeRuntime.waitUntil).
  // Absent: the worker runs before the answer, as it must then to run at all.
  defer?: ((work: Promise<void>) => void) | null;
  // PHOTO_SWEEP_SECRET as sweepSecret() gives it: 64 lower-case hex characters, or null. Null: scheduled-sweep
  // answers a server error and runs nothing.
  sweepSecret?: string | null;
};

/** PHOTO_SWEEP_SECRET, only when it is exactly 64 lower-case hex characters (what the database's timer checks
    its own copy is); anything else is no secret. */
export function sweepSecret(value: unknown): string | null {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value) ? value : null;
}

/** Whether two secrets of the same length are the same, in time that does not depend on where they differ. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type SendAnswer = { status: number; body: Json };

/** The routes this file serves. handler.ts sends a request here when its route is one of them. */
export const SEND_ROUTES: Record<string, true> = {
  work: true,
  'send-start': true,
  replace: true,
  'send-finish': true,
  unsend: true,
  'file-links': true,
  sweep: true,
  'scheduled-sweep': true,
};

// ── The limits (the contract, "Storage" and "What the edge function must do", 1) ──
/** A page or a thumbnail the function reads may be no larger than this. */
export const MAX_FILE_BYTES = 2_000_000;
/** A page is 1 to 4,096 pixels each way. The database allows 20,000; the phone makes pages of at most 2,000
    (shared/photo-shrink.ts). Stricter here (review L1): a page of a few hundred bytes can say 20,000 x 20,000,
    and a browser opening it full size would have 400 million pixels to decode. */
export const MAX_PAGE_SIDE = 4_096;
/** A thumbnail is no larger than the phone is told to make it: 400 px on its long side (shared/photo-shrink.ts). */
export const MAX_THUMB_SIDE = 400;
/** A download link lives 60 seconds (E8): Cloudflare served a deleted photo until its link's end (live check 3). */
export const LINK_SECONDS = 60;
/** A submission holds 1 to 30 pages. */
const MAX_PAGES = 30;
// What the database allows in p_pages (_work_check_pages).
const MAX_SIDE_SAID = 20_000;
const MAX_BYTES_SAID = 2_097_152;
// The removal worker: items asked for at a time, and how long it may run after a phone's route and for sweep.
const BATCH = 200;
const WORKER_AFTER_ROUTE = { ms: 2_000, rounds: 2 };
const WORKER_SWEEP = { ms: 10_000, rounds: 10 };
// The database's timer (every ten minutes, when a file is due): long enough for a class's photos at the end of
// the year (40 rounds of 200 is 8,000 files a run).
const WORKER_SCHEDULED = { ms: 40_000, rounds: 40 };
// How many Storage requests run at once.
const AT_ONCE = 4;

// ── The statements ──────────────────────────────────────────────────────────
// The caller's hashed address is last where the function takes one (unused by Batch B, as by page).
export const SQL = {
  work: 'select student_submit.work($1::text, $2::uuid, $3::text) as r',
  sendStart:
    'select student_submit.send_start($1::text, $2::uuid, $3::uuid, $4::text::jsonb, $5::text, $6::text, $7::uuid, $8::text) as r',
  replace:
    'select student_submit.replace($1::text, $2::uuid, $3::uuid, $4::text::jsonb, $5::text, $6::text, $7::uuid, $8::text) as r',
  // PR 1095, section 4: read-only, the paths of this student's own unfinished send, by its id.
  sendPaths: 'select student_submit.send_paths($1::text, $2::uuid, $3::uuid, $4::text) as r',
  sendFinish: 'select student_submit.send_finish($1::text, $2::uuid, $3::uuid, $4::text::jsonb, $5::text) as r',
  unsend: 'select student_submit.unsend($1::text, $2::uuid, $3::uuid, $4::text) as r',
  fileLinks: 'select student_submit.file_links($1::text, $2::uuid, $3::uuid, $4::text) as r',
  removalBatch: 'select student_submit.removal_batch($1::int) as r',
  removalDone: 'select student_submit.removal_done($1::bigint[]) as r',
  // sweep and the teacher's Word file routes: whether a signed-in user is a teacher (a row in public.teacher, not
  // deleted). Through student_submit.is_teacher (2026121003): the login may not read public.teacher itself, and its
  // row security would hide every row from it.
  isTeacher: 'select student_submit.is_teacher($1::uuid) as r',
};

// ── What each route passes on ───────────────────────────────────────────────
// Any other refusal is answered not_found, as card-routes.ts does.
export const SESSION_ERRORS = ['signed_out', 'not_found', 'card_stopped', 'card_expired', 'closed'];
export const CHANGE_ERRORS = [...SESSION_ERRORS, 'card_locked'];
const ERRORS = {
  work: SESSION_ERRORS,
  'send-start': [
    ...CHANGE_ERRORS,
    'send_off',
    'not_taking_work',
    'expired',
    'work_closed',
    'already_sent',
    // PR 1095, ruling 107: a send onto the teacher's pages asks these at the start.
    'grading_started',
    'too_many_pages',
    'too_many',
    'class_full',
    // 2026120205: a kind of work the piece does not take (a photo with Photos off, a PDF's page with Files off, a
    // page from a Word file with Text Editor off).
    'kind_off',
  ],
  replace: [
    ...CHANGE_ERRORS,
    'send_off',
    'not_taking_work',
    'expired',
    'work_closed',
    'nothing_sent',
    'cannot_change',
    'grading_started',
    'too_many_pages',
    'too_many',
    'class_full',
    'kind_off',
  ],
  'send-finish': [
    ...CHANGE_ERRORS,
    'expired',
    'send_off',
    'not_taking_work',
    'work_closed',
    'missing_pages',
    'bad_file',
    'already_sent',
    'grading_started',
    'too_many_pages',
    // E6: twenty finishes an hour for a card (send_paths counts them).
    'too_many',
  ],
  unsend: [...CHANGE_ERRORS, 'cannot_change', 'send_off', 'not_taking_work', 'work_closed', 'grading_started'],
  'file-links': SESSION_ERRORS,
} as const;

// ── Reading a request ───────────────────────────────────────────────────────
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isObject(v: unknown): v is Json {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const uuid = (v: unknown): string | null => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null);
export const whole = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= lo && v <= hi;

/* The device's session token, as card-routes.ts reads it for page: a
   string of at most 128 characters. Null when absent or of the wrong shape:
   every route here needs one. The database decides whether it is live. */
export function session(body: Json): string | null {
  const v = body.session;
  return typeof v === 'string' && v.length > 0 && v.length <= 128 ? v : null;
}

/* Where a page came from, when the phone says (2026120205): a photo (held to Photos), a page of a PDF chosen on
   its own (Files), or a page made inside the Word-file flow (Text Editor, as the writing it comes with). The
   database holds a send to the kinds its piece takes (student_submit._kind_off). */
export const PAGE_FROM = ['photo', 'pdf', 'word'];

/* p_pages, as the database checks it: 1 to 30 objects, each with any of
   width and height (whole, 1 to 20,000) and bytes and thumb_bytes (whole, 1
   to 2,097,152), and `from` (one of PAGE_FROM). Only those five are copied:
   nothing else in a page reaches the database. Null when anything is wrong. */
export function pages(v: unknown): Json[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_PAGES) return null;
  const out: Json[] = [];
  for (const p of v) {
    if (!isObject(p)) return null;
    const page: Json = {};
    for (const [key, most] of [
      ['width', MAX_SIDE_SAID],
      ['height', MAX_SIDE_SAID],
      ['bytes', MAX_BYTES_SAID],
      ['thumb_bytes', MAX_BYTES_SAID],
    ] as const) {
      const n = p[key];
      if (n == null) continue;
      if (!whole(n, 1, most)) return null;
      page[key] = n;
    }
    if (p.from != null) {
      if (typeof p.from !== 'string' || !PAGE_FROM.includes(p.from)) return null;
      page.from = p.from;
    }
    out.push(page);
  }
  return out;
}

/* The student's note: null, or text of at most 1,000 characters as
   Postgres counts them, with no NUL (which Postgres text cannot hold).
   Undefined when it is wrong. */
export function note(v: unknown): string | null | undefined {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || v.includes('\u0000') || [...v].length > 1000) return undefined;
  return v;
}

function plan(v: unknown): string | null | undefined {
  if (v == null || v === '') return null;
  return v === 'yes' || v === 'partly' || v === 'no' ? v : undefined;
}

type Start = { session: string; enrollment: string; assessment: string; request: string; params: Param[] };

/* A start (send-start, replace): the parameters before the hashed
   address, or null. */
function readStart(body: Json): Start | null {
  const s = session(body);
  const e = uuid(body.enrollment_id);
  const a = uuid(body.assessment_id);
  const r = uuid(body.request_id);
  const p = pages(body.pages);
  const n = note(body.note);
  const f = plan(body.followed_plan);
  if (!s || !e || !a || !r || !p || n === undefined || f === undefined) return null;
  return { session: s, enrollment: e, assessment: a, request: r, params: [s, e, a, JSON.stringify(p), n, f, r] };
}

/* The pages to hand in, in their final order: 1 to 30 file ids, each once. */
export function fileIds(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_PAGES) return null;
  const ids = v.map(uuid);
  if (ids.includes(null) || new Set(ids).size !== ids.length) return null;
  return ids as string[];
}

// ── Copying a reply ─────────────────────────────────────────────────────────
export const plain = (v: unknown): unknown =>
  typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) ? v : null;

export function pick(from: unknown, keys: string[]): Json {
  const src = isObject(from) ? from : {};
  const out: Json = {};
  for (const k of keys) if (k in src) out[k] = plain(src[k]);
  return out;
}

/* A refusal: its code, if the route passes it on, with the field the
   contract gives that code and nothing else. A reply that is neither a
   good answer nor a refusal is thrown: the handler answers a server error. */
const EXTRA: Record<string, (r: Json) => Json> = {
  work_closed: r => ({ closed_on: typeof r.closed_on === 'string' && DATE.test(r.closed_on) ? r.closed_on : null }),
  too_many: r => (whole(r.retry_after_s, 1, 86_400) ? { retry_after_s: r.retry_after_s } : {}),
  too_many_pages: r => (whole(r.room, 0, MAX_PAGES) ? { room: r.room } : {}),
  missing_pages: r => ({ missing: list(r.missing).map(uuid).filter(Boolean) }),
  bad_file: r => ({ files: list(r.files).map(uuid).filter(Boolean) }),
};

export function refusal(r: unknown, errors: readonly string[]): Json {
  if (!isObject(r) || typeof r.error !== 'string') throw new TypeError('reply');
  if (!errors.includes(r.error)) return { ok: false, error: 'not_found' };
  return { ok: false, error: r.error, ...(EXTRA[r.error] ? EXTRA[r.error](r) : {}) };
}

export const good = (r: unknown): r is Json => isObject(r) && r.ok === true;

/* The five kinds of work a piece takes (2026120205, public._work_takes), each true or false; nothing where the
   database is from before them. */
export const KINDS = ['photos', 'files', 'writing', 'recording', 'link'];
export function takes(v: unknown): Json {
  if (!isObject(v)) return {};
  const out: Json = {};
  for (const k of KINDS) out[k] = v[k] === true;
  return { takes: out };
}

function work(r: Json): Json {
  return {
    ok: true,
    ...pick(r, ['v', 'send_work']),
    // reflect_on_feedback (Batch E, E1): the page asks feedback when Send Work or Reflect on Feedback is on.
    // True or false only; absent where the database is from before Batch E.
    ...('reflect_on_feedback' in r ? { reflect_on_feedback: r.reflect_on_feedback === true } : {}),
    assessments: list(r.assessments).map(a => {
      const x = isObject(a) ? a : {};
      return {
        ...pick(x, ['id', 'students_send', 'open', 'closes_on', 'late_now']),
        ...takes(x.takes),
        sent: isObject(x.sent)
          ? pick(x.sent, [
              'submission_id',
              'sent_at',
              'sent_by',
              'on_paper',
              'is_late',
              'note',
              'pages',
              'grading',
              'can_change',
              // PR 1095, ruling 107: whether a send would be taken now.
              'can_send',
              // 2026112702 (Write Your Work): the writing sent with it, its length, or null.
              'writing',
              // 2026120106: a .doc or Pages file handed in as it is: 'doc' or 'pages', or null.
              'kept',
            ])
          : null,
        sending: isObject(x.sending)
          ? pick(x.sending, ['submission_id', 'intent', 'started_at', 'finish_by', 'pages'])
          : null,
      };
    }),
  };
}

/* A send's files as the database named them, each checked to be where this
   send's files must be: the bucket's layout, this assessment, this student,
   this send, this file, the thumbnail beside its page in the same folder.
   A file that is anything else is thrown: the database did not name it so,
   and no link is made for any of them. */
export type SendFile = { id: string; page: number; path: string; thumb: string };
export function sendFiles(r: Json, enrollment: string, assessment: string, submission: string): SendFile[] {
  if (r.bucket !== BUCKET) throw new TypeError('bucket');
  // At most the 30 pages a send holds, each named once: no more links made or files read than that in one call.
  const named = list(r.files);
  if (named.length > MAX_PAGES) throw new TypeError('files');
  const seen = new Set<unknown>();
  return named.map(f => {
    const x = isObject(f) ? f : {};
    const id = uuid(x.file_id);
    const p = pathParts(x.path);
    const t = pathParts(x.thumb_path);
    if (!id || !whole(x.page, 1, MAX_PAGES) || !p || !t || p.thumb || !t.thumb || seen.has(id)) {
      throw new TypeError('file');
    }
    seen.add(id);
    for (const parts of [p, t]) {
      if (
        parts.enrollment !== enrollment ||
        parts.assessment !== assessment ||
        parts.submission !== submission ||
        parts.file !== id ||
        parts.course !== p.course
      ) {
        throw new TypeError('file');
      }
    }
    return { id, page: x.page, path: x.path as string, thumb: x.thumb_path as string };
  });
}

// Runs `each` over `items`, a few at a time, in order of the answers.
export async function inTurn<T, U>(items: T[], each: (item: T) => Promise<U>): Promise<U[]> {
  const out: U[] = new Array(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await each(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, lane));
  return out;
}

export const bad = (): SendAnswer => ({ status: 400, body: { ok: false, error: 'bad_request' } });
export const server = (): SendAnswer => ({ status: 500, body: { ok: false, error: 'server' } });
export const ok = (body: Json): SendAnswer => ({ status: 200, body });

/** The removal worker and the run that follows a phone's route. */
export type Removal = {
  worker: (route: string, budget: { ms: number; rounds: number }) => Promise<void>;
  after: (route: string) => Promise<void>;
};

/* The removal worker, made once per handler and shared by every route that
   can queue a file (send-routes.ts and revision-routes.ts), so "one run at
   a time in this instance" holds across both. */
export function makeRemoval(opts: Pick<SendOptions, 'db' | 'store' | 'before' | 'log' | 'now' | 'defer'>): Removal {
  const { log } = opts;
  let sweeping = false;

  async function worker(route: string, budget: { ms: number; rounds: number }): Promise<void> {
    if (sweeping) return;
    sweeping = true;
    try {
      await clear(opts, route, budget);
      if (opts.before) await clear(opts.before, route, budget);
    } finally {
      sweeping = false;
    }
  }

  /* The removal worker (the contract, 5): files queued for deletion are
     handed out, deleted from storage by their exact names, and reported
     done; the database believes "done" only for a file storage no longer
     has. Again while some are left and there is time. One run at a time in
     this instance: a run that finds another running leaves the queue to
     it. A failure is logged and never reaches the caller's answer: the
     queue keeps every file for the next run. An item whose bucket or path is
     not the bucket's own is not deleted and not reported: it stays queued. */
  async function clear(
    { db, store }: Pick<SendOptions, 'db' | 'store'>,
    route: string,
    budget: { ms: number; rounds: number },
  ): Promise<void> {
    if (!store) return;
    const until = opts.now() + budget.ms;
    let removed = 0;
    let skipped = 0;
    let left = 0;
    try {
      for (let round = 0; round < budget.rounds; round++) {
        const r = await db.call(SQL.removalBatch, [String(BATCH)]);
        if (!good(r)) throw new TypeError('reply');
        left = whole(r.left, 0, Number.MAX_SAFE_INTEGER) ? r.left : 0;
        const items: { id: string; path: string }[] = [];
        const files: { id: string; path: string }[] = [];
        const bulletinPages: { id: string; path: string }[] = [];
        const originals: { id: string; path: string }[] = [];
        const audio: { id: string; path: string }[] = [];
        const takes: { id: string; path: string }[] = [];
        const pictures: { id: string; path: string }[] = [];
        const work: { id: string; path: string }[] = [];
        for (const it of list(r.items)) {
          const x = isObject(it) ? it : {};
          const id = typeof x.id === 'number' && Number.isSafeInteger(x.id) && x.id > 0 ? String(x.id) : null;
          // A teacher's handout page is queued the same way when it is removed (Handouts and Links),
          // and a handout file in its own bucket (2026111706).
          if (id && x.bucket === BUCKET && (pathParts(x.path) || handoutPathParts(x.path))) {
            items.push({ id, path: x.path as string });
          } else if (id && x.bucket === FILE_BUCKET && handoutFilePathParts(x.path)) {
            files.push({ id, path: x.path as string });
          } else if (id && x.bucket === BULLETIN_BUCKET && bulletinPathParts(x.path)) {
            // A bulletin file's page, in its own bucket (Bulletins, 2026111801).
            bulletinPages.push({ id, path: x.path as string });
          } else if (id && x.bucket === ORIGINAL_BUCKET && originalPathParts(x.path)) {
            // A Word file's original, or a .doc or Pages file kept as it is, in their own bucket (2026113001, 2026120106).
            originals.push({ id, path: x.path as string });
          } else if (id && x.bucket === AUDIO_BUCKET && audioPathParts(x.path)) {
            // A recording's part, in its own bucket (2026120101).
            audio.push({ id, path: x.path as string });
          } else if (id && x.bucket === TAKE_BUCKET && takePathParts(x.path)) {
            // A take's piece, its safety copy as it was recorded, in its own bucket (2026120108).
            takes.push({ id, path: x.path as string });
          } else if (id && x.bucket === QUIZ_PICTURE_BUCKET && quizPicturePathParts(x.path)) {
            // A picture on a quiz question, in its own bucket (2026120804).
            pictures.push({ id, path: x.path as string });
          } else if (id && x.bucket === WORK_BUCKET && isWorkPath(x.path)) {
            // Anything of the new database's, in its one bucket.
            work.push({ id, path: x.path as string });
          } else skipped++;
        }
        // Each bucket's files deleted, then reported done, before the next bucket is
        // touched: a failure in handout-files never strands photos already deleted.
        for (const [batch, bucket] of [
          [items, null],
          [files, FILE_BUCKET],
          [bulletinPages, BULLETIN_BUCKET],
          [originals, ORIGINAL_BUCKET],
          [audio, AUDIO_BUCKET],
          [takes, TAKE_BUCKET],
          [pictures, QUIZ_PICTURE_BUCKET],
          [work, WORK_BUCKET],
        ] as const) {
          if (!batch.length) continue;
          if (bucket)
            await store.remove(
              batch.map(i => i.path),
              bucket,
            );
          else await store.remove(batch.map(i => i.path));
          const done = await db.call(SQL.removalDone, ['{' + batch.map(i => i.id).join(',') + '}']);
          if (!good(done)) throw new TypeError('reply');
          if (whole(done.gone, 0, Number.MAX_SAFE_INTEGER)) removed += done.gone;
        }
        if (!left || !list(r.items).length || opts.now() >= until) break;
      }
      log({ route, worker: 'ran', removed, skipped, left });
    } catch (e) {
      log({ route, worker: 'error', kind: e instanceof Error ? e.name : typeof e, removed, skipped });
    }
  }

  /* The worker after a phone's route (the contract, 5). It never throws (a
     failure is logged), so the answer is the same either way. */
  const after = async (route: string): Promise<void> => {
    const run = worker(route, WORKER_AFTER_ROUTE);
    if (opts.defer) opts.defer(run);
    else await run;
  };

  return { worker, after };
}

/* The pages of an unfinished send, read and checked (the contract, 1), for
   send-finish here and revise-finish in revision-routes.ts. Each path is
   read at most once. The first bad file stops the reading: no read starts
   after it, and the answer is bad_file (the phone starts again). After a
   file is found missing, the rest are only looked for (a read of 0 bytes:
   the body is let go unread), so missing_pages still names every missing
   page. Each file that passed is stored again as it passed (review M3):
   location data cut out, typed image/jpeg, Cache-Control private,
   no-store, so no stored file keeps a cache header the phone chose. The
   hash is of these bytes, the page as stored. `refused` is the answer when
   anything is bad or missing, and the database is then not to be asked. */
export async function checkPages(
  store: Store,
  log: SendOptions['log'],
  route: string,
  chosen: SendFile[],
): Promise<{ refused: Json } | { files: { file_id: string; sha256: string }[] }> {
  const reasons = new Set<string>();
  let stripped = 0;
  let stop = false;
  let lookOnly = false;
  type One = { state: 'good'; check: JpegOk } | { state: 'bad' | 'missing' | 'skipped' };
  const readOne = async (path: string, maxSide: number): Promise<One> => {
    if (stop) return { state: 'skipped' };
    if (lookOnly) return (await store.read(path, 0)) === 'missing' ? { state: 'missing' } : { state: 'skipped' };
    const got = await store.read(path, MAX_FILE_BYTES);
    if (got === 'missing') {
      lookOnly = true;
      return { state: 'missing' };
    }
    const check = got === 'too_large' ? null : inspectJpeg(got.bytes, { maxBytes: MAX_FILE_BYTES, maxSide });
    if (!check || !check.ok) {
      stop = true;
      reasons.add(check ? check.reason : 'too_large');
      return { state: 'bad' };
    }
    return { state: 'good', check };
  };
  type Checked = { id: string; state: 'good'; sha256: string } | { id: string; state: 'bad' | 'missing' | 'skipped' };
  const checked = await inTurn(chosen, async (f): Promise<Checked> => {
    const page = await readOne(f.path, MAX_PAGE_SIDE);
    // Only looking, after a missing file, and the page is there: its thumbnail is looked for too, so
    // missing_pages names a page whose thumbnail is all that is missing (send routes review 2, N1).
    if (page.state === 'skipped' && lookOnly && !stop) {
      const thumb = await readOne(f.thumb, MAX_THUMB_SIDE);
      return { id: f.id, state: thumb.state === 'missing' ? 'missing' : 'skipped' };
    }
    if (page.state !== 'good') return { id: f.id, state: page.state };
    const thumb = await readOne(f.thumb, MAX_THUMB_SIDE);
    if (thumb.state !== 'good') return { id: f.id, state: thumb.state };
    // Another file is bad or missing: this one will not be handed in now, so nothing is written.
    if (stop || lookOnly) return { id: f.id, state: 'skipped' };
    await store.overwrite(f.path, page.check.clean);
    await store.overwrite(f.thumb, thumb.check.clean);
    stripped += Number(page.check.stripped) + Number(thumb.check.stripped);
    return { id: f.id, state: 'good', sha256: await sha256Hex(page.check.clean) };
  });
  if (stripped) log({ route, stripped });
  const missing = checked.filter(c => c.state === 'missing').map(c => c.id);
  const refused = checked.filter(c => c.state === 'bad').map(c => c.id);
  if (missing.length || refused.length) {
    if (refused.length) log({ route, refused: refused.length, reasons: [...reasons].sort() });
    return {
      refused: refused.length
        ? { ok: false, error: 'bad_file', files: refused }
        : { ok: false, error: 'missing_pages', missing },
    };
  }
  // A file is skipped only once another is bad or missing.
  if (checked.some(c => c.state !== 'good')) throw new TypeError('checked');
  return { files: checked.map(c => ({ file_id: c.id, sha256: (c as { sha256: string }).sha256 })) };
}

export function makeSendRoutes(opts: SendOptions) {
  const { db, store, log } = opts;
  const { worker, after } = opts.removal || makeRemoval(opts);

  async function start(route: 'send-start' | 'replace', body: Json, hash: string): Promise<SendAnswer> {
    const asked = readStart(body);
    if (!asked) return bad();
    if (!store) return server();
    const r = await db.call(route === 'replace' ? SQL.replace : SQL.sendStart, [...asked.params, hash]);
    let answer: Json;
    if (good(r)) {
      const submission = uuid(r.submission_id);
      if (!submission || (r.state !== 'sending' && r.state !== 'sent')) throw new TypeError('reply');
      // Handed in already (a replay after the finish): no file, no link.
      const files = r.state === 'sending' ? sendFiles(r, asked.enrollment, asked.assessment, submission) : [];
      const links = await inTurn(files, async f => [await store.signUpload(f.path), await store.signUpload(f.thumb)]);
      answer = {
        ok: true,
        ...pick(r, ['replayed', 'submission_id', 'state', 'late', 'finish_by']),
        files: files.map((f, i) => ({
          file_id: f.id,
          page: f.page,
          upload_url: links[i][0],
          thumb_upload_url: links[i][1],
        })),
      };
    } else {
      answer = refusal(r, ERRORS[route]);
    }
    await after(route);
    return ok(answer);
  }

  /* send-finish. The function must read every file before send_finish (the
     contract, 1), with a path from the database's answer in this request
     (7). send_finish names no path, so they come from send_paths (PR 1095,
     section 4): read-only, the pages of this student's own unfinished send
     by its id, exactly as the start named them, and nothing for a send that
     is another student's, the teacher's, handed in, dropped or past its two
     hours. The start is never sent again here: nothing is made, dropped or
     counted before send_finish. Until send_paths is on the database, the
     call raises and the route is a plain server error.
     Ruling 106: whether the piece is open now is not asked; a send that
     holds its place can be finished, and send_finish says whether it is
     Late or refused. */
  async function finish(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const enrollment = uuid(body.enrollment_id);
    const submission = uuid(body.submission_id);
    const ids = fileIds(body.files);
    if (!s || !enrollment || !submission || !ids) return bad();
    if (!store) return server();

    const r = await db.call(SQL.sendPaths, [s, enrollment, submission, hash]);
    if (!good(r)) {
      const answer = refusal(r, ERRORS['send-finish']);
      // Not an unfinished send of this student's. If it is their work, handed in, this is the same finish
      // again: answered as send_finish answers it, from work(), with nothing read.
      if (answer.error === 'not_found') return ok(await handedIn(s, enrollment, submission, hash));
      return ok(answer);
    }
    const assessment = uuid(r.assessment_id);
    if (uuid(r.submission_id) !== submission || !assessment) throw new TypeError('reply');
    // A revision (version 2 or more) is sent through Batch C's revision routes, never this one: nothing is
    // read, stored again or signed for it here.
    if (!whole(r.version, 1, Number.MAX_SAFE_INTEGER)) throw new TypeError('reply');
    if (r.version > 1) return ok({ ok: false, error: 'not_found' });
    const byId = new Map(sendFiles(r, enrollment, assessment, submission).map(f => [f.id, f]));
    const chosen = ids.map(id => byId.get(id));
    // A file that is not one of this send's: the phone's mistake. Nothing is read and send_finish is not asked.
    if (chosen.includes(undefined)) return bad();

    // Every page and its thumbnail, read and checked (the contract, 1): checkPages. When anything is bad or
    // missing, nothing is handed in, and send_finish is not asked.
    const checked = await checkPages(store, log, 'send-finish', chosen as SendFile[]);
    if ('refused' in checked) {
      await after('send-finish');
      return ok(checked.refused);
    }
    const files = checked.files;
    const done = await db.call(SQL.sendFinish, [s, enrollment, submission, JSON.stringify(files), hash]);
    const answer = good(done)
      ? { ok: true, ...pick(done, ['replayed', 'submission_id', 'sent_at', 'late', 'pages']) }
      : refusal(done, ERRORS['send-finish']);
    await after('send-finish');
    return ok(answer);
  }

  /* The same finish again after it went through: the student's own work for
     a piece, handed in, under that id. Anything else is not_found. */
  async function handedIn(s: string, enrollment: string, submission: string, hash: string): Promise<Json> {
    const w = await db.call(SQL.work, [s, enrollment, hash]);
    if (!good(w)) return refusal(w, ERRORS['send-finish']);
    for (const a of list(w.assessments)) {
      const sent = isObject(a) && isObject(a.sent) ? a.sent : null;
      if (sent && sent.submission_id === submission && sent.sent_by === 'student') {
        return {
          ok: true,
          replayed: true,
          ...pick(sent, ['submission_id', 'sent_at']),
          late: plain(sent.is_late),
          ...pick(sent, ['pages']),
        };
      }
    }
    return { ok: false, error: 'not_found' };
  }

  async function unsend(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    const a = uuid(body.assessment_id);
    if (!s || !e || !a) return bad();
    const r = await db.call(SQL.unsend, [s, e, a, hash]);
    const answer = good(r)
      ? { ok: true, ...pick(r, ['unsent', 'cancelled', 'pages', 'kept']) }
      : refusal(r, ERRORS.unsend);
    await after('unsend');
    return ok(answer);
  }

  /* The student's own pages of one piece, handed in, as links that live 60
     seconds (the contract, 4). A page kept through a Replace, or added by the
     teacher, keeps the path it was first given, so its send folder can be
     another submission's; its class, piece, student and file are checked. */
  async function fileLinks(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    const a = uuid(body.assessment_id);
    if (!s || !e || !a) return bad();
    if (!store) return server();
    const r = await db.call(SQL.fileLinks, [s, e, a, hash]);
    if (!good(r)) return ok(refusal(r, ERRORS['file-links']));
    if (r.bucket !== BUCKET) throw new TypeError('bucket');
    // Each file named once, and at most the 30 pages a send holds for each handed-in send in the answer
    // (one, or more where a revision was sent: Batch C's versions), so one call signs no more than that.
    const seen = new Set<string>();
    const perSend = new Map<unknown, number>();
    const files = list(r.files).map(f => {
      const x = isObject(f) ? f : {};
      const id = uuid(x.file_id);
      const p = pathParts(x.path);
      const t = pathParts(x.thumb_path);
      if (!id || !p || !t || p.thumb || !t.thumb || seen.has(id)) throw new TypeError('file');
      seen.add(id);
      const n = (perSend.get(x.submission_id) || 0) + 1;
      if (n > MAX_PAGES) throw new TypeError('files');
      perSend.set(x.submission_id, n);
      for (const parts of [p, t]) {
        if (parts.enrollment !== e || parts.assessment !== a || parts.file !== id || parts.course !== p.course) {
          throw new TypeError('file');
        }
        if (parts.submission !== p.submission) throw new TypeError('file');
      }
      return { x, id, path: x.path as string, thumb: x.thumb_path as string };
    });
    const links = files.length
      ? await store.signDownloads(
          files.flatMap(f => [f.path, f.thumb]),
          LINK_SECONDS,
        )
      : {};
    return ok({
      ok: true,
      files: files.map(f => ({
        file_id: f.id,
        ...pick(f.x, ['submission_id', 'version', 'page', 'width', 'height', 'rotation']),
        url: links[f.path],
        thumb_url: links[f.thumb],
      })),
    });
  }

  /* sweep: the worker, for a signed-in teacher's browser (the contract, 5).
     The teacher's sign-in token travels in the body, as a student's session
     does, so nothing new is asked of CORS. Auth says whose it is, and the
     database whether that is a teacher (review L5: Auth may know users who
     are not, an anonymous sign-in or an account whose teacher was deleted);
     nothing else in the body is read. A phone holds no sign-in token, so a
     student cannot run it. */
  async function sweep(body: Json): Promise<SendAnswer> {
    const token = tokenShape(body.access_token);
    if (!token) return { status: 401, body: { ok: false, error: 'unauthorized' } };
    if (!store || !opts.whoIs) return server();
    const who = uuid(await opts.whoIs(token));
    if (!who) return { status: 401, body: { ok: false, error: 'unauthorized' } };
    if ((await db.call(SQL.isTeacher, [who])) !== true)
      return { status: 401, body: { ok: false, error: 'unauthorized' } };
    await worker('sweep', WORKER_SWEEP);
    return ok({ ok: true });
  }

  /* scheduled-sweep: the worker, for the database's timer (migrations/
     2026111140, section 6). The secret travels in the body, as sweep's
     token does; it is compared whole, in constant time, and never logged.
     Answered at once where the runtime can carry on after the answer
     (pg_net waits 10 seconds), the worker running behind it. */
  async function scheduledSweep(body: Json): Promise<SendAnswer> {
    const mine = opts.sweepSecret ? sweepSecret(opts.sweepSecret) : null;
    if (!mine || !store) return server();
    const given = sweepSecret(body.secret);
    if (!given || !sameSecret(given, mine)) return { status: 401, body: { ok: false, error: 'unauthorized' } };
    const run = worker('scheduled-sweep', WORKER_SCHEDULED);
    if (opts.defer) opts.defer(run);
    else await run;
    return ok({ ok: true });
  }

  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    switch (route) {
      case 'work': {
        const s = session(body);
        const e = uuid(body.enrollment_id);
        if (!s || !e) return bad();
        const r = await db.call(SQL.work, [s, e, hash]);
        return ok(good(r) ? work(r) : refusal(r, ERRORS.work));
      }
      case 'send-start':
      case 'replace':
        return start(route, body, hash);
      case 'send-finish':
        return finish(body, hash);
      case 'unsend':
        return unsend(body, hash);
      case 'file-links':
        return fileLinks(body, hash);
      case 'sweep':
        return sweep(body);
      case 'scheduled-sweep':
        return scheduledSweep(body);
      default:
        return bad();
    }
  };
}
