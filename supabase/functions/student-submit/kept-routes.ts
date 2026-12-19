// Send Just the File (2026120106; Colin, Dec 1 2026: "Pages and .doc files are kept for you as downloads too, so a
// student can Send Just the File; you can't comment on those in FullVision"). A .doc or Pages file can't become
// writing; the student hands it in as it is, with no pages and no writing, and it is kept in work-originals for the
// class's teacher to download (teacher-original-link, original-routes.ts). The database side is
// migrations/2026120106_keep_pages_doc.sql.
//
//   {route: 'file-start', session, enrollment_id, assessment_id, intent: new | replace, kind: doc | pages, bytes,
//    note?, followed_plan?, request_id}
//        -> student_submit.file_start: a send started as send-start starts one (its rules, its refusals, the
//           same request id replays), with no pages; then one upload link for the name the database gave, after
//           its parts are checked to be that submission's and that kind's.
//   {route: 'file-finish', session, enrollment_id, submission_id}
//        -> student_submit.file_where: where that send's file is and its kind; the stored file read from that
//           name only (at most 20 MB) and checked (_shared/kept-file-check.ts); then student_submit.file_finish
//           with its size and sha256 (handed in, by send_finish), or with none when it was refused (the send goes
//           and its file is queued); then the removal worker.
//
// The rules are send-routes.ts's: who is asking comes only from the database's check; each statement named here,
// every value a parameter; a request of the wrong shape refused before the database is asked; a path given to
// Storage only from the database's answer, after its parts are checked; a log line with the route, the outcome
// and counts, never a name, an id, a path or a byte of a file. Kept free of Deno and database imports.
import { MAX_BYTES } from '../_shared/docx-check.ts';
import { inspectKept, type KeptKind } from '../_shared/kept-file-check.ts';
import { sha256Hex } from '../_shared/jpeg-check.ts';
import { ORIGINAL_BUCKET, originalPathParts } from '../_shared/storage-rest.ts';
import {
  CHANGE_ERRORS,
  bad,
  good,
  isObject,
  note,
  ok,
  pick,
  refusal,
  server,
  session,
  uuid,
  whole,
  type SendAnswer,
} from './send-routes.ts';
import type { OriginalOptions } from './original-routes.ts';

type Json = Record<string, unknown>;

/** The routes this file serves. handler.ts sends a request here when its route is one of them. */
export const KEPT_ROUTES: Record<string, true> = { 'file-start': true, 'file-finish': true };

export const SQL = {
  start:
    'select student_submit.file_start($1::text, $2::uuid, $3::uuid, $4::text, $5::text, $6::text::bigint, $7::text, $8::text, $9::uuid, $10::text) as r',
  where: 'select student_submit.file_where($1::text, $2::uuid, $3::uuid, $4::text) as r',
  finish: 'select student_submit.file_finish($1::text, $2::uuid, $3::uuid, $4::text::bigint, $5::text, $6::text) as r',
};

// Refusals passed on by name; any other is not_found. A start answers as send-start and replace do.
export const ERRORS = {
  start: [
    ...CHANGE_ERRORS,
    'send_off',
    'not_taking_work',
    'expired',
    'work_closed',
    'already_sent',
    'nothing_sent',
    'cannot_change',
    'grading_started',
    'too_many',
    'class_full',
    // The room a student's kept files hold (student_submit._kept_room).
    'one_at_a_time',
    'student_full',
    // The piece does not take a Word file (Text Editor off). Passed on by name for when the database says it: not
    // yet (2026120205 takes a file sent as it is whatever the ticks say; docs/plans/student-work-card-plan.md, D2).
    'kind_off',
  ],
  finish: [
    ...CHANGE_ERRORS,
    'expired',
    'send_off',
    'not_taking_work',
    'work_closed',
    'already_sent',
    'grading_started',
    'too_many',
    'not_kept',
  ],
} as const;

const KINDS: Record<string, KeptKind> = {
  doc: 'doc',
  pages: 'pages',
  ppt: 'ppt',
  pptx: 'pptx',
  xls: 'xls',
  xlsx: 'xlsx',
  key: 'key',
  numbers: 'numbers',
};
const plan = (v: unknown): string | null | undefined =>
  v == null || v === '' ? null : v === 'yes' || v === 'partly' || v === 'no' ? v : undefined;

/* A name the database gave: in work-originals, this submission's, ending with this kind. */
function checkedPath(r: Json, submission: string, kind: KeptKind): string {
  const parts = originalPathParts(r.path);
  if (r.bucket !== ORIGINAL_BUCKET || !parts || parts.submission !== submission || parts.kind !== kind) {
    throw new TypeError('path');
  }
  return r.path as string;
}

export function makeKeptRoutes(opts: Omit<OriginalOptions, 'whoIs'>) {
  const { db, store, log } = opts;
  const { after } = opts.removal;

  async function start(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    const a = uuid(body.assessment_id);
    const q = uuid(body.request_id);
    const kind = typeof body.kind === 'string' && Object.hasOwn(KINDS, body.kind) ? KINDS[body.kind] : null;
    const intent = body.intent === 'new' || body.intent === 'replace' ? body.intent : null;
    const n = note(body.note);
    const f = plan(body.followed_plan);
    if (
      !s ||
      !e ||
      !a ||
      !q ||
      !kind ||
      !intent ||
      !whole(body.bytes, 1, MAX_BYTES) ||
      n === undefined ||
      f === undefined
    ) {
      return bad();
    }
    if (!store) return server();
    const r = await db.call(SQL.start, [s, e, a, intent, kind, String(body.bytes), n, f, q, hash]);
    if (!good(r)) return ok(refusal(r, ERRORS.start));
    const sub = uuid(r.submission_id);
    if (!sub) throw new TypeError('reply');
    if (r.state === 'sent') return ok({ ok: true, submission_id: sub, state: 'sent', replayed: true });
    const path = checkedPath(r, sub, kind);
    return ok({
      ok: true,
      submission_id: sub,
      state: 'sending',
      ...pick(r, ['replayed', 'late', 'finish_by']),
      upload_url: await store.signUpload(path, ORIGINAL_BUCKET),
    });
  }

  async function finish(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    const sub = uuid(body.submission_id);
    if (!s || !e || !sub) return bad();
    if (!store) return server();
    const where = await db.call(SQL.where, [s, e, sub, hash]);
    // Nothing waiting: already handed in, or gone. The finish answers which (send_finish replays a done one).
    if (!good(where) && where && (where as Json).error !== 'not_found') return ok(refusal(where, ERRORS.finish));
    let size: string | null = null;
    let sha: string | null = null;
    if (good(where)) {
      const kind = typeof where.kind === 'string' && Object.hasOwn(KINDS, where.kind) ? KINDS[where.kind] : null;
      if (!kind) throw new TypeError('kind');
      const read = await store.read(checkedPath(where, sub, kind), MAX_BYTES, ORIGINAL_BUCKET);
      if (read === 'missing') return ok({ ok: false, error: 'missing' });
      const check = read === 'too_large' ? { ok: false as const, why: 'size' } : inspectKept(kind, read.bytes);
      if (check.ok && read !== 'too_large') {
        size = String(read.bytes.length);
        sha = await sha256Hex(read.bytes);
      } else {
        log({ route: 'file-finish', outcome: 'refused', why: check.ok ? 'size' : check.why });
      }
    } else size = '1';
    const r = await db.call(SQL.finish, [s, e, sub, size || '1', sha, hash]);
    await after('file-finish');
    if (!good(r)) return ok(refusal(r, ERRORS.finish));
    return ok({ ok: true, submission_id: sub, ...pick(r, ['replayed', 'sent_at', 'late']) });
  }

  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    if (!isObject(body)) return bad();
    if (route === 'file-start') return start(body, hash);
    if (route === 'file-finish') return finish(body, hash);
    return bad();
  };
}
