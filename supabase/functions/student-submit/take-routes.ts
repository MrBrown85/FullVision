// A take saved to the server as it is recorded (docs/plans/audio-submissions-plan.md, "A take is saved to the server
// as it is recorded"). The database side is migrations/2026120108_recording_takes.sql: the student_submit.rec_take_*
// functions hold every rule (one take per student per piece, who may read it, the limits, 30 days). Every byte of a
// piece goes straight from the device to Storage through an upload link signed here, and back only through a
// download link signed here: the bucket student-takes is closed to every role but this function's service key.
//
// Every route but the drop carries `device`, the device's own random id (made once and kept on it, never a fingerprint):
// it goes to the database only as the SHA-256 of the enrollment and it, and says which device a take's newest piece came from, so another
// device is told the take is going on elsewhere and the same one reopening is not.
//
//   {route: 'rec-take-start', session, enrollment_id, device, assessment_id, take_id, mime, replace_take?}
//        -> rec_take_start: the take (its id is the device's). { ok, replayed, take }
//   {route: 'rec-take-links', ..., take_id, from, count, ms?: [[seq, ms], ...]}
//        -> rec_take_links; then one upload link for each name the database gave, after its parts are checked to be
//           this student's take and that piece. { ok, take, links: [{ seq, url }], landed: [[seq, bytes]], expires_at }
//   {route: 'rec-take-list', ..., assessment_id?}                  the student's unfinished takes. { ok, takes }
//   {route: 'rec-take-read', ..., take_id, from?}                  60-second download links for the pieces that
//                                                                  landed, 200 at a time. { ok, take, pieces, more }
//   {route: 'rec-take-drop', ..., take_id}                         the take deleted; then the removal worker.
//
// A piece is opaque bytes: nothing here reads, joins or checks one (the recovered take becomes a part through
// rec-part-start, where the audio checks run). Storage holds a piece to 256 KB and application/octet-stream (the
// bucket's own limits), and an upload link never overwrites a piece that landed.
//
// The rules are send-routes.ts's: the session checked by the database first, and who the student is taken only from
// that; each statement named here, every value a parameter; a request of the wrong shape refused before the database
// is asked; a path given to Storage only from the database's answer, after its parts are checked; a reply rebuilt
// field by field; a refusal passed on by its code, any other answered not_found; a log line with the route and the
// outcome only, never a name, an id, a path or a byte.
//
// Kept free of Deno and database imports, as handler.ts is.
import { isAudioType } from '../_shared/audio-check.ts';
import { sha256Hex } from '../_shared/jpeg-check.ts';
import { TAKE_BUCKET, takePathParts } from '../_shared/storage-rest.ts';
import {
  CHANGE_ERRORS,
  LINK_SECONDS,
  SESSION_ERRORS,
  bad,
  good,
  isObject,
  list,
  ok,
  plain,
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
type Param = string | null;

/** The routes this file serves. handler.ts sends a request here when its route is one of them. */
export const TAKE_ROUTES: Record<string, true> = {
  'rec-take-start': true,
  'rec-take-links': true,
  'rec-take-list': true,
  'rec-take-read': true,
  'rec-take-drop': true,
};

/** A take's pieces are numbered 0 to 1,099; names are given at most 60 at a time; at most 120 lengths a report. */
export const MAX_PIECES = 1100;
export const LINK_BATCH = 60;
const MAX_REPORT = 120;
/** A piece is 10 seconds; its length as the device says it is at most 15 (2026120108). */
const MAX_PIECE_MS = 15_000;
/** How long a device treats an upload link as good: Storage's last two hours, so a device asks again well before. */
export const UPLOAD_LINK_MS = 15 * 60 * 1000;
/** Upload links signed at once. */
const SIGN_AT_ONCE = 10;

// The caller's hashed address is last, as every student_submit function takes it. JSON goes as text cast to jsonb.
export const SQL = {
  start:
    'select student_submit.rec_take_start($1::text, $2::uuid, $3::uuid, $4::text, $5::uuid, $6::uuid, $7::text, $8::text) as r',
  links:
    'select student_submit.rec_take_links($1::text, $2::uuid, $3::uuid, $4::text::integer, $5::text::integer, $6::text::jsonb, $7::text, $8::text) as r',
  list: 'select student_submit.rec_take_list($1::text, $2::uuid, $3::uuid, $4::text, $5::text) as r',
  read: 'select student_submit.rec_take_read($1::text, $2::uuid, $3::uuid, $4::text::integer, $5::text, $6::text) as r',
  drop: 'select student_submit.rec_take_drop($1::text, $2::uuid, $3::uuid, $4::text) as r',
};

// Refusals each route passes on by name; any other is not_found.
export const ERRORS: Record<string, readonly string[]> = {
  'rec-take-start': [
    ...CHANGE_ERRORS,
    'send_off',
    'not_taking_work',
    // 2026120205: the piece takes work, but not a recording.
    'kind_off',
    'work_closed',
    'already_sent',
    'gone',
    'elsewhere',
    'take_exists',
    'too_many',
  ],
  'rec-take-links': [...CHANGE_ERRORS, 'gone', 'too_many'],
  'rec-take-list': SESSION_ERRORS,
  'rec-take-read': [...SESSION_ERRORS, 'gone'],
  'rec-take-drop': CHANGE_ERRORS,
};

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}:\d{2}|Z)$/;
const time = (v: unknown): string | null => (typeof v === 'string' && ISO.test(v) ? v : null);
const count = (v: unknown, hi: number): number => (whole(v, 0, hi) ? v : 0);
const DEVICE = /^[A-Za-z0-9-]{8,64}$/;

/** The device's id as the database is given it: the SHA-256 of the student's enrollment, ':' and the id, so a shared
    iPad, or one student in two classes, never gives two of them the same value. Null for an id of the wrong shape. */
export async function deviceHash(v: unknown, enrollment: string): Promise<string | null> {
  return typeof v === 'string' && DEVICE.test(v) ? sha256Hex(new TextEncoder().encode(enrollment + ':' + v)) : null;
}

/** A take as the page reads it, rebuilt from the keys the SQL sends. */
export function takeShape(v: unknown): Json {
  const t = isObject(v) ? v : {};
  return {
    take_id: uuid(t.take_id),
    assessment_id: uuid(t.assessment_id),
    mime: typeof t.mime === 'string' && isAudioType(t.mime) ? t.mime : null,
    started_at: time(t.started_at),
    last_at: time(t.last_at),
    pieces: count(t.pieces, MAX_PIECES),
    ms: count(t.ms, MAX_PIECES * MAX_PIECE_MS),
    landed: count(t.landed, MAX_PIECES),
    bytes: count(t.bytes, MAX_PIECES * 262_144),
    elsewhere: t.elsewhere === true,
  };
}

/* A refusal by its code; take_exists names the take it found and when it began, so the device can replace it. */
function refuse(r: unknown, errors: readonly string[]): Json {
  const out = refusal(r, errors);
  if (out.error === 'take_exists' && isObject(r)) {
    out.take_id = uuid(r.take_id);
    out.started_at = time(r.started_at);
  }
  return out;
}

/* [[seq, ms], ...]: at most 120, each piece 0 to 1,099 and 1 ms to 15 seconds. Absent is none. */
function lengths(v: unknown): string | null | undefined {
  if (v == null) return null;
  if (!Array.isArray(v) || v.length > MAX_REPORT) return undefined;
  const ok = v.every(
    x => Array.isArray(x) && x.length === 2 && whole(x[0], 0, MAX_PIECES - 1) && whole(x[1], 1, MAX_PIECE_MS),
  );
  return ok ? JSON.stringify(v) : undefined;
}

/* The names the database gave, each checked to be this student's take and the piece it says. */
function names(r: Json, enrollment: string, take: string): { seq: number; path: string }[] {
  if (r.bucket !== TAKE_BUCKET) throw new TypeError('bucket');
  return list(r.paths ?? r.pieces).map(x => {
    const it = isObject(x) ? x : {};
    const parts = takePathParts(it.path);
    if (!parts || parts.enrollment !== enrollment || parts.take !== take || parts.seq !== it.seq)
      throw new TypeError('path');
    return { seq: parts.seq, path: it.path as string };
  });
}

/* [[seq, bytes], ...] as the SQL sends what landed. */
function landed(v: unknown): number[][] {
  return list(v)
    .filter(x => Array.isArray(x) && whole(x[0], 0, MAX_PIECES - 1) && whole(x[1], 1, 262_144))
    .map(x => [(x as number[])[0], (x as number[])[1]]);
}

export type TakeOptions = Pick<SendOptions, 'db' | 'store' | 'log' | 'now'> & { removal: Removal };

export function makeTakeRoutes(opts: TakeOptions) {
  const { db, store } = opts;
  const now = opts.now || Date.now;

  async function start(body: Json, s: string, e: string, hash: string, device: string): Promise<SendAnswer> {
    const a = uuid(body.assessment_id);
    const t = uuid(body.take_id);
    const replace = body.replace_take == null ? null : uuid(body.replace_take);
    if (!a || !t || typeof body.mime !== 'string' || !isAudioType(body.mime)) return bad();
    if (body.replace_take != null && !replace) return bad();
    const r = await db.call(SQL.start, [s, e, a, body.mime, t, replace, device, hash]);
    if (!good(r)) return ok(refuse(r, ERRORS['rec-take-start']));
    return ok({ ok: true, replayed: r.replayed === true, take: takeShape(r.take) });
  }

  async function links(body: Json, s: string, e: string, hash: string, device: string): Promise<SendAnswer> {
    const t = uuid(body.take_id);
    const report = lengths(body.ms);
    if (!t || !whole(body.from, 0, MAX_PIECES) || !whole(body.count, 0, LINK_BATCH) || report === undefined)
      return bad();
    if (!store) return server();
    const r = await db.call(SQL.links, [s, e, t, String(body.from), String(body.count), report, device, hash]);
    if (!good(r)) return ok(refuse(r, ERRORS['rec-take-links']));
    const want = names(r, e, t);
    const urls: string[] = new Array(want.length);
    for (let i = 0; i < want.length; i += SIGN_AT_ONCE) {
      const lane = want.slice(i, i + SIGN_AT_ONCE);
      const got = await Promise.all(lane.map(n => store.signUpload(n.path, TAKE_BUCKET)));
      got.forEach((u, j) => (urls[i + j] = u));
    }
    return ok({
      ok: true,
      take: takeShape(r.take),
      links: want.map((n, i) => ({ seq: n.seq, url: urls[i] })),
      landed: landed(r.landed),
      expires_at: new Date(now() + UPLOAD_LINK_MS).toISOString(),
    });
  }

  async function read(body: Json, s: string, e: string, hash: string, device: string): Promise<SendAnswer> {
    const t = uuid(body.take_id);
    const from = body.from == null ? 0 : body.from;
    if (!t || !whole(from, 0, MAX_PIECES)) return bad();
    if (!store) return server();
    const r = await db.call(SQL.read, [s, e, t, String(from), device, hash]);
    if (!good(r)) return ok(refuse(r, ERRORS['rec-take-read']));
    const want = names(r, e, t);
    const sizes = new Map(list(r.pieces).map(x => [(x as Json).seq, (x as Json).bytes]));
    const signed = await store.signDownloads(
      want.map(n => n.path),
      LINK_SECONDS,
      TAKE_BUCKET,
    );
    return ok({
      ok: true,
      take: takeShape(r.take),
      pieces: want.map(n => ({ seq: n.seq, bytes: count(sizes.get(n.seq), 262_144), url: signed[n.path] })),
      more: r.more === true,
    });
  }

  async function simple(route: string, sql: string, params: Param[]): Promise<SendAnswer> {
    const r = await db.call(sql, params);
    if (!good(r)) return ok(refuse(r, ERRORS[route]));
    if (route === 'rec-take-list') return ok({ ok: true, takes: list(r.takes).map(takeShape) });
    return ok({ ok: true, dropped: plain(r.dropped) === true });
  }

  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    if (!isObject(body)) return bad();
    const s = session(body);
    const e = uuid(body.enrollment_id);
    if (!s || !e) return bad();
    if (route === 'rec-take-drop') {
      const t = uuid(body.take_id);
      if (!t) return bad();
      const out = await simple(route, SQL.drop, [s, e, t, hash]);
      // A take deleted queues its pieces: the worker runs after the answer.
      await opts.removal.after(route);
      return out;
    }
    const device = await deviceHash(body.device, e);
    if (!device) return bad();
    if (route === 'rec-take-start') return start(body, s, e, hash, device);
    if (route === 'rec-take-links') return links(body, s, e, hash, device);
    if (route === 'rec-take-read') return read(body, s, e, hash, device);
    if (route === 'rec-take-list') {
      const a = body.assessment_id == null ? null : uuid(body.assessment_id);
      if (body.assessment_id != null && !a) return bad();
      return simple(route, SQL.list, [s, e, a, device, hash]);
    }
    return bad();
  };
}
