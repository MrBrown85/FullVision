// Write Your Work on the student's page (docs/plans/student-writing-plan.md, slice W3). The database side is
// migrations/2026112702_student_writing.sql (applied with W1): student_submit.writing, writing_save and
// writing_start.
//
//   {route: 'writing', session, enrollment_id, assessment_id}
//        -> student_submit.writing: the draft, each version sent (newest first) and, once returned, the
//           comments given on it. Reads only.
//   {route: 'writing-save', session, enrollment_id, assessment_id, body | null, base_rev}
//        -> student_submit.writing_save: the draft saved against base_rev (0: no draft yet); body null
//           deletes it. { ok, replayed, rev, chars, saved_at } or { ok, replayed, rev: 0, deleted: true }.
//           A stale base is refused as changed, with the draft as it is.
//   {route: 'writing-send', session, enrollment_id, assessment_id, intent: new | replace | revision,
//    pages: [{width, height}, …] (none for writing alone), draft_rev, note?, followed_plan?, request_id}
//        -> student_submit.writing_start: answered as send-start answers (an upload link for each page the
//           database named), and a send with pages finishes through send-finish or revise-finish. Writing
//           alone is handed in by this call: state sent, no files.
//
// The rules are send-routes.ts's, with its helpers: the session checked by the database first, and who the
// student is taken only from that; each statement named here, every value a parameter; a request of the wrong
// shape refused before the database is asked; a path given to Storage only from the database's answer, after
// its parts are checked (sendFiles); a reply rebuilt field by field from the lists in SENT
// (tests/student-submit-allow-list.test.js holds them to the SQL); a refusal passed on by its code, any other
// answered not_found; a log line with counts and never a word of the writing.
//
// THE WRITING is rebuilt by the database's own rule (public._writing_plain) both ways: on the way in, a body
// that breaks it is answered bad_writing and the database is not asked; on the way out, a body that breaks it
// is a server error. The browser builds the JSON to the rule (shared/writing-model.js), so either is a bug,
// and is logged as one. A body over 600,000 bytes or 60,000 characters is too_long before the database.
//
// Kept free of Deno and database imports, as handler.ts is.
import {
  CHANGE_ERRORS,
  SESSION_ERRORS,
  bad,
  good,
  inTurn,
  isObject,
  list,
  note,
  ok,
  pages,
  pick,
  refusal,
  sendFiles,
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
export const WRITING_ROUTES: Record<string, true> = { writing: true, 'writing-save': true, 'writing-send': true };

/** The writing's limits (decision 3 and the rule): 60,000 characters of plain text, 600,000 bytes of JSON. */
export const MAX_CHARS = 60_000;
export const MAX_BYTES = 600_000;
/** The largest request writing-save may be: a body at its limit and the rest of the request. */
export const MAX_REQUEST = 640_000;
const MAX_BLOCKS = 5000;
const MAX_RUNS = 2000;
const MAX_ITEMS = 1000;
const MAX_ROWS = 100;
const MAX_CELLS = 20;
const MAX_LINK = 2000;
/** A revision number is a Postgres integer; a version a smallint; at most 300 comments on one piece. */
const MAX_REV = 2_147_483_647;
const MAX_VERSION = 32_767;
const MAX_COMMENTS = 300;
/** A send holds at most 30 pages; writing alone, none. */
const MAX_PAGES = 30;

// The caller's hashed address is last, as every student_submit function takes it. The body goes as JSON text
// cast to jsonb (tests/student-submit-json-params.test.js); whole numbers as text cast to integer.
export const SQL = {
  writing: 'select student_submit.writing($1::text, $2::uuid, $3::uuid, $4::text) as r',
  writingSave:
    'select student_submit.writing_save($1::text, $2::uuid, $3::uuid, $4::text::jsonb, $5::text::integer, $6::text) as r',
  writingStart:
    'select student_submit.writing_start($1::text, $2::uuid, $3::uuid, $4::text, $5::text::jsonb, $6::text::integer, $7::text, $8::text, $9::uuid, $10::text) as r',
};

/* The keys passed on, level by level: exactly the SQL's (tests/student-submit-allow-list.test.js). */
export const SENT = {
  writing: ['ok', 'draft', 'sent'],
  draft: ['body', 'rev', 'chars', 'saved_at'],
  sent: ['submission_id', 'version', 'sent_at', 'body', 'chars', 'comments'],
  comment: ['start', 'end', 'text'],
  saved: ['ok', 'replayed', 'rev', 'chars', 'saved_at'],
  deleted: ['ok', 'replayed', 'rev', 'deleted'],
  // writing-send: send-start's answer, with revise-start's version and, for writing alone, the finish's.
  send: ['ok', 'replayed', 'submission_id', 'state', 'version', 'late', 'finish_by', 'sent_at', 'pages', 'files'],
};

const START_ERRORS = [
  ...CHANGE_ERRORS,
  'send_off',
  'not_taking_work',
  'expired',
  'work_closed',
  'already_sent',
  'nothing_sent',
  'cannot_change',
  'no_revision',
  'grading_started',
  'too_many_pages',
  'too_many',
  'class_full',
  // A finish, for writing alone (send_finish or revision_finish in the same call).
  'request_changed',
  // 2026112702: the draft is not at the revision the phone saved last (with the draft's rev), or is empty.
  'draft_changed',
  'no_writing',
  // 2026120205: the piece does not take writing (Text Editor off), or a page with it is of a kind that is off.
  // writing-save never answers it: a draft is always kept.
  'kind_off',
];

// Refusals each route passes on by name; any other is not_found.
export const ERRORS = {
  writing: SESSION_ERRORS,
  'writing-save': [...CHANGE_ERRORS, 'send_off', 'not_taking_work', 'too_long', 'too_many', 'changed'],
  'writing-send': START_ERRORS,
} as const;

// ── The writing's rule (public._writing_runs and _writing_plain) ────────────
// No control character, as [[:cntrl:]] under collation C finds them on live (PostgreSQL 17, measured Nov 30 2026:
// U+0000 to U+001F and U+007F to U+009F, as shared/writing-model.js has it), and no lone surrogate (jsonb cannot hold one).
const CONTROL = /[\u0000-\u001f\u007f-\u009f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
const LINK = /^(https?:\/\/|mailto:)[^\u0000-\u0020\u007f-\u009f]+$/;
const HIGHLIGHTS = ['y', 'g', 'b', 'p'];
const points = (s: string): number => [...s].length;
const only = (v: Json, keys: string[]): boolean => Object.keys(v).every(k => keys.includes(k));

class Broken extends TypeError {}
function need(test: boolean): void {
  if (!test) throw new Broken('writing');
}

/* One line's runs, rebuilt: each {x, b?, i?, u?, a?, h?, sup?, sub?}, and the line's plain text. h is a highlight
   ('y', 'g', 'b' or 'p'); sup and sub are true and never both (2026120105_writing_marks.sql). */
function runs(v: unknown): { c: Json[]; text: string } {
  need(Array.isArray(v) && v.length <= MAX_RUNS);
  const c = (v as unknown[]).map(r => {
    need(isObject(r) && only(r, ['x', 'b', 'i', 'u', 'a', 'h', 'sup', 'sub']) && typeof r.x === 'string');
    const x = r as Json;
    const text = x.x as string;
    need(points(text) >= 1 && points(text) <= MAX_CHARS && !CONTROL.test(text));
    const run: Json = { x: text };
    for (const k of ['b', 'i', 'u', 'sup', 'sub']) if (k in x) need((run[k] = x[k]) === true);
    need(!(run.sup && run.sub));
    if ('h' in x) need(HIGHLIGHTS.includes((run.h = x.h) as string));
    if ('a' in x) {
      const a = x.a;
      need(typeof a === 'string' && points(a) <= MAX_LINK && LINK.test(a) && !CONTROL.test(a));
      run.a = a;
    }
    return run;
  });
  return { c, text: c.map(r => r.x).join('') };
}

/* One block, rebuilt, and its lines of plain text. */
function block(b: unknown, lines: string[]): Json {
  need(isObject(b) && typeof b.t === 'string');
  const x = b as Json;
  if (x.t === 'p' || x.t === 'h1' || x.t === 'h2') {
    need(only(x, ['t', 'c']));
    const line = runs(x.c);
    lines.push(line.text);
    return { t: x.t, c: line.c };
  }
  if (x.t === 'ul' || x.t === 'ol') {
    need(only(x, ['t', 'items']) && Array.isArray(x.items) && x.items.length >= 1 && x.items.length <= MAX_ITEMS);
    const items = (x.items as unknown[]).map(item => {
      need(isObject(item) && only(item, ['c', 'lvl']));
      const it = item as Json;
      need(!('lvl' in it) || whole(it.lvl, 0, 3));
      const line = runs(it.c);
      lines.push(line.text);
      return 'lvl' in it ? { c: line.c, lvl: it.lvl } : { c: line.c };
    });
    return { t: x.t, items };
  }
  need(x.t === 'table' && only(x, ['t', 'rows']) && Array.isArray(x.rows));
  const rows = x.rows as unknown[];
  need(rows.length >= 1 && rows.length <= MAX_ROWS);
  const width = Array.isArray(rows[0]) ? rows[0].length : 0;
  return {
    t: 'table',
    rows: rows.map(row => {
      need(Array.isArray(row) && row.length >= 1 && row.length <= MAX_CELLS && row.length === width);
      const cells = (row as unknown[]).map(cell => {
        need(isObject(cell) && only(cell, ['c']));
        return runs((cell as Json).c);
      });
      lines.push(cells.map(cell => cell.text).join('\t'));
      return cells.map(cell => ({ c: cell.c }));
    }),
  };
}

/** The writing, rebuilt by the rule, with its length in characters (code points, as PostgreSQL's length()
    counts the plain text). Null when it breaks the rule. */
export function writing(v: unknown): { body: Json; chars: number } | null {
  try {
    need(isObject(v) && only(v, ['v', 'blocks']) && v.v === 1 && Array.isArray(v.blocks));
    const all = (v as Json).blocks as unknown[];
    need(all.length <= MAX_BLOCKS);
    const lines: string[] = [];
    const blocks = all.map(b => block(b, lines));
    return { body: { v: 1, blocks }, chars: points(lines.join('\n')) };
  } catch (e) {
    if (e instanceof Broken) return null;
    throw e;
  }
}

/* Writing the database sent: rebuilt, or thrown (a server error). */
function sentBody(v: unknown): Json {
  const w = writing(v);
  if (!w) throw new TypeError('writing');
  return w.body;
}

const count = (v: unknown, hi: number): number | null => (whole(v, 0, hi) ? v : null);

function draftReply(d: unknown): Json | null {
  if (d === null || d === undefined) return null;
  const x = isObject(d) ? d : {};
  if (!whole(x.rev, 1, MAX_REV)) throw new TypeError('draft');
  return { body: sentBody(x.body), rev: x.rev, chars: count(x.chars, MAX_CHARS), ...pick(x, ['saved_at']) };
}

function sentReply(s: unknown): Json {
  const x = isObject(s) ? s : {};
  const id = uuid(x.submission_id);
  if (!id || !whole(x.version, 1, MAX_VERSION)) throw new TypeError('sent');
  const comments = list(x.comments);
  if (comments.length > MAX_COMMENTS) throw new TypeError('comments');
  return {
    submission_id: id,
    version: x.version,
    ...pick(x, ['sent_at']),
    body: sentBody(x.body),
    chars: count(x.chars, MAX_CHARS),
    comments: comments.map(c => {
      const y = isObject(c) ? c : {};
      if (!whole(y.start, 0, MAX_CHARS) || !whole(y.end, 1, MAX_CHARS) || typeof y.text !== 'string') {
        throw new TypeError('comment');
      }
      return { start: y.start, end: y.end, text: y.text };
    }),
  };
}

/* A refusal, with the one extra field each of this file's own codes carries. */
function refused(r: unknown, errors: readonly string[]): Json {
  const out = refusal(r, errors);
  const x = isObject(r) ? r : {};
  if (out.error === 'changed') return { ...out, draft: draftReply(x.draft) };
  if (out.error === 'draft_changed') return { ...out, rev: count(x.rev, MAX_REV) };
  if (out.error === 'too_long') return { ...out, chars: count(x.chars, Number.MAX_SAFE_INTEGER), max: MAX_CHARS };
  return out;
}

/* The three ids every route takes, or null. */
function ids(body: Json): Param[] | null {
  const s = session(body);
  const e = uuid(body.enrollment_id);
  const a = uuid(body.assessment_id);
  return s && e && a ? [s, e, a] : null;
}

/* writing-send's request: the parameters between the ids and the hashed address, or null. */
function readSend(body: Json): Param[] | null {
  const intent = body.intent;
  const p = Array.isArray(body.pages) && body.pages.length === 0 ? [] : pages(body.pages);
  const n = note(body.note);
  const f = body.followed_plan;
  const plan = f == null || f === '' ? null : f === 'yes' || f === 'partly' || f === 'no' ? f : undefined;
  const r = uuid(body.request_id);
  if (intent !== 'new' && intent !== 'replace' && intent !== 'revision') return null;
  if (!p || p.length > MAX_PAGES || n === undefined || plan === undefined || !r) return null;
  if (!whole(body.draft_rev, 1, MAX_REV)) return null;
  return [intent, JSON.stringify(p), String(body.draft_rev), n, plan, r];
}

const bytes = (s: string): number => new TextEncoder().encode(s).length;

export type WritingOptions = Pick<SendOptions, 'db' | 'store' | 'log'> & {
  // The removal worker the send routes use too (handler.ts makes one): a replace can queue photos to delete.
  removal: Removal;
};

export function makeWritingRoutes(opts: WritingOptions) {
  const { db, store, log } = opts;
  const { after } = opts.removal;

  async function open(body: Json, hash: string): Promise<SendAnswer> {
    const p = ids(body);
    if (!p) return bad();
    const r = await db.call(SQL.writing, [...p, hash]);
    if (!good(r)) return ok(refused(r, ERRORS.writing));
    const sent = list(r.sent);
    if (sent.length > MAX_VERSION) throw new TypeError('sent');
    return ok({ ok: true, draft: draftReply(r.draft), sent: sent.map(sentReply) });
  }

  async function save(body: Json, hash: string): Promise<SendAnswer> {
    const p = ids(body);
    if (!p || !Object.hasOwn(body, 'body') || !whole(body.base_rev, 0, MAX_REV)) return bad();
    let text: string | null = null;
    if (body.body !== null) {
      const w = writing(body.body);
      if (!w) {
        log({ route: 'writing-save', outcome: 'bad_writing', bug: true });
        return ok({ ok: false, error: 'bad_writing' });
      }
      text = JSON.stringify(w.body);
      if (w.chars > MAX_CHARS || bytes(text) > MAX_BYTES) {
        return ok({ ok: false, error: 'too_long', chars: w.chars, max: MAX_CHARS });
      }
    }
    let r: unknown;
    try {
      r = await db.call(SQL.writingSave, [...p, text, String(body.base_rev), hash]);
    } catch (e) {
      // The database's rule refused what this one let through: a bug on one side, answered as bad_writing.
      if (!isObject(e) || e.code !== '22023') throw e;
      log({ route: 'writing-save', outcome: 'bad_writing', bug: true, chars: text ? text.length : 0 });
      return ok({ ok: false, error: 'bad_writing' });
    }
    if (!good(r)) return ok(refused(r, ERRORS['writing-save']));
    if (r.deleted === true) return ok({ ok: true, replayed: r.replayed === true, rev: 0, deleted: true });
    if (!whole(r.rev, 1, MAX_REV)) throw new TypeError('rev');
    return ok({
      ok: true,
      replayed: r.replayed === true,
      rev: r.rev,
      chars: count(r.chars, MAX_CHARS),
      ...pick(r, ['saved_at']),
    });
  }

  async function send(body: Json, hash: string): Promise<SendAnswer> {
    const p = ids(body);
    const asked = readSend(body);
    if (!p || !asked) return bad();
    if (!store) return server();
    const r = await db.call(SQL.writingStart, [...p, ...asked, hash]);
    const answer = good(r) ? await started(r, body, p) : refused(r, ERRORS['writing-send']);
    await after('writing-send');
    return ok(answer);
  }

  /* A start the database took: its links signed for any pages, after each path is checked to be this send's. */
  async function started(r: Json, body: Json, p: Param[]): Promise<Json> {
    if (!store) throw new TypeError('store');
    const submission = uuid(r.submission_id);
    if (!submission || (r.state !== 'sending' && r.state !== 'sent')) throw new TypeError('reply');
    if ('version' in r && !whole(r.version, 1, MAX_VERSION)) throw new TypeError('version');
    // A request id that belongs to a first send, answered as its replay: not this revision (as revise-start).
    if (body.intent === 'revision' && 'version' in r && (r.version as number) < 2) {
      return { ok: false, error: 'not_found' };
    }
    const files = r.state === 'sending' ? sendFiles(r, p[1] as string, p[2] as string, submission) : [];
    const links = await inTurn(files, async f => [await store.signUpload(f.path), await store.signUpload(f.thumb)]);
    return {
      ok: true,
      ...pick(r, ['replayed', 'submission_id', 'state', 'version', 'late', 'finish_by', 'sent_at', 'pages']),
      files: files.map((f, i) => ({
        file_id: f.id,
        page: f.page,
        upload_url: links[i][0],
        thumb_upload_url: links[i][1],
      })),
    };
  }

  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    if (route === 'writing') return open(body, hash);
    if (route === 'writing-save') return save(body, hash);
    if (route === 'writing-send') return send(body, hash);
    return bad();
  };
}
