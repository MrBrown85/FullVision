/**
 * The five kinds of work a piece takes, through the student-submit edge function (docs/plans/
 * student-work-card-plan.md, "Data"; migrations/2026120205_work_kinds.sql), with a stand-in database and bucket.
 *
 * The database holds every rule (student_submit._kind_off, _rec_ctx): migrations/local-test/work_kinds.py runs
 * each kind through each route on the real functions. Here: what the edge function does with the answers.
 *
 * - Every route that starts a kind of work passes kind_off on by its name, makes no link and stores nothing.
 *   file-start and original-start are among them, ready for slice D2 (Text Editor off): until then the database
 *   takes a file sent as it is, and a Word file's original, whatever the ticks say, and never answers them kind_off.
 * - A draft's save (writing-save) never answers kind_off, whatever the database says.
 * - A page says where it came from (photo, pdf or word) and that reaches the database; any other word is refused
 *   before the database is asked.
 * - `work` passes a piece's `takes` on as five answers, each true or false, beside students_send; with a
 *   database from before them it sends none.
 * - A piece with every default (no `from`, no `takes`) goes through exactly as before.
 */
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { KINDS, PAGE_FROM, SQL as SEND_SQL, pages, takes } from '../supabase/functions/student-submit/send-routes.ts';
import { SQL as WRITING_SQL } from '../supabase/functions/student-submit/writing-routes.ts';
import { SQL as KEPT_SQL } from '../supabase/functions/student-submit/kept-routes.ts';
import { SQL as ORIGINAL_SQL } from '../supabase/functions/student-submit/original-routes.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';

const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const DEVICE = 'd'.repeat(64);
const COURSE = 'c0c0c0c0-0000-4000-8000-000000000001';
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const PIECE = 'a1a1a1a1-0000-4000-8000-000000000001';
const SUB = '5b5b5b5b-0000-4000-8000-000000000001';
const FILE = 'f1f1f1f1-0000-4000-8000-000000000001';
const PART = 'b2b2b2b2-0000-4000-8000-000000000001';
const TAKE = 'd4d4d4d4-0000-4000-8000-000000000001';
const REQ = '7e7e7e7e-0000-4000-8000-000000000001';
const KIND_OFF = { ok: false, error: 'kind_off' };
const DOC = { v: 1, blocks: [{ t: 'p', c: [{ x: 'My essay.' }] }] };

function setup(answer) {
  const calls = [];
  const storeCalls = [];
  const logs = [];
  const store = new Proxy(
    {},
    {
      get: (_t, name) =>
        name === 'then'
          ? undefined
          : async (...args) => {
              storeCalls.push([name, ...args]);
              return name === 'read' ? 'missing' : 'https://storage.example/' + storeCalls.length;
            },
    },
  );
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    store,
    db: {
      call: async (sql, params) => {
        if (sql === SEND_SQL.removalBatch) return { ok: true, items: [], left: 0 };
        calls.push([sql, params]);
        return answer(sql, params);
      },
    },
    log: e => logs.push(e),
  });
  const send = async body => {
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' },
        body: JSON.stringify({ session: PHONE, enrollment_id: ME, ...body }),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { send, calls, storeCalls, logs };
}

const PAGE = { width: 900, height: 1200 };
const piece = { assessment_id: PIECE, request_id: REQ };

/* Every route that starts a kind of work, with a request the route takes. */
const STARTS = {
  'send-start': { route: 'send-start', ...piece, pages: [{ ...PAGE, from: 'photo' }] },
  replace: { route: 'replace', ...piece, pages: [{ ...PAGE, from: 'pdf' }] },
  'revise-start': { route: 'revise-start', ...piece, pages: [{ ...PAGE, from: 'photo' }] },
  'writing-send (writing alone)': { route: 'writing-send', ...piece, intent: 'new', pages: [], draft_rev: 3 },
  'writing-send (a Replace with a page)': {
    route: 'writing-send',
    ...piece,
    intent: 'replace',
    pages: [{ ...PAGE, from: 'word' }],
    draft_rev: 3,
  },
  'writing-send (a revision)': { route: 'writing-send', ...piece, intent: 'revision', pages: [], draft_rev: 3 },
  'file-start (.doc)': { route: 'file-start', ...piece, intent: 'new', kind: 'doc', bytes: 5000 },
  'file-start (Pages)': { route: 'file-start', ...piece, intent: 'replace', kind: 'pages', bytes: 5000 },
  'original-start': { route: 'original-start', submission_id: SUB, bytes: 5000 },
  'rec-part-start': {
    route: 'rec-part-start',
    ...piece,
    name: 'Intro',
    ms: 60000,
    peaks: [1, 50],
    mime: 'audio/webm',
    bytes: 500,
  },
  'rec-take-start': {
    route: 'rec-take-start',
    device: DEVICE,
    assessment_id: PIECE,
    take_id: TAKE,
    mime: 'audio/webm',
  },
  'rec-send': { route: 'rec-send', ...piece },
  'rec-link': { route: 'rec-link', ...piece, url: 'https://example.ca/my-recording' },
};

/* The recording routes that change a part already recorded: the database refuses them, by the piece's settings
   (_rec_ctx), when the piece takes neither a recording nor a link. rec-part-delete is here for its list (the
   database's delete asks nothing of the piece's settings today). */
const PART_CHANGES = {
  'rec-part-update': { route: 'rec-part-update', part_id: PART, patch: { name: 'Opening' } },
  'rec-part-move': { route: 'rec-part-move', part_id: PART, before: null },
  'rec-part-split': { route: 'rec-part-split', part_id: PART, at: 25000, request_id: REQ },
  'rec-part-delete': { route: 'rec-part-delete', part_id: PART },
  'rec-unsend': { route: 'rec-unsend', assessment_id: PIECE },
};

describe('a kind of work that is off', () => {
  for (const [name, body] of Object.entries({ ...STARTS, ...PART_CHANGES })) {
    it(name + ': kind_off is passed on, with no link made and nothing more asked', async () => {
      const t = setup(() => ({ ok: false, error: 'kind_off', secret: 'x' }));
      const r = await t.send(body);
      expect(r.status).toBe(200);
      expect(r.body).toEqual(KIND_OFF);
      expect(t.calls.length).toBe(1);
      expect(t.storeCalls).toEqual([]);
      expect(t.logs.some(l => l.route === body.route && l.outcome === 'kind_off')).toBe(true);
    });
  }

  it('a draft is never refused: writing-save does not pass kind_off on', async () => {
    const t = setup(() => ({ ok: false, error: 'kind_off' }));
    const r = await t.send({ route: 'writing-save', assessment_id: PIECE, body: DOC, base_rev: 0 });
    expect(r.body).toEqual({ ok: false, error: 'not_found' });
    // And a save the database takes is answered as it always was.
    const s = setup(() => ({ ok: true, replayed: false, rev: 1, chars: 9, saved_at: '2026-12-01T10:00:00Z' }));
    const saved = await s.send({ route: 'writing-save', assessment_id: PIECE, body: DOC, base_rev: 0 });
    expect(saved.body).toEqual({ ok: true, replayed: false, rev: 1, chars: 9, saved_at: '2026-12-01T10:00:00Z' });
    expect(s.calls[0][0]).toBe(WRITING_SQL.writingSave);
  });

  it('the routes that finish a send or read do not know kind_off (a kind is read when a send starts)', async () => {
    for (const body of [
      { route: 'send-finish', submission_id: SUB, files: [FILE] },
      { route: 'unsend', assessment_id: PIECE },
      { route: 'work' },
      { route: 'writing', assessment_id: PIECE },
      { route: 'file-links', assessment_id: PIECE },
      { route: 'rec', assessment_id: PIECE },
    ]) {
      const t = setup(() => ({ ok: false, error: 'kind_off' }));
      const r = await t.send(body);
      expect(r.body, body.route).toEqual({ ok: false, error: 'not_found' });
    }
  });
});

describe('where a page came from', () => {
  it('pages() keeps from when it is photo, pdf or word, and only the five keys', () => {
    expect(PAGE_FROM).toEqual(['photo', 'pdf', 'word']);
    for (const from of PAGE_FROM) {
      expect(pages([{ ...PAGE, bytes: 10, thumb_bytes: 5, from, path: 'x', kind: 'y' }])).toEqual([
        { ...PAGE, bytes: 10, thumb_bytes: 5, from },
      ]);
    }
    expect(pages([PAGE, { ...PAGE, from: null }, { ...PAGE, from: undefined }])).toEqual([PAGE, PAGE, PAGE]);
  });

  it('any other word, or a value that is not a word, is refused before the database', async () => {
    for (const from of ['scan', 'Photo', '', 7, true, ['photo'], { from: 'photo' }]) {
      expect(pages([{ ...PAGE, from }]), String(from)).toBe(null);
      for (const route of ['send-start', 'replace', 'revise-start']) {
        const t = setup(() => ({ ok: true }));
        const r = await t.send({ route, ...piece, pages: [{ ...PAGE, from }] });
        expect(r.status, route + ' ' + String(from)).toBe(400);
        expect(t.calls).toEqual([]);
      }
      const t = setup(() => ({ ok: true }));
      const r = await t.send({
        route: 'writing-send',
        ...piece,
        intent: 'new',
        pages: [{ ...PAGE, from }],
        draft_rev: 1,
      });
      expect(r.status).toBe(400);
      expect(t.calls).toEqual([]);
    }
  });

  it('reaches the database in p_pages, for every route that takes pages', async () => {
    const asked = [{ ...PAGE, from: 'photo' }, { ...PAGE, from: 'pdf' }, PAGE];
    for (const [route, sql, at] of [
      ['send-start', SEND_SQL.sendStart, 3],
      ['replace', SEND_SQL.replace, 3],
    ]) {
      const t = setup(() => KIND_OFF);
      await t.send({ route, ...piece, pages: asked });
      expect(t.calls[0][0]).toBe(sql);
      expect(JSON.parse(t.calls[0][1][at])).toEqual(asked);
    }
    const r = setup(() => KIND_OFF);
    await r.send({ route: 'revise-start', ...piece, pages: asked });
    expect(r.calls[0][1].some(p => typeof p === 'string' && p.startsWith('[') && JSON.parse(p).length === 3)).toBe(
      true,
    );
    expect(
      r.calls[0][1].map(p => (typeof p === 'string' && p.startsWith('[') ? JSON.parse(p) : null)).find(Boolean),
    ).toEqual(asked);
    const w = setup(() => KIND_OFF);
    await w.send({ route: 'writing-send', ...piece, intent: 'new', pages: asked, draft_rev: 2 });
    expect(w.calls[0][0]).toBe(WRITING_SQL.writingStart);
    expect(JSON.parse(w.calls[0][1][4])).toEqual(asked);
  });
});

describe("work: a piece's takes", () => {
  const entry = over => ({
    id: PIECE,
    students_send: 'photos_files',
    open: true,
    closes_on: null,
    late_now: false,
    draft: null,
    sent: null,
    sending: null,
    ...over,
  });
  const read = async assessments => {
    const t = setup(() => ({ ok: true, v: 1, send_work: true, reflect_on_feedback: false, assessments }));
    const r = await t.send({ route: 'work' });
    expect(t.calls[0][0]).toBe(SEND_SQL.work);
    return r.body.assessments;
  };

  it('is passed on as five answers, each true or false, beside students_send', async () => {
    const said = { photos: false, files: true, writing: false, recording: true, link: true };
    const [a] = await read([entry({ takes: said })]);
    expect(a.takes).toEqual(said);
    expect(a.students_send).toBe('photos_files');
    expect(Object.keys(a.takes)).toEqual(KINDS);
  });

  it('holds nothing but true or false, and nothing the database added', async () => {
    const [a] = await read([
      entry({ takes: { photos: 'yes', files: 1, writing: true, link: null, extra: 'x', path: '/etc' } }),
    ]);
    expect(a.takes).toEqual({ photos: false, files: false, writing: true, recording: false, link: false });
  });

  it('is left out when the database is from before it, or sends something that is not the five', async () => {
    for (const over of [{}, { takes: 'photos' }, { takes: null }, { takes: ['photos'] }]) {
      const [a] = await read([entry(over)]);
      expect('takes' in a).toBe(false);
      expect(a.students_send).toBe('photos_files');
    }
    expect(takes(undefined)).toEqual({});
  });
});

describe('a piece with every default goes through as before', () => {
  const path = COURSE + '/' + PIECE + '/' + ME + '/' + SUB + '/' + FILE;
  const started = {
    ok: true,
    replayed: false,
    submission_id: SUB,
    state: 'sending',
    bucket: 'student-photos',
    late: false,
    finish_by: '2026-12-01T12:00:00Z',
    files: [{ file_id: FILE, page: 1, path: path + '.jpg', thumb_path: path + '-thumb.jpg' }],
  };

  it('send-start with pages that say nothing: the same four keys to the database, a link for each file', async () => {
    const t = setup(() => started);
    const r = await t.send({ route: 'send-start', ...piece, pages: [{ ...PAGE, bytes: 100, thumb_bytes: 50 }] });
    expect(JSON.parse(t.calls[0][1][3])).toEqual([{ ...PAGE, bytes: 100, thumb_bytes: 50 }]);
    expect(r.body.ok).toBe(true);
    expect(r.body.files.length).toBe(1);
    expect(t.storeCalls.map(c => c[0])).toEqual(['signUpload', 'signUpload']);
  });

  it('file-start and original-start are answered as before when the database takes them', async () => {
    const k = setup(sql =>
      sql === KEPT_SQL.start
        ? {
            ok: true,
            replayed: false,
            submission_id: SUB,
            state: 'sending',
            late: false,
            bucket: 'work-originals',
            path: COURSE + '/' + SUB + '.doc',
          }
        : KIND_OFF,
    );
    const kept = await k.send(STARTS['file-start (.doc)']);
    expect(kept.body.ok).toBe(true);
    expect(typeof kept.body.upload_url).toBe('string');
    const o = setup(sql =>
      sql === ORIGINAL_SQL.start
        ? { ok: true, bucket: 'work-originals', path: COURSE + '/' + SUB + '.docx' }
        : KIND_OFF,
    );
    const original = await o.send(STARTS['original-start']);
    expect(original.body.ok).toBe(true);
    expect(typeof original.body.upload_url).toBe('string');
  });
});
