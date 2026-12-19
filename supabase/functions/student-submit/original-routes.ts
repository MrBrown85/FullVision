// The Word file a piece of writing came from, kept for the class's teacher (docs/plans/word-files-plan.md; Colin,
// Dec 1 2026: "keep the original word file as a download for teachers"). The database side is
// migrations/2026113001_word_files.sql. Every byte of an original passes through here or through a link made
// here: its bucket (work-originals) is closed to every role but this function's service key.
//
//   {route: 'original-start', session, enrollment_id, submission_id, bytes}
//        -> student_submit.original_start: the student's own writing, sent in the last two hours; then one
//           upload link for the name the database gave, after its parts are checked to be that submission's.
//   {route: 'original-finish', session, enrollment_id, submission_id}
//        -> student_submit.original_where: where the unfinished original is; the stored file read from that name
//           only (at most 20 MB) and checked (_shared/docx-check.ts); then
//           student_submit.original_finish with its size and sha256, or with none when it was refused (the
//           database drops the row and queues the file), then the removal worker.
//   {route: 'teacher-original-start', access_token, submission_id, bytes}
//   {route: 'teacher-original-finish', access_token, submission_id}
//        -> the same for a teacher: Auth says whose the token is, the database whether that is a teacher, and
//           student_submit.teacher_original_start and _finish whether the submission is in their class.
//   {route: 'teacher-original-link', access_token, submission_id}
//        -> student_submit.teacher_original_link: a 60-second link that downloads the file (never shows it),
//           named "<piece> - <student>.docx" (.doc or .pages for a file handed in as it is: kept-routes.ts).
//
// The rules are send-routes.ts's: who is asking comes only from the database's check (a student) or Auth and
// the database (a teacher); each statement named here, every value a parameter; a request of the wrong shape
// refused before the database is asked; a path given to Storage only from the database's answer and only after
// its parts are checked; a log line with the route, the outcome and counts, never a name, an id, a path or a
// byte of a file. Kept free of Deno and database imports, as handler.ts is.
import { MAX_BYTES, inspectDocx } from '../_shared/docx-check.ts';
import { KEPT_TYPES } from '../_shared/kept-file-check.ts';
import { sha256Hex } from '../_shared/jpeg-check.ts';
import { ORIGINAL_BUCKET, originalPathParts } from '../_shared/storage-rest.ts';
import { tokenShape } from '../_shared/teacher-auth.ts';
import {
  CHANGE_ERRORS,
  LINK_SECONDS,
  SQL as SEND_SQL,
  bad,
  good,
  isObject,
  ok,
  refusal,
  server,
  session,
  uuid,
  whole,
  type Removal,
  type SendAnswer,
  type SendOptions,
} from './send-routes.ts';

type Json = Record<string, unknown>;

/** The routes this file serves. handler.ts sends a request here when its route is one of them. */
export const ORIGINAL_ROUTES: Record<string, true> = {
  'original-start': true,
  'original-finish': true,
  'teacher-original-start': true,
  'teacher-original-finish': true,
  'teacher-original-link': true,
};

export const SQL = {
  start: 'select student_submit.original_start($1::text, $2::uuid, $3::uuid, $4::text::bigint, $5::text) as r',
  finish:
    'select student_submit.original_finish($1::text, $2::uuid, $3::uuid, $4::text::bigint, $5::text, $6::text) as r',
  teacherStart: 'select student_submit.teacher_original_start($1::uuid, $2::uuid, $3::text::bigint) as r',
  teacherFinish: 'select student_submit.teacher_original_finish($1::uuid, $2::uuid, $3::text::bigint, $4::text) as r',
  teacherLink: 'select student_submit.teacher_original_link($1::uuid, $2::uuid) as r',
  where: 'select student_submit.original_where($1::text, $2::uuid, $3::uuid, $4::text) as r',
  teacherWhere: 'select student_submit.teacher_original_where($1::uuid, $2::uuid) as r',
};

// Refusals passed on by name; any other is not_found.
export const ERRORS = {
  // kind_off: the piece does not take a Word file (Text Editor off). Passed on by name for when the database says
  // it: not yet (docs/plans/student-work-card-plan.md, slice D2).
  student: [...CHANGE_ERRORS, 'has_original', 'gone', 'not_word', 'too_many', 'kind_off'],
  teacher: ['not_found', 'has_original', 'gone', 'not_word'],
} as const;

const unauthorized = (): SendAnswer => ({ status: 401, body: { ok: false, error: 'unauthorized' } });

/* A name for the downloaded file: the piece and the student, with nothing a file name cannot hold, ending with
   the kind kept (2026120106: .doc and .pages too; 2026121901: PowerPoint, Excel, Keynote, Numbers; else .docx). */
export function fileName(title: unknown, first: unknown, last: unknown, kind?: unknown): string {
  const clean = (v: unknown) =>
    String(typeof v === 'string' ? v : '')
      .replace(/[\u0000-\u001f\u007f"\\/:*?<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const who = [clean(first), clean(last)].filter(Boolean).join(' ');
  const base = [clean(title) || 'Writing', who].filter(Boolean).join(' - ').slice(0, 120);
  return base + (typeof kind === 'string' && Object.hasOwn(KEPT_TYPES, kind) ? '.' + kind : '.docx');
}

export type OriginalOptions = Pick<SendOptions, 'db' | 'store' | 'log' | 'whoIs'> & { removal: Removal };

export function makeOriginalRoutes(opts: OriginalOptions) {
  const { db, store, log } = opts;
  const { after } = opts.removal;

  /* The database's answer to a start: the one name, checked to be this submission's, and its upload link. */
  async function started(r: Json, submission: string): Promise<Json> {
    if (!store) throw new TypeError('store');
    const parts = originalPathParts(r.path);
    if (r.bucket !== ORIGINAL_BUCKET || !parts || parts.submission !== submission || parts.kind !== 'docx') {
      throw new TypeError('path');
    }
    return {
      ok: true,
      upload_url: await store.signUpload(r.path as string, ORIGINAL_BUCKET),
      ...(typeof r.finish_by === 'string' ? { finish_by: r.finish_by } : {}),
    };
  }

  /* The stored file at the name the database gave (`where`'s answer), read and checked: its size and sha256, null
     when it is not a Word document this app keeps, or 'missing' when nothing is stored there yet. */
  async function checked(
    where: Json,
    submission: string,
    route: string,
  ): Promise<{ bytes: number; sha: string } | null | 'missing'> {
    if (!store) throw new TypeError('store');
    const parts = originalPathParts(where.path);
    if (where.bucket !== ORIGINAL_BUCKET || !parts || parts.submission !== submission || parts.kind !== 'docx') {
      throw new TypeError('path');
    }
    const read = await store.read(where.path as string, MAX_BYTES, ORIGINAL_BUCKET);
    if (read === 'missing') return 'missing';
    if (read === 'too_large') {
      log({ route, outcome: 'refused', why: 'size' });
      return null;
    }
    const check = await inspectDocx(read.bytes);
    if (!check.ok) {
      log({ route, outcome: 'refused', why: check.why, bytes: read.bytes.length });
      return null;
    }
    return { bytes: read.bytes.length, sha: await sha256Hex(read.bytes) };
  }

  async function teacher(body: Json): Promise<string | SendAnswer> {
    const token = tokenShape(body.access_token);
    if (!token) return unauthorized();
    if (!store || !opts.whoIs) return server();
    const who = uuid(await opts.whoIs(token));
    if (!who || (await db.call(SEND_SQL.isTeacher, [who])) !== true) return unauthorized();
    return who;
  }

  async function studentStart(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    const sub = uuid(body.submission_id);
    if (!s || !e || !sub || !whole(body.bytes, 1, MAX_BYTES)) return bad();
    if (!store) return server();
    const r = await db.call(SQL.start, [s, e, sub, String(body.bytes), hash]);
    if (!good(r)) return ok(refusal(r, ERRORS.student));
    return ok(await started(r, sub));
  }

  async function studentFinish(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    const sub = uuid(body.submission_id);
    if (!s || !e || !sub) return bad();
    if (!store) return server();
    const where = await db.call(SQL.where, [s, e, sub, hash]);
    if (!good(where)) return ok(refusal(where, ERRORS.student));
    const got = await checked(where, sub, 'original-finish');
    if (got === 'missing') return ok({ ok: false, error: 'missing' });
    const r = await db.call(SQL.finish, [s, e, sub, got ? String(got.bytes) : '1', got ? got.sha : null, hash]);
    await after('original-finish');
    if (!good(r)) return ok(refusal(r, ERRORS.student));
    return ok({ ok: true, bytes: whole(r.bytes, 1, MAX_BYTES) ? r.bytes : null });
  }

  async function teacherStart(body: Json): Promise<SendAnswer> {
    const who = await teacher(body);
    if (typeof who !== 'string') return who;
    const sub = uuid(body.submission_id);
    if (!sub || !whole(body.bytes, 1, MAX_BYTES)) return bad();
    const r = await db.call(SQL.teacherStart, [who, sub, String(body.bytes)]);
    if (!good(r)) return ok(refusal(r, ERRORS.teacher));
    return ok(await started(r, sub));
  }

  async function teacherFinish(body: Json): Promise<SendAnswer> {
    const who = await teacher(body);
    if (typeof who !== 'string') return who;
    const sub = uuid(body.submission_id);
    if (!sub) return bad();
    const where = await db.call(SQL.teacherWhere, [who, sub]);
    if (!good(where)) return ok(refusal(where, ERRORS.teacher));
    const got = await checked(where, sub, 'teacher-original-finish');
    if (got === 'missing') return ok({ ok: false, error: 'missing' });
    const r = await db.call(SQL.teacherFinish, [who, sub, got ? String(got.bytes) : '1', got ? got.sha : null]);
    await after('teacher-original-finish');
    if (!good(r)) return ok(refusal(r, ERRORS.teacher));
    return ok({ ok: true, bytes: whole(r.bytes, 1, MAX_BYTES) ? r.bytes : null });
  }

  async function teacherLink(body: Json): Promise<SendAnswer> {
    const who = await teacher(body);
    if (typeof who !== 'string') return who;
    const sub = uuid(body.submission_id);
    if (!sub) return bad();
    if (!store) return server();
    const r = await db.call(SQL.teacherLink, [who, sub]);
    if (!good(r)) return ok(refusal(r, ERRORS.teacher));
    const parts = originalPathParts(r.path);
    if (r.bucket !== ORIGINAL_BUCKET || !parts || parts.submission !== sub) throw new TypeError('path');
    const links = await store.signDownloads([r.path as string], LINK_SECONDS, ORIGINAL_BUCKET);
    // The kind is the name's own ending (2026120106), never only what the database says.
    const name = fileName(r.title, r.first, r.last, parts.kind);
    // download=<name>: the Storage service answers with Content-Disposition: attachment, so the browser saves
    // the file and never shows it.
    const url = links[r.path as string] + '&download=' + encodeURIComponent(name);
    return ok({ ok: true, url, name, kind: parts.kind, bytes: whole(r.bytes, 1, MAX_BYTES) ? r.bytes : null });
  }

  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    if (!isObject(body)) return bad();
    if (route === 'original-start') return studentStart(body, hash);
    if (route === 'original-finish') return studentFinish(body, hash);
    if (route === 'teacher-original-start') return teacherStart(body);
    if (route === 'teacher-original-finish') return teacherFinish(body);
    if (route === 'teacher-original-link') return teacherLink(body);
    return bad();
  };
}
