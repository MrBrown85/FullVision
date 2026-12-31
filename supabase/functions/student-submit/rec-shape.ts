// The shapes of the recording routes (recording-routes.ts): each request read and checked before the database is
// asked, and each answer rebuilt field by field from the keys 2026120102_audio_routes.sql (git tag before-lean)
// sends, so a key
// the SQL adds is not passed on until it is named here. The database holds the rules again; a request it would
// refuse as a wrong shape (22023) is refused here first, as bad_request.
//
// Kept free of Deno and database imports, as handler.ts is.
import { MAX_AUDIO_BYTES, MAX_PART_MS, isAudioType } from '../_shared/audio-check.ts';
import { isObject, list, plain, session, uuid, whole } from './send-routes.ts';

type Json = Record<string, unknown>;
type Param = string | null;

/** A part's name: 30 characters; a transcript: 5,000 lines of 2,000 characters; a recording: 60 parts of 3 hours. */
export const MAX_NAME = 30;
const MAX_LINES = 5000;
const MAX_LINE = 2000;
const MAX_AT = 648_000_000;
const MAX_KEEP = 100;
const MAX_PEAKS = 400;
const MAX_SPEAKERS = 60;
const MAX_URL = 2000;
// Control characters, as [[:cntrl:]] under collation C finds them (U+0000 to U+001F, U+007F to U+009F).
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const URL_SHAPE = /^https:\/\/[!-~]+$/;

const points = (s: string): number => [...s].length;
const only = (v: Json, keys: string[]): boolean => Object.keys(v).every(k => keys.includes(k));

/* A name: null for none (absent, null or blank); the trimmed text when it is 1 to 30 characters with no control
   character; undefined when it is wrong. */
export function partName(v: unknown): string | null | undefined {
  if (v == null) return null;
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (!t) return null;
  return points(t) <= MAX_NAME && !CONTROL.test(t) ? t : undefined;
}

export function peaks(v: unknown): number[] | null {
  if (!Array.isArray(v) || v.length > MAX_PEAKS) return null;
  return v.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100) ? (v as number[]) : null;
}

/* Kept ranges, as the database's _rec_keep_ok takes them, without the part's length (the database knows it). */
export function keep(v: unknown): number[][] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_KEEP) return null;
  let prev = 0;
  for (const r of v) {
    if (!Array.isArray(r) || r.length !== 2 || !whole(r[0], 0, MAX_PART_MS) || !whole(r[1], 1, MAX_PART_MS))
      return null;
    if (r[0] < prev || r[1] <= r[0]) return null;
    prev = r[1];
  }
  return v as number[][];
}

export function speakers(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_SPEAKERS) return null;
  const ids = v.map(uuid);
  return ids.every(Boolean) ? (ids as string[]) : null;
}

/* The students' transcript: {lang, lines: [{at, part, text}]} and nothing else, or null for none; undefined when
   it is wrong. */
export function transcript(v: unknown): Json | null | undefined {
  if (v == null) return null;
  if (!isObject(v) || !only(v, ['lang', 'lines', 'by'])) return undefined;
  if (typeof v.lang !== 'string' || points(v.lang) < 1 || points(v.lang) > 20) return undefined;
  if (!Array.isArray(v.lines) || v.lines.length > MAX_LINES) return undefined;
  const lines: Json[] = [];
  for (const l of v.lines) {
    if (!isObject(l) || !only(l, ['at', 'part', 'text']) || !whole(l.at, 0, MAX_AT)) return undefined;
    if (typeof l.part !== 'string' || points(l.part) < 1 || points(l.part) > 40) return undefined;
    if (typeof l.text !== 'string' || points(l.text) < 1 || points(l.text) > MAX_LINE) return undefined;
    lines.push({ at: l.at, part: l.part, text: l.text });
  }
  return { lang: v.lang, lines };
}

export type Start = { enrollment: string; params: Param[] };

/** rec-part-start: the parameters before the hashed address, or null. */
export function readStart(body: Json): Start | null {
  const s = session(body);
  const e = uuid(body.enrollment_id);
  const a = uuid(body.assessment_id);
  const q = uuid(body.request_id);
  const name = partName(body.name);
  const pk = peaks(body.peaks ?? []);
  if (!s || !e || !a || !q || name === undefined || !pk) return null;
  if (!whole(body.ms, 1, MAX_PART_MS) || !whole(body.bytes, 1, MAX_AUDIO_BYTES) || !isAudioType(body.mime)) return null;
  return {
    enrollment: e,
    params: [s, e, a, name, String(body.ms), JSON.stringify(pk), body.mime, String(body.bytes), q],
  };
}

export function readFinish(body: Json): { session: string; enrollment: string; part: string } | null {
  const s = session(body);
  const e = uuid(body.enrollment_id);
  const part = uuid(body.part_id);
  return s && e && part ? { session: s, enrollment: e, part } : null;
}

export function readPatch(body: Json, s: string, e: string): Param[] | null {
  const part = uuid(body.part_id);
  const p = body.patch;
  if (!part || !isObject(p) || !Object.keys(p).length || !only(p, ['name', 'keep', 'speakers'])) return null;
  const out: Json = {};
  if ('name' in p) {
    const n = partName(p.name);
    if (n === undefined) return null;
    out.name = n;
  }
  if ('keep' in p) {
    if (!keep(p.keep)) return null;
    out.keep = p.keep;
  }
  if ('speakers' in p) {
    const sp = speakers(p.speakers);
    if (!sp) return null;
    out.speakers = sp;
  }
  return [s, e, part, JSON.stringify(out)];
}

export function readMove(body: Json, s: string, e: string): Param[] | null {
  const part = uuid(body.part_id);
  const before = body.before_id == null ? null : uuid(body.before_id);
  if (!part || (body.before_id != null && !before)) return null;
  return [s, e, part, before];
}

/** A split: the part, where in its file (whole milliseconds, at most 3 hours), and the request's id. */
export function readSplit(body: Json, s: string, e: string): Param[] | null {
  const part = uuid(body.part_id);
  const q = uuid(body.request_id);
  const at = body.at;
  if (!part || !q || typeof at !== 'number' || !Number.isInteger(at) || at < 1 || at > 10800000) return null;
  return [s, e, part, String(at), q];
}

export function readSend(body: Json, s: string, e: string): Param[] | null {
  const a = uuid(body.assessment_id);
  const q = uuid(body.request_id);
  const t = transcript(body.transcript);
  if (!a || !q || t === undefined) return null;
  return [s, e, a, t === null ? null : JSON.stringify(t), q];
}

export function readLink(body: Json, s: string, e: string): Param[] | null {
  const a = uuid(body.assessment_id);
  const q = uuid(body.request_id);
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  if (!a || !q || url.length < 12 || url.length > MAX_URL || !URL_SHAPE.test(url)) return null;
  return [s, e, a, url, q];
}

// ── Answers ─────────────────────────────────────────────────────────────────
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ids = (v: unknown): string[] =>
  list(v)
    .map(uuid)
    .filter((x): x is string => !!x);

/** The keys passed on, level by level: exactly the SQL's. */
export const SENT = {
  part: ['id', 'name', 'by', 'speakers', 'ms', 'keep', 'peaks', 'mime', 'at', 'state', 'bytes'],
  recording: [
    'ok',
    'assessment_id',
    'me',
    'parts',
    'members',
    'status',
    'sent_at',
    'sent_by',
    'can_unsend',
    'link',
    'transcript',
    'revise',
    'target_ms',
    'target_per',
    'settings',
  ],
  member: ['id', 'name', 'initials'],
  settings: [
    'takes_recording',
    'takes_link',
    'minutes',
    'per',
    'open',
    'closes_on',
    'late_now',
    'self_groups',
    'self_group_max',
  ],
  summary: ['status', 'parts', 'ms', 'last_at', 'new_from_partner'],
  send: ['ok', 'replayed', 'submission_id', 'sent_at', 'late', 'parts', 'ms'],
  link: ['ok', 'replayed', 'submission_id', 'url', 'at'],
  // mark: a level the teacher clicked at that moment (its id starts mk-, its text may be empty).
  comment: ['id', 'at', 'crit', 'text', 'mark'],
  criterion: ['id', 'name', 'level', 'modifier'],
};

function pickPlain(from: unknown, keys: string[]): Json {
  const src = isObject(from) ? from : {};
  const out: Json = {};
  for (const k of keys) if (k in src) out[k] = plain(src[k]);
  return out;
}

export function part(v: unknown): Json {
  const p = isObject(v) ? v : {};
  return {
    id: uuid(p.id),
    name: str(p.name),
    by: uuid(p.by),
    speakers: ids(p.speakers),
    ms: num(p.ms),
    keep: list(p.keep).map(r => list(r).map(num)),
    peaks: list(p.peaks).map(num),
    mime: str(p.mime),
    at: str(p.at),
    state: p.state === 'ready' ? 'ready' : 'uploading',
    bytes: num(p.bytes),
  };
}

function transcriptOut(v: unknown): Json | null {
  if (!isObject(v)) return null;
  return {
    by: v.by === 'teacher' ? 'teacher' : 'students',
    lang: str(v.lang),
    lines: list(v.lines).map(l => pickPlain(l, ['at', 'part', 'text'])),
  };
}

function recording(r: Json): Json {
  return {
    ...pickPlain(r, [
      'ok',
      'assessment_id',
      'me',
      'status',
      'sent_at',
      'sent_by',
      'can_unsend',
      'target_ms',
      'target_per',
    ]),
    parts: list(r.parts).map(part),
    members: list(r.members).map(m => pickPlain(m, SENT.member)),
    link: isObject(r.link) ? pickPlain(r.link, ['url', 'at']) : null,
    // Returned for revision and not yet sent again: its last day and what to fix.
    revise: isObject(r.revise) ? pickPlain(r.revise, ['revise_by', 'what_to_fix']) : null,
    transcript: transcriptOut(r.transcript),
    settings: pickPlain(r.settings, SENT.settings),
  };
}

/** A good answer from the database, rebuilt for the phone. */
export function recReply(route: string, r: Json): Json {
  switch (route) {
    case 'rec-list':
      return {
        ok: true,
        recordings: list(r.recordings).map(x => {
          const it = isObject(x) ? x : {};
          return {
            assessment_id: uuid(it.assessment_id),
            settings: pickPlain(it.settings, SENT.settings),
            summary: pickPlain(it.summary, SENT.summary),
          };
        }),
      };
    case 'rec':
      return recording(r);
    case 'rec-part-start':
      return {
        ok: true,
        replayed: r.replayed === true,
        part_id: uuid(r.part_id),
        finish_by: str(r.finish_by),
        part: part(r.part),
      };
    case 'rec-part-finish':
      return { ok: true, replayed: r.replayed === true, part: part(r.part) };
    case 'rec-part-update':
      return { ok: true, part: part(r.part) };
    case 'rec-part-move':
      return { ok: true, order: ids(r.order) };
    case 'rec-part-split':
      return {
        ok: true,
        replayed: r.replayed === true,
        part: part(r.part),
        second: part(r.second),
        order: ids(r.order),
      };
    case 'rec-part-delete':
      return { ok: true, deleted: r.deleted === true };
    case 'rec-send':
      return pickPlain(r, SENT.send);
    case 'rec-unsend':
      return { ok: true, unsent: r.unsent === true };
    case 'rec-link':
      return pickPlain(r, SENT.link);
    case 'rec-feedback':
      return {
        ok: true,
        returned: r.returned === true,
        comments: list(r.comments).map(c => pickPlain(c, SENT.comment)),
        criteria: list(r.criteria).map(c => pickPlain(c, SENT.criterion)),
      };
    default:
      throw new TypeError('route');
  }
}
