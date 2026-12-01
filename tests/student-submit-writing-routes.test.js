/**
 * Write Your Work through the student-submit edge function
 * (supabase/functions/student-submit/writing-routes.ts; docs/plans/student-writing-plan.md, slice W3; the
 * functions are migrations/2026112702_student_writing.sql), with a stand-in database.
 *
 * - Each route's one statement and its parameters, the hashed address last.
 * - A request of the wrong shape is refused before the database is asked; so is writing that breaks the
 *   database's rule (bad_writing) or its limits (too_long).
 * - A draft of up to 600,000 bytes is taken by writing-save, and only there.
 * - A reply is rebuilt from the SQL's keys and the writing by its rule; a refusal passed on by its code, with
 *   its one extra field.
 * - A send with writing alone is handed in with no links; one with pages is signed as send-start signs.
 * - A log line holds no word of the writing.
 */
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { SQL as SEND_SQL } from '../supabase/functions/student-submit/send-routes.ts';
import { readFileSync } from 'node:fs';
import { MAX_CHARS, SQL, WRITING_ROUTES, writing } from '../supabase/functions/student-submit/writing-routes.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';

const makeHandler = tokensAtTheDatabase(makeRealHandler);

const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const COURSE = 'c0c0c0c0-0000-4000-8000-000000000001';
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const PIECE = 'a1a1a1a1-0000-4000-8000-000000000001';
const SUB = '5b5b5b5b-0000-4000-8000-000000000001';
const FILE = 'f1f1f1f1-0000-4000-8000-000000000001';
const REQ = '7e7e7e7e-0000-4000-8000-000000000001';
const AT = '2026-11-30T16:04:11.482913+00:00';
const WORDS = 'ZQX-SECRET-WORDS';

const DOC = {
  v: 1,
  blocks: [
    { t: 'h1', c: [{ x: 'My ' }, { x: 'Poster', b: true }] },
    {
      t: 'p',
      c: [
        { x: WORDS, i: true, u: true },
        { x: 'site', a: 'https://example.ca/x' },
      ],
    },
    { t: 'p', c: [] },
    { t: 'ul', items: [{ c: [{ x: 'one' }] }, { c: [{ x: 'two' }], lvl: 3 }] },
    { t: 'ol', items: [{ c: [{ x: 'first' }], lvl: 0 }] },
    {
      t: 'table',
      rows: [
        [{ c: [{ x: 'a' }] }, { c: [] }],
        [{ c: [{ x: 'b' }] }, { c: [{ x: 'c' }] }],
      ],
    },
  ],
};

function setup(answer, opts = {}) {
  const calls = [];
  const logs = [];
  const storeCalls = [];
  const store =
    opts.store === null
      ? null
      : {
          signUpload: async path => (storeCalls.push(['signUpload', path]), 'https://up.example/' + storeCalls.length),
          read: async () => 'missing',
          remove: async () => ({ ok: true }),
        };
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    store,
    db: {
      call: async (sql, params) => {
        if (sql === SEND_SQL.removalBatch) return { ok: true, items: [], left: 0 };
        calls.push([sql, params]);
        if (!Object.values(SQL).includes(sql)) throw new Error('unknown statement');
        return answer(params, sql);
      },
    },
    log: e => logs.push(e),
  });
  const send = async (body, raw) => {
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' },
        body: raw ?? JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { send, calls, logs, storeCalls };
}

const base = { session: PHONE, enrollment_id: ME, assessment_id: PIECE };
const saveBody = (over = {}) => ({ route: 'writing-save', ...base, body: DOC, base_rev: 0, ...over });
const sendBody = (over = {}) => ({
  route: 'writing-send',
  ...base,
  intent: 'new',
  pages: [],
  draft_rev: 3,
  request_id: REQ,
  ...over,
});

describe('the routes and their statements', () => {
  it('serves exactly writing, writing-save and writing-send', () => {
    expect(Object.keys(WRITING_ROUTES)).toEqual(['writing', 'writing-save', 'writing-send']);
  });

  it('writing: the ids and the hashed address', async () => {
    const t = setup(() => ({ ok: true, draft: null, sent: [] }));
    expect((await t.send({ route: 'writing', ...base })).body).toEqual({ ok: true, draft: null, sent: [] });
    expect(t.calls).toHaveLength(1);
    const [sql, p] = t.calls[0];
    expect(sql).toBe(SQL.writing);
    expect(p.slice(0, 3)).toEqual([PHONE, ME, PIECE]);
    expect(p[3]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('writing-save: the body as JSON text, rebuilt; base_rev as text', async () => {
    const t = setup(() => ({ ok: true, replayed: false, rev: 1, chars: 40, saved_at: AT }));
    const r = await t.send(saveBody());
    expect(r.body).toEqual({ ok: true, replayed: false, rev: 1, chars: 40, saved_at: AT });
    const [sql, p] = t.calls[0];
    expect(sql).toBe(SQL.writingSave);
    expect(JSON.parse(p[3])).toEqual(DOC);
    expect(p[4]).toBe('0');
    expect(p[5]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('writing-save: a null body deletes the draft', async () => {
    const t = setup(() => ({ ok: true, replayed: false, rev: 0, deleted: true, extra: 'LEAK' }));
    const r = await t.send(saveBody({ body: null, base_rev: 4 }));
    expect(r.body).toEqual({ ok: true, replayed: false, rev: 0, deleted: true });
    expect(t.calls[0][1][3]).toBe(null);
  });

  it('writing-send: intent, pages, draft_rev, note, plan, request id, in the function’s order', async () => {
    const t = setup(() => ({
      ok: true,
      replayed: false,
      submission_id: SUB,
      sent_at: AT,
      late: false,
      pages: 0,
      state: 'sent',
      files: [],
    }));
    const r = await t.send(sendBody({ note: 'Done', followed_plan: 'yes' }));
    expect(r.body).toEqual({
      ok: true,
      replayed: false,
      submission_id: SUB,
      state: 'sent',
      late: false,
      sent_at: AT,
      pages: 0,
      files: [],
    });
    const [sql, p] = t.calls[0];
    expect(sql).toBe(SQL.writingStart);
    expect(p.slice(0, 9)).toEqual([PHONE, ME, PIECE, 'new', '[]', '3', 'Done', 'yes', REQ]);
    expect(t.storeCalls).toEqual([]);
  });
});

describe('a request of the wrong shape never reaches the database', () => {
  const cases = [
    ['writing without a piece', { route: 'writing', session: PHONE, enrollment_id: ME }],
    [
      'writing-save without body',
      (() => {
        const b = saveBody();
        delete b.body;
        return b;
      })(),
    ],
    ['writing-save with base_rev -1', saveBody({ base_rev: -1 })],
    ['writing-save with base_rev 1.5', saveBody({ base_rev: 1.5 })],
    ['writing-send with intent other', sendBody({ intent: 'other' })],
    ['writing-send with draft_rev 0', sendBody({ draft_rev: 0 })],
    ['writing-send with no request id', sendBody({ request_id: undefined })],
    ['writing-send with 31 pages', sendBody({ pages: Array.from({ length: 31 }, () => ({ width: 10, height: 10 })) })],
    ['writing-send with a page of the wrong shape', sendBody({ pages: [{ width: -1 }] })],
    ['writing-send with a plan of maybe', sendBody({ followed_plan: 'maybe' })],
  ];
  for (const [name, body] of cases) {
    it(name, async () => {
      const t = setup(() => {
        throw new Error('asked');
      });
      const r = await t.send(body);
      expect(r).toEqual({ status: 400, body: { ok: false, error: 'bad_request' } });
      expect(t.calls).toEqual([]);
    });
  }
});

describe('the writing’s rule, as the database keeps it', () => {
  const broken = {
    'a v of 2': { v: 2, blocks: [] },
    'a key beside v and blocks': { v: 1, blocks: [], html: '<b>' },
    'a block of another kind': { v: 1, blocks: [{ t: 'img', c: [] }] },
    'a paragraph with no runs': { v: 1, blocks: [{ t: 'p' }] },
    'a run with a font': { v: 1, blocks: [{ t: 'p', c: [{ x: 'a', font: 'Comic' }] }] },
    'bold false': { v: 1, blocks: [{ t: 'p', c: [{ x: 'a', b: false }] }] },
    'an empty run': { v: 1, blocks: [{ t: 'p', c: [{ x: '' }] }] },
    'a tab in a run': { v: 1, blocks: [{ t: 'p', c: [{ x: 'a\tb' }] }] },
    'a line break in a run': { v: 1, blocks: [{ t: 'p', c: [{ x: 'a\nb' }] }] },
    'a C1 control character': { v: 1, blocks: [{ t: 'p', c: [{ x: 'a\u0085b' }] }] },
    'a lone surrogate': { v: 1, blocks: [{ t: 'p', c: [{ x: 'a\ud800' }] }] },
    'a javascript: link': { v: 1, blocks: [{ t: 'p', c: [{ x: 'a', a: 'javascript:alert(1)' }] }] },
    'a link with a space': { v: 1, blocks: [{ t: 'p', c: [{ x: 'a', a: 'https://a b' }] }] },
    'an empty list': { v: 1, blocks: [{ t: 'ul', items: [] }] },
    'a list item at level 4': { v: 1, blocks: [{ t: 'ul', items: [{ c: [], lvl: 4 }] }] },
    'a table row shorter than the first': {
      v: 1,
      blocks: [{ t: 'table', rows: [[{ c: [] }, { c: [] }], [{ c: [] }]] }],
    },
    'a table of 21 cells': { v: 1, blocks: [{ t: 'table', rows: [Array.from({ length: 21 }, () => ({ c: [] }))] }] },
    'a table with no rows': { v: 1, blocks: [{ t: 'table', rows: [] }] },
    'a cell with a colour': { v: 1, blocks: [{ t: 'table', rows: [[{ c: [], bg: 'red' }]] }] },
    '5,001 blocks': { v: 1, blocks: Array.from({ length: 5001 }, () => ({ t: 'p', c: [] })) },
  };
  for (const [name, body] of Object.entries(broken)) {
    it('refuses ' + name + ' as bad_writing, without the database, logged as a bug', async () => {
      const t = setup(() => {
        throw new Error('asked');
      });
      const r = await t.send(saveBody({ body }));
      expect(r).toEqual({ status: 200, body: { ok: false, error: 'bad_writing' } });
      expect(t.calls).toEqual([]);
      expect(t.logs).toContainEqual({ route: 'writing-save', outcome: 'bad_writing', bug: true });
    });
  }

  // Highlight, superscript and subscript (2026120102_writing_marks.sql): the fixture's marks, as the database answers them.
  const MARKS = JSON.parse(readFileSync(new URL('./fixtures/writing-rule.json', import.meta.url), 'utf-8')).marks;
  for (const g of MARKS.good) {
    it('keeps ' + g.name + ', the body unchanged, with its plain text counted', () => {
      expect(writing(g.doc)).toEqual({ body: g.doc, chars: [...g.plain].length });
    });
  }
  for (const b of MARKS.bad) {
    it('refuses ' + b.name, () => {
      expect(writing(b.doc)).toBeNull();
    });
  }

  it('counts the plain text in code points: lines by a line break, cells by a tab', () => {
    expect(writing(DOC).chars).toBe(
      [...['My Poster', WORDS + 'site', '', 'one', 'two', 'first', 'a\t', 'b\tc'].join('\n')].length,
    );
    expect(writing({ v: 1, blocks: [{ t: 'p', c: [{ x: '🙂é' }] }] }).chars).toBe(2);
  });

  it('60,000 characters fit; 60,001 are too_long before the database', async () => {
    // Two runs: one run is itself at most 60,000.
    const at = n => ({ v: 1, blocks: [{ t: 'p', c: [{ x: '🙂'.repeat(n - 1), b: true }, { x: 'é' }] }] });
    const t = setup(() => ({ ok: true, replayed: false, rev: 1, chars: MAX_CHARS, saved_at: AT }));
    expect((await t.send(saveBody({ body: at(MAX_CHARS) }))).body.ok).toBe(true);
    const over = await t.send(saveBody({ body: at(MAX_CHARS + 1) }));
    expect(over.body).toEqual({ ok: false, error: 'too_long', chars: MAX_CHARS + 1, max: MAX_CHARS });
    expect(t.calls).toHaveLength(1);
  });

  it('a 22023 from the database is bad_writing, logged as a bug with no words', async () => {
    const t = setup(() => {
      throw Object.assign(new Error('a run must be ' + WORDS), { code: '22023' });
    });
    const r = await t.send(saveBody());
    expect(r.body).toEqual({ ok: false, error: 'bad_writing' });
    expect(JSON.stringify(t.logs)).not.toContain(WORDS);
    expect(t.logs.some(l => l.bug === true)).toBe(true);
  });

  it('any other database error is a server error', async () => {
    const t = setup(() => {
      throw Object.assign(new Error('x'), { code: '40001' });
    });
    expect((await t.send(saveBody())).status).toBe(500);
  });
});

describe('the size of a request', () => {
  const big = () => ({
    v: 1,
    blocks: Array.from({ length: 2500 }, () => ({ t: 'p', c: [{ x: 'abcdefghijklmnopqrst', b: true, i: true }] })),
  });

  it('writing-save takes a draft past 120,000 characters of request', async () => {
    const t = setup(() => ({ ok: true, replayed: false, rev: 1, chars: 60000, saved_at: AT }));
    const raw = JSON.stringify(saveBody({ body: big() }));
    expect(raw.length).toBeGreaterThan(120_000);
    expect((await t.send(null, raw)).body.ok).toBe(true);
  });

  it('every other route is still held to 120,000', async () => {
    const t = setup(() => ({ ok: true, draft: null, sent: [] }));
    const raw = JSON.stringify({ route: 'writing', ...base, pad: 'x'.repeat(130_000) });
    expect(await t.send(null, raw)).toEqual({ status: 413, body: { ok: false, error: 'too_large' } });
    expect(t.calls).toEqual([]);
  });

  it('past 640,000 nothing is read', async () => {
    const t = setup(() => ({ ok: true }));
    const raw = JSON.stringify(saveBody({ pad: 'x'.repeat(650_000) }));
    expect((await t.send(null, raw)).status).toBe(413);
  });
});

describe('a reply is rebuilt from the SQL’s keys', () => {
  const leak = { made_up: 'LEAK', teacher_id: 'LEAK' };

  it('writing: the draft, each version and its comments, nothing else', async () => {
    const t = setup(() => ({
      ok: true,
      ...leak,
      draft: { body: DOC, rev: 2, chars: 40, saved_at: AT, ...leak },
      sent: [
        {
          submission_id: SUB,
          version: 1,
          sent_at: AT,
          body: DOC,
          chars: 40,
          ...leak,
          comments: [{ start: 0, end: 2, text: 'Good title', id: 'c1', ...leak }],
        },
      ],
    }));
    const r = await t.send({ route: 'writing', ...base });
    expect(r.body).toEqual({
      ok: true,
      draft: { body: DOC, rev: 2, chars: 40, saved_at: AT },
      sent: [
        {
          submission_id: SUB,
          version: 1,
          sent_at: AT,
          body: DOC,
          chars: 40,
          comments: [{ start: 0, end: 2, text: 'Good title' }],
        },
      ],
    });
  });

  it('writing the database sends that breaks the rule is a server error', async () => {
    const t = setup(() => ({
      ok: true,
      draft: { body: { v: 1, blocks: [{ t: 'p', c: [{ x: 'a', style: 'x' }] }] }, rev: 1 },
      sent: [],
    }));
    expect((await t.send({ route: 'writing', ...base })).status).toBe(500);
  });

  it('a refusal by its code and its one extra field; any other is not_found', async () => {
    const answers = [
      [
        saveBody(),
        { ok: false, error: 'changed', draft: { body: DOC, rev: 5, chars: 40, saved_at: AT, ...leak } },
        { ok: false, error: 'changed', draft: { body: DOC, rev: 5, chars: 40, saved_at: AT } },
      ],
      [saveBody(), { ok: false, error: 'changed', draft: null }, { ok: false, error: 'changed', draft: null }],
      [
        saveBody(),
        { ok: false, error: 'too_many', retry_after_s: 60, ...leak },
        { ok: false, error: 'too_many', retry_after_s: 60 },
      ],
      [
        saveBody(),
        { ok: false, error: 'too_long', chars: 70000, max: 60000 },
        { ok: false, error: 'too_long', chars: 70000, max: 60000 },
      ],
      [saveBody(), { ok: false, error: 'card_locked' }, { ok: false, error: 'card_locked' }],
      [saveBody(), { ok: false, error: 'secret_reason' }, { ok: false, error: 'not_found' }],
      [
        sendBody(),
        { ok: false, error: 'draft_changed', rev: 7, ...leak },
        { ok: false, error: 'draft_changed', rev: 7 },
      ],
      [sendBody(), { ok: false, error: 'no_writing' }, { ok: false, error: 'no_writing' }],
      [sendBody(), { ok: false, error: 'grading_started' }, { ok: false, error: 'grading_started' }],
      [
        { route: 'writing', ...base },
        { ok: false, error: 'closed' },
        { ok: false, error: 'closed' },
      ],
    ];
    for (const [body, said, want] of answers) {
      const t = setup(() => said);
      expect((await t.send(body)).body).toEqual(want);
    }
  });
});

describe('a send with writing', () => {
  const page = (sub, f) => `${COURSE}/${PIECE}/${ME}/${sub}/${f}`;

  it('with pages: one link for each page and thumbnail the database named, as send-start', async () => {
    const t = setup(() => ({
      ok: true,
      replayed: false,
      submission_id: SUB,
      state: 'sending',
      late: false,
      finish_by: AT,
      bucket: 'student-photos',
      files: [{ file_id: FILE, page: 1, path: page(SUB, FILE) + '.jpg', thumb_path: page(SUB, FILE) + '-thumb.jpg' }],
    }));
    const r = await t.send(sendBody({ pages: [{ width: 1200, height: 1600 }] }));
    expect(r.body).toEqual({
      ok: true,
      replayed: false,
      submission_id: SUB,
      state: 'sending',
      late: false,
      finish_by: AT,
      files: [{ file_id: FILE, page: 1, upload_url: 'https://up.example/1', thumb_upload_url: 'https://up.example/2' }],
    });
    expect(JSON.parse(t.calls[0][1][4])).toEqual([{ width: 1200, height: 1600 }]);
    expect(t.storeCalls.map(c => c[1])).toEqual([page(SUB, FILE) + '.jpg', page(SUB, FILE) + '-thumb.jpg']);
  });

  it('a path that is not this send’s is a server error, and no link is made', async () => {
    const other = 'e9e9e9e9-0000-4000-8000-000000000009';
    const t = setup(() => ({
      ok: true,
      submission_id: SUB,
      state: 'sending',
      bucket: 'student-photos',
      files: [
        {
          file_id: FILE,
          page: 1,
          path: `${COURSE}/${PIECE}/${other}/${SUB}/${FILE}.jpg`,
          thumb_path: `${COURSE}/${PIECE}/${other}/${SUB}/${FILE}-thumb.jpg`,
        },
      ],
    }));
    expect((await t.send(sendBody({ pages: [{ width: 10, height: 10 }] }))).status).toBe(500);
    expect(t.storeCalls).toEqual([]);
  });

  it('a revision answered with a first send’s version is not_found', async () => {
    const t = setup(() => ({ ok: true, submission_id: SUB, state: 'sent', version: 1, sent_at: AT }));
    expect((await t.send(sendBody({ intent: 'revision' }))).body).toEqual({ ok: false, error: 'not_found' });
  });

  it('a revision of writing alone carries its version', async () => {
    const t = setup(() => ({
      ok: true,
      replayed: false,
      submission_id: SUB,
      version: 2,
      sent_at: AT,
      late: true,
      pages: 0,
      state: 'sent',
      files: [],
    }));
    expect((await t.send(sendBody({ intent: 'revision' }))).body).toEqual({
      ok: true,
      replayed: false,
      submission_id: SUB,
      state: 'sent',
      version: 2,
      late: true,
      sent_at: AT,
      pages: 0,
      files: [],
    });
  });

  it('with no store, a server error and the database is not asked', async () => {
    const t = setup(() => ({ ok: true }), { store: null });
    expect((await t.send(sendBody())).status).toBe(500);
    expect(t.calls).toEqual([]);
  });
});

describe('the log', () => {
  it('holds no word of the writing, on any route', async () => {
    for (const body of [saveBody(), sendBody(), { route: 'writing', ...base }]) {
      const t = setup(() => ({
        ok: true,
        replayed: false,
        rev: 1,
        chars: 4,
        saved_at: AT,
        draft: { body: DOC, rev: 1 },
        sent: [],
        submission_id: SUB,
        state: 'sent',
      }));
      await t.send(body);
      expect(JSON.stringify(t.logs)).not.toContain(WORDS);
      expect(JSON.stringify(t.logs)).not.toContain(PHONE);
    }
  });
});
