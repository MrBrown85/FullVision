// Recordings on the student's page (docs/plans/audio-submissions-plan.md, slice A9). The database side is
// migrations/2026120101_audio.sql and 2026120102_audio_routes.sql: the student_submit.rec_* functions hold every rule
// (who may change which part, the piece's dates, Send and Unsend, the limits). Every byte of a part passes through an
// upload link or a download link made here: the bucket student-audio is closed to every role but this function's
// service key and a teacher's read of a sent part.
//
//   {route: 'rec-list', session, enrollment_id}                     each piece taking a recording, and how it stands
//   {route: 'rec', session, enrollment_id, assessment_id}           one piece's recording
//   {route: 'rec-part-start', ..., assessment_id, name?, ms, peaks, mime, bytes, request_id}
//        -> rec_part_start; then one upload link for the name the database gave, after its parts are checked to be
//           this student's part. { ok, replayed, part_id, upload_url, finish_by, part }
//   {route: 'rec-part-finish', ..., part_id}
//        -> rec_part_where: where the unfinished part is; the stored file read from that name only (whole when it is
//           20 MB or less, else its first 64 KB) and checked (_shared/audio-check.ts); then rec_part_finish, told
//           whether it was taken and, for a whole read, its sha256; then the removal worker.
//   {route: 'rec-part-update', ..., part_id, patch: {name?, keep?, speakers?}}
//   {route: 'rec-part-move', ..., part_id, before_id | null}
//   {route: 'rec-part-delete', ..., part_id}
//   {route: 'rec-part-split', ..., part_id, at, request_id}           a second part on the same stored file, right after
//        the first, keeping what was kept from `at` (ms into the file); nothing is uploaded, cut or copied
//   {route: 'rec-links', ..., assessment_id}                        60-second links to the parts' files
//   {route: 'rec-send', ..., assessment_id, transcript?, request_id}
//   {route: 'rec-unsend', ..., assessment_id}
//   {route: 'rec-link', ..., assessment_id, url, request_id}        a link sent as the work (https only)
//   {route: 'rec-feedback', ..., assessment_id}                     the teacher's comments, once returned
//
// The rules are send-routes.ts's: the session checked by the database first, and who the student is taken only from
// that; each statement named here, every value a parameter; a request of the wrong shape refused before the database
// is asked; a path given to Storage only from the database's answer, after its parts are checked; a reply rebuilt
// field by field (rec-shape.ts); a refusal passed on by its code, any other answered not_found; a log line with the
// route and the outcome, never a name, an id, a path, a word of a transcript or a byte of a file.
//
// Kept free of Deno and database imports, as handler.ts is.
import { HEAD_BYTES, MAX_AUDIO_BYTES, WHOLE_BYTES, checkAudio } from '../_shared/audio-check.ts';
import { sha256Hex } from '../_shared/jpeg-check.ts';
import { AUDIO_BUCKET, audioPathParts } from '../_shared/storage-rest.ts';
import { readFinish, readLink, readMove, readPatch, readSend, readSplit, readStart, recReply } from './rec-shape.ts';
import {
  CHANGE_ERRORS,
  LINK_SECONDS,
  SESSION_ERRORS,
  bad,
  good,
  isObject,
  list,
  ok,
  refusal,
  server,
  session,
  uuid,
  type Removal,
  type SendAnswer,
  type SendOptions,
} from './send-routes.ts';

type Json = Record<string, unknown>;
type Param = string | null;

/** The routes this file serves. handler.ts sends a request here when its route is one of them. */
export const RECORDING_ROUTES: Record<string, true> = {
  'rec-list': true,
  rec: true,
  'rec-part-start': true,
  'rec-part-finish': true,
  'rec-part-update': true,
  'rec-part-move': true,
  'rec-part-delete': true,
  'rec-part-split': true,
  'rec-links': true,
  'rec-send': true,
  'rec-unsend': true,
  'rec-link': true,
  'rec-feedback': true,
};

// The caller's hashed address is last, as every student_submit function takes it. JSON goes as text cast to jsonb
// (tests/student-submit-json-params.test.js); whole numbers and booleans as text cast.
export const SQL = {
  list: 'select student_submit.rec_list($1::text, $2::uuid, $3::text) as r',
  rec: 'select student_submit.rec($1::text, $2::uuid, $3::uuid, $4::text) as r',
  start:
    'select student_submit.rec_part_start($1::text, $2::uuid, $3::uuid, $4::text, $5::text::integer, $6::text::jsonb, $7::text, $8::text::bigint, $9::uuid, $10::text) as r',
  where: 'select student_submit.rec_part_where($1::text, $2::uuid, $3::uuid, $4::text) as r',
  finish:
    'select student_submit.rec_part_finish($1::text, $2::uuid, $3::uuid, $4::text::boolean, $5::text, $6::text) as r',
  update: 'select student_submit.rec_part_update($1::text, $2::uuid, $3::uuid, $4::text::jsonb, $5::text) as r',
  move: 'select student_submit.rec_part_move($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text) as r',
  remove: 'select student_submit.rec_part_delete($1::text, $2::uuid, $3::uuid, $4::text) as r',
  split:
    'select student_submit.rec_part_split($1::text, $2::uuid, $3::uuid, $4::text::integer, $5::uuid, $6::text) as r',
  links: 'select student_submit.rec_links($1::text, $2::uuid, $3::uuid, $4::text) as r',
  send: 'select student_submit.rec_send($1::text, $2::uuid, $3::uuid, $4::text::jsonb, $5::uuid, $6::text) as r',
  unsend: 'select student_submit.rec_unsend($1::text, $2::uuid, $3::uuid, $4::text) as r',
  link: 'select student_submit.rec_link($1::text, $2::uuid, $3::uuid, $4::text, $5::uuid, $6::text) as r',
  feedback: 'select student_submit.rec_feedback($1::text, $2::uuid, $3::uuid, $4::text) as r',
};

// kind_off (2026120205): the piece takes work, but not a recording (a part, a take, a send) or not a link.
const WRITE = [...CHANGE_ERRORS, 'send_off', 'not_taking_work', 'kind_off', 'too_many'];
// Refusals each route passes on by name; any other is not_found.
export const ERRORS: Record<string, readonly string[]> = {
  'rec-list': SESSION_ERRORS,
  rec: SESSION_ERRORS,
  'rec-links': SESSION_ERRORS,
  'rec-feedback': SESSION_ERRORS,
  'rec-part-start': [...WRITE, 'work_closed', 'already_sent', 'too_many_parts', 'too_many_uploading', 'class_full'],
  'rec-part-finish': [...CHANGE_ERRORS, 'gone', 'missing', 'not_audio', 'bad_file', 'work_closed'],
  'rec-part-update': [...WRITE, 'work_closed', 'already_sent', 'not_yours', 'not_in_group'],
  'rec-part-move': [...WRITE, 'work_closed', 'already_sent'],
  'rec-part-delete': [...WRITE, 'already_sent', 'not_yours'],
  'rec-part-split': [...WRITE, 'work_closed', 'already_sent', 'not_yours', 'too_many_parts', 'bad_split', 'uploading'],
  'rec-send': [...WRITE, 'work_closed', 'already_sent', 'uploading', 'no_parts', 'revision_open', 'grading_started'],
  'rec-unsend': [...WRITE, 'work_closed', 'cannot_change', 'grading_started'],
  'rec-link': [...WRITE, 'work_closed', 'already_sent', 'revision_open', 'grading_started'],
};

/* A refusal passed on by its code: send-routes.ts's rule, without the photo send's extra fields (a part's bad_file
   names no pages). */
function refuse(r: unknown, errors: readonly string[]): Json {
  const out = refusal(r, errors);
  delete out.files;
  return out;
}

export type RecordingOptions = Pick<SendOptions, 'db' | 'store' | 'log'> & { removal: Removal };

export function makeRecordingRoutes(opts: RecordingOptions) {
  const { db, store, log } = opts;
  const { after } = opts.removal;

  /* The database's answer, rebuilt for the phone, or its refusal. */
  async function answer(route: string, sql: string, params: Param[], hash: string): Promise<SendAnswer> {
    const r = await db.call(sql, [...params, hash]);
    if (!good(r)) return ok(refuse(r, ERRORS[route]));
    return ok(recReply(route, r));
  }

  async function start(body: Json, hash: string): Promise<SendAnswer> {
    const p = readStart(body);
    if (!p) return bad();
    if (!store) return server();
    const r = await db.call(SQL.start, [...p.params, hash]);
    if (!good(r)) return ok(refuse(r, ERRORS['rec-part-start']));
    const parts = audioPathParts(r.path);
    if (r.bucket !== AUDIO_BUCKET || !parts || parts.enrollment !== p.enrollment || parts.part !== uuid(r.part_id))
      throw new TypeError('path');
    const upload = await store.signUpload(r.path as string, AUDIO_BUCKET);
    return ok({ ...recReply('rec-part-start', r), upload_url: upload });
  }

  /* The stored file at the name the database gave, read and checked: [taken, sha256 | null], or 'missing'. */
  async function checked(where: Json, enrollment: string, part: string): Promise<[boolean, string | null] | 'missing'> {
    if (!store) throw new TypeError('store');
    const parts = audioPathParts(where.path);
    if (where.bucket !== AUDIO_BUCKET || !parts || parts.enrollment !== enrollment || parts.part !== part)
      throw new TypeError('path');
    const said = Number(where.declared_bytes);
    if (!Number.isSafeInteger(said) || said < 1 || said > MAX_AUDIO_BYTES) throw new TypeError('reply');
    const whole = said <= WHOLE_BYTES;
    const read = await store.read(where.path as string, whole ? said : HEAD_BYTES, AUDIO_BUCKET, !whole);
    if (read === 'missing') return 'missing';
    if (read === 'too_large') {
      log({ route: 'rec-part-finish', outcome: 'refused', why: 'size' });
      return [false, null];
    }
    const check = checkAudio(read.bytes, where.mime);
    if (!check.ok) {
      log({ route: 'rec-part-finish', outcome: 'refused', why: check.why });
      return [false, null];
    }
    return [true, whole ? await sha256Hex(read.bytes) : null];
  }

  async function finish(body: Json, hash: string): Promise<SendAnswer> {
    const p = readFinish(body);
    if (!p) return bad();
    if (!store) return server();
    const where = await db.call(SQL.where, [p.session, p.enrollment, p.part, hash]);
    if (!good(where)) return ok(refuse(where, ERRORS['rec-part-finish']));
    const got = where.ready === true ? ([true, null] as [boolean, null]) : await checked(where, p.enrollment, p.part);
    if (got === 'missing') return ok({ ok: false, error: 'missing' });
    const r = await db.call(SQL.finish, [p.session, p.enrollment, p.part, String(got[0]), got[1], hash]);
    await after('rec-part-finish');
    if (!good(r)) return ok(refuse(r, ERRORS['rec-part-finish']));
    return ok(recReply('rec-part-finish', r));
  }

  async function links(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    const a = uuid(body.assessment_id);
    if (!s || !e || !a) return bad();
    if (!store) return server();
    const r = await db.call(SQL.links, [s, e, a, hash]);
    if (!good(r)) return ok(refuse(r, ERRORS['rec-links']));
    if (r.bucket !== AUDIO_BUCKET) throw new TypeError('bucket');
    // A split's halves play one file: its name ends in the id of the part it was recorded as (`file`).
    const items = list(r.parts).map(x => {
      const it = isObject(x) ? x : {};
      const parts = audioPathParts(it.path);
      const id = uuid(it.id);
      if (!parts || !id || parts.part !== uuid(it.file ?? it.id)) throw new TypeError('path');
      return { id, path: it.path as string };
    });
    const signed = await store.signDownloads([...new Set(items.map(i => i.path))], LINK_SECONDS, AUDIO_BUCKET);
    const out: Record<string, string> = {};
    for (const i of items) out[i.id] = signed[i.path];
    return ok({ ok: true, links: out });
  }

  /* The routes that read a piece by its id, and the part writes, through `answer`. */
  function simple(route: string, body: Json): Param[] | null {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    if (!s || !e) return null;
    if (route === 'rec-list') return [s, e];
    if (route === 'rec' || route === 'rec-unsend' || route === 'rec-feedback') {
      const a = uuid(body.assessment_id);
      return a ? [s, e, a] : null;
    }
    if (route === 'rec-part-delete') {
      const part = uuid(body.part_id);
      return part ? [s, e, part] : null;
    }
    if (route === 'rec-part-update') return readPatch(body, s, e);
    if (route === 'rec-part-move') return readMove(body, s, e);
    if (route === 'rec-part-split') return readSplit(body, s, e);
    if (route === 'rec-send') return readSend(body, s, e);
    if (route === 'rec-link') return readLink(body, s, e);
    return null;
  }

  const STATEMENT: Record<string, string> = {
    'rec-list': SQL.list,
    rec: SQL.rec,
    'rec-unsend': SQL.unsend,
    'rec-feedback': SQL.feedback,
    'rec-part-delete': SQL.remove,
    'rec-part-update': SQL.update,
    'rec-part-move': SQL.move,
    'rec-part-split': SQL.split,
    'rec-send': SQL.send,
    'rec-link': SQL.link,
  };

  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    if (!isObject(body)) return bad();
    if (route === 'rec-part-start') return start(body, hash);
    if (route === 'rec-part-finish') return finish(body, hash);
    if (route === 'rec-links') return links(body, hash);
    if (!Object.hasOwn(STATEMENT, route)) return bad();
    // A link is https only: an http one is answered so, by name, and the database is not asked.
    if (route === 'rec-link' && typeof body.url === 'string' && /^http:\/\//i.test(body.url.trim()))
      return ok({ ok: false, error: 'https_only' });
    const params = simple(route, body);
    if (!params) return bad();
    const out = await answer(route, STATEMENT[route], params, hash);
    // A part deleted, or a recording taken back, queues files: the worker runs after the answer.
    if (route === 'rec-part-delete' || route === 'rec-unsend') await after(route);
    return out;
  };
}
