/**
 * Recordings through the student-submit edge function (supabase/functions/student-submit/recording-routes.ts,
 * rec-shape.ts and _shared/audio-check.ts; the database side is 2026120101_audio.sql, git tag before-lean and
 * 2026120102_audio_routes.sql), with a stand-in database and bucket.
 *
 * - The server's own look at a part's first bytes: WebM, Ogg, MP4 and M4A, MP3 (an ID3 tag or a frame), AAC (ADTS),
 *   WAV and FLAC each pass for their own types and no other; a Matroska video, text, a JPEG and a cut header do not.
 * - Each route's one statement, the hashed address last; a request of the wrong shape refused before the database.
 * - A start signs one upload link in student-audio for the name the database gave, only when that name is this
 *   student's part; a finish reads only the name `where` gives (whole, with its sha256, up to 20 MB; else its first
 *   64 KB), and tells the database whether it was taken; nothing stored is answered missing and not finished.
 * - rec-links signs 60-second links in student-audio for the names the database gave, keyed by part.
 * - Answers are rebuilt field by field; refusals pass on by name, any other is not_found.
 * - The removal worker deletes a part queued in student-audio.
 * - A log line holds no name, id, path, word of a transcript or byte.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { SQL as SEND_SQL } from '../supabase/functions/student-submit/send-routes.ts';
import { RECORDING_ROUTES, SQL } from '../supabase/functions/student-submit/recording-routes.ts';
import { audioKind, checkAudio, HEAD_BYTES } from '../supabase/functions/_shared/audio-check.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';

const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const COURSE = 'c0c0c0c0-0000-4000-8000-000000000001';
const PIECE = 'a1a1a1a1-0000-4000-8000-000000000001';
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const PARTNER = 'e1e1e1e1-0000-4000-8000-000000000002';
const PART = 'b0b0b0b0-0000-4000-8000-000000000001';
const PART2 = 'b0b0b0b0-0000-4000-8000-000000000002';
const REQ = 'f0f0f0f0-0000-4000-8000-000000000001';
const PATH = [COURSE, PIECE, ME, PART].join('/');
const sha = b => createHash('sha256').update(b).digest('hex');
const bytes = (...xs) => {
  const out = [];
  for (const x of xs) typeof x === 'string' ? out.push(...[...x].map(c => c.charCodeAt(0))) : out.push(...[].concat(x));
  while (out.length < 64) out.push(0);
  return new Uint8Array(out);
};

const FILES = {
  webm: bytes([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x84], 'webm'),
  mkv: bytes([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x88], 'matroska'),
  ogg: bytes('OggS', [0, 2]),
  mp4: bytes([0, 0, 0, 0x20], 'ftypM4A '),
  mp3: bytes([0xff, 0xfb, 0x90, 0x64]),
  id3: bytes('ID3', [4, 0, 0, 0, 0, 0x0f, 0x76]),
  aac: bytes([0xff, 0xf1, 0x50, 0x80]),
  wav: bytes('RIFF', [0x24, 0, 0, 0], 'WAVEfmt '),
  flac: bytes('fLaC', [0, 0, 0, 0x22]),
};

describe("the server's own look at a part (audio-check.ts)", () => {
  it.each([
    ['webm', 'audio/webm'],
    ['ogg', 'audio/ogg'],
    ['mp4', 'audio/mp4'],
    ['mp4', 'audio/x-m4a'],
    ['mp3', 'audio/mpeg'],
    ['id3', 'audio/mpeg'],
    ['aac', 'audio/aac'],
    ['id3', 'audio/aac'],
    ['wav', 'audio/wav'],
    ['wav', 'audio/x-wav'],
    ['wav', 'audio/wave'],
    ['flac', 'audio/flac'],
    ['flac', 'audio/x-flac'],
  ])('%s passes as %s', (file, type) => {
    expect(checkAudio(FILES[file], type).ok).toBe(true);
  });

  it('a kind passes only for its own types', () => {
    expect(checkAudio(FILES.ogg, 'audio/webm')).toEqual({ ok: false, why: 'kind' });
    expect(checkAudio(FILES.wav, 'audio/mpeg')).toEqual({ ok: false, why: 'kind' });
    expect(checkAudio(FILES.mp3, 'audio/aac')).toEqual({ ok: false, why: 'kind' });
    expect(checkAudio(FILES.webm, 'video/webm')).toEqual({ ok: false, why: 'type' });
  });

  it('refuses a Matroska file, text, a JPEG, a cut header and an empty file', () => {
    expect(audioKind(FILES.mkv)).toBe(null);
    expect(audioKind(bytes('hello, this is not a recording'))).toBe(null);
    expect(audioKind(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe(null);
    expect(audioKind(new Uint8Array([0x1a, 0x45, 0xdf]))).toBe(null);
    expect(audioKind(new Uint8Array(0))).toBe(null);
    expect(audioKind(bytes('RIFF', [0, 0, 0, 0], 'AVI '))).toBe(null);
    expect(audioKind(bytes('OggS', [1]))).toBe(null);
  });
});

function setup(answer, opts = {}) {
  const calls = [];
  const logs = [];
  const storeCalls = [];
  const stored = opts.stored || {};
  const store = {
    signUpload: async (path, bucket) => (storeCalls.push(['signUpload', path, bucket]), 'https://up.example/1'),
    signDownloads: async (paths, seconds, bucket) => (
      storeCalls.push(['signDownloads', paths, seconds, bucket]),
      Object.fromEntries(paths.map(p => [p, 'https://x.supabase.co/storage/v1/object/sign/' + bucket + '/' + p]))
    ),
    read: async (path, max, bucket, head) => {
      storeCalls.push(['read', path, max, bucket, !!head]);
      const b = stored[path];
      if (!b) return 'missing';
      if (b.length > max) return head ? { bytes: b.slice(0, max) } : 'too_large';
      return { bytes: b };
    },
    remove: async (paths, bucket) => storeCalls.push(['remove', paths, bucket]),
  };
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    store,
    db: {
      call: async (sql, params) => {
        if (sql === SEND_SQL.removalBatch)
          return opts.removal
            ? opts.removal.shift() || { ok: true, items: [], left: 0 }
            : { ok: true, items: [], left: 0 };
        if (sql === SEND_SQL.removalDone) return { ok: true, gone: params[0].split(',').length };
        calls.push([sql, params]);
        if (!Object.values(SQL).includes(sql)) throw new Error('unknown statement');
        return answer(params, sql);
      },
    },
    log: e => logs.push(e),
  });
  const send = async body => {
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://fullvision.ca',
          'cf-connecting-ip': '203.0.113.7',
        },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { calls, logs, storeCalls, send };
}

const A_PART = {
  id: PART,
  name: 'Intro',
  by: ME,
  speakers: [ME],
  ms: 60000,
  keep: [[0, 60000]],
  peaks: [1, 50],
  mime: 'audio/webm',
  at: '2026-12-01T05:00:00Z',
  state: 'uploading',
  bytes: 500,
};
const STARTED = {
  ok: true,
  replayed: false,
  part_id: PART,
  bucket: 'student-audio',
  path: PATH,
  finish_by: '2026-12-01T07:00:00Z',
  part: A_PART,
};
const START_BODY = {
  route: 'rec-part-start',
  session: PHONE,
  enrollment_id: ME,
  assessment_id: PIECE,
  name: 'Intro',
  ms: 60000,
  peaks: [1, 50],
  mime: 'audio/webm',
  bytes: 500,
  request_id: REQ,
};

describe('the routes', () => {
  it('are the thirteen', () => {
    expect(Object.keys(RECORDING_ROUTES).sort()).toEqual([
      'rec',
      'rec-feedback',
      'rec-link',
      'rec-links',
      'rec-list',
      'rec-part-delete',
      'rec-part-finish',
      'rec-part-move',
      'rec-part-split',
      'rec-part-start',
      'rec-part-update',
      'rec-send',
      'rec-unsend',
    ]);
  });

  it('rec-part-start: one statement, then one upload link in student-audio for the name the database gave', async () => {
    const t = setup(() => STARTED);
    const r = await t.send(START_BODY);
    expect(r.body).toEqual({
      ok: true,
      replayed: false,
      part_id: PART,
      finish_by: STARTED.finish_by,
      part: A_PART,
      upload_url: 'https://up.example/1',
    });
    expect(t.calls).toEqual([
      [SQL.start, [PHONE, ME, PIECE, 'Intro', '60000', '[1,50]', 'audio/webm', '500', REQ, expect.any(String)]],
    ]);
    expect(t.storeCalls).toEqual([['signUpload', PATH, 'student-audio']]);
  });

  it("rec-part-start: a name that is not this student's part is a server error, and nothing is signed", async () => {
    const t = setup(() => ({ ...STARTED, path: [COURSE, PIECE, PARTNER, PART].join('/') }));
    expect((await t.send(START_BODY)).status).toBe(500);
    expect(t.storeCalls).toEqual([]);
  });

  it('rec-part-start: the wrong shape is refused before the database', async () => {
    const t = setup(() => STARTED);
    for (const bad of [
      { ms: 0 },
      { ms: 10_800_001 },
      { bytes: 104_857_601 },
      { mime: 'audio/webm;codecs=opus' },
      { mime: 'video/mp4' },
      { peaks: new Array(401).fill(1) },
      { peaks: [101] },
      { name: 'x'.repeat(31) },
      { name: 'a\tb' },
      { request_id: 'x' },
    ]) {
      expect((await t.send({ ...START_BODY, ...bad })).body.error).toBe('bad_request');
    }
    expect(t.calls).toEqual([]);
  });

  it('rec-part-start: refusals pass on by name; any other is not_found', async () => {
    for (const [error, said] of [
      ['too_many_parts', 'too_many_parts'],
      ['already_sent', 'already_sent'],
      ['class_full', 'class_full'],
      ['weird', 'not_found'],
    ]) {
      const t = setup(() => ({ ok: false, error }));
      expect((await t.send(START_BODY)).body).toEqual({ ok: false, error: said });
    }
  });

  const WHERE = { ok: true, ready: false, bucket: 'student-audio', path: PATH, mime: 'audio/webm', declared_bytes: 64 };
  const finishBody = { route: 'rec-part-finish', session: PHONE, enrollment_id: ME, part_id: PART };

  it('rec-part-finish: a small file is read whole from the name `where` gives, checked, and finished with its sha256', async () => {
    const t = setup(
      (p, sql) => (sql === SQL.where ? WHERE : { ok: true, replayed: false, part: { ...A_PART, state: 'ready' } }),
      {
        stored: { [PATH]: FILES.webm },
      },
    );
    const r = await t.send(finishBody);
    expect(r.body.part.state).toBe('ready');
    expect(t.storeCalls).toEqual([['read', PATH, 64, 'student-audio', false]]);
    expect(t.calls[1]).toEqual([SQL.finish, [PHONE, ME, PART, 'true', sha(FILES.webm), expect.any(String)]]);
  });

  it('rec-part-finish: a file over 20 MB is read by its first 64 KB, and finished with no sha256', async () => {
    const t = setup(
      (p, sql) => (sql === SQL.where ? { ...WHERE, declared_bytes: 50_000_000 } : { ok: true, part: A_PART }),
      {
        stored: { [PATH]: FILES.webm },
      },
    );
    await t.send(finishBody);
    expect(t.storeCalls).toEqual([['read', PATH, HEAD_BYTES, 'student-audio', true]]);
    expect(t.calls[1]).toEqual([SQL.finish, [PHONE, ME, PART, 'true', null, expect.any(String)]]);
  });

  it('rec-part-finish: bytes that are not audio of its type are finished as not taken, logged without a name', async () => {
    const t = setup((p, sql) => (sql === SQL.where ? WHERE : { ok: false, error: 'not_audio' }), {
      stored: { [PATH]: FILES.ogg },
    });
    const r = await t.send(finishBody);
    expect(r.body).toEqual({ ok: false, error: 'not_audio' });
    expect(t.calls[1]).toEqual([SQL.finish, [PHONE, ME, PART, 'false', null, expect.any(String)]]);
    const said = JSON.stringify(t.logs);
    expect(said).toMatch(/"why":"kind"/);
    expect(said).not.toContain(PART);
    expect(said).not.toContain(COURSE);
  });

  it('rec-part-finish: a file larger than said is not taken', async () => {
    const t = setup(
      (p, sql) => (sql === SQL.where ? { ...WHERE, declared_bytes: 10 } : { ok: false, error: 'bad_file' }),
      {
        stored: { [PATH]: FILES.webm },
      },
    );
    expect((await t.send(finishBody)).body).toEqual({ ok: false, error: 'bad_file' });
    expect(t.calls[1][1][3]).toBe('false');
  });

  it('rec-part-finish: nothing stored yet is missing, and the database is not asked to finish', async () => {
    const t = setup(() => WHERE);
    expect((await t.send(finishBody)).body).toEqual({ ok: false, error: 'missing' });
    expect(t.calls.map(c => c[0])).toEqual([SQL.where]);
  });

  it("rec-part-finish: a name that is not this student's part is a server error, and nothing is read", async () => {
    const t = setup(() => ({ ...WHERE, path: [COURSE, PIECE, PARTNER, PART].join('/') }));
    expect((await t.send(finishBody)).status).toBe(500);
    expect(t.storeCalls).toEqual([]);
  });

  it('rec-part-finish: a part already ready is finished again with nothing read', async () => {
    const t = setup((p, sql) =>
      sql === SQL.where ? { ok: true, ready: true } : { ok: true, replayed: true, part: A_PART },
    );
    expect((await t.send(finishBody)).body.replayed).toBe(true);
    expect(t.storeCalls).toEqual([]);
  });

  it('rec-links: 60-second links in student-audio for the names the database gave, keyed by part', async () => {
    const other = [COURSE, PIECE, PARTNER, PART2].join('/');
    const t = setup(() => ({
      ok: true,
      bucket: 'student-audio',
      parts: [
        { id: PART, path: PATH, mime: 'audio/webm' },
        { id: PART2, path: other, mime: 'audio/ogg' },
      ],
    }));
    const r = await t.send({ route: 'rec-links', session: PHONE, enrollment_id: ME, assessment_id: PIECE });
    expect(Object.keys(r.body.links)).toEqual([PART, PART2]);
    expect(t.storeCalls).toEqual([['signDownloads', [PATH, other], 60, 'student-audio']]);
  });

  it('rec-links: a name whose part is not its id is a server error', async () => {
    const t = setup(() => ({ ok: true, bucket: 'student-audio', parts: [{ id: PART2, path: PATH }] }));
    expect((await t.send({ route: 'rec-links', session: PHONE, enrollment_id: ME, assessment_id: PIECE })).status).toBe(
      500,
    );
  });

  it("rec-links: a split's halves play one file: one link, given to both parts", async () => {
    const t = setup(() => ({
      ok: true,
      bucket: 'student-audio',
      parts: [
        { id: PART, path: PATH, mime: 'audio/webm', file: PART },
        { id: PART2, path: PATH, mime: 'audio/webm', file: PART },
      ],
    }));
    const r = await t.send({ route: 'rec-links', session: PHONE, enrollment_id: ME, assessment_id: PIECE });
    expect(Object.keys(r.body.links)).toEqual([PART, PART2]);
    expect(r.body.links[PART]).toBe(r.body.links[PART2]);
    expect(t.storeCalls).toEqual([['signDownloads', [PATH], 60, 'student-audio']]);
  });

  it('rec-links: a name that is not the file the database says is a server error, and nothing is signed', async () => {
    const t = setup(() => ({ ok: true, bucket: 'student-audio', parts: [{ id: PART2, path: PATH, file: PART2 }] }));
    const body = { route: 'rec-links', session: PHONE, enrollment_id: ME, assessment_id: PIECE };
    expect((await t.send(body)).status).toBe(500);
    expect(t.storeCalls).toEqual([]);
  });

  const SPLIT_BODY = {
    route: 'rec-part-split',
    session: PHONE,
    enrollment_id: ME,
    part_id: PART,
    at: 25000,
    request_id: REQ,
  };
  const SPLIT = {
    ok: true,
    replayed: false,
    part: { ...A_PART, keep: [[0, 25000]] },
    second: { ...A_PART, id: PART2, name: null, keep: [[25000, 60000]] },
    order: [PART, PART2],
    path: PATH,
  };

  it('rec-part-split: one statement, the moment as a whole number, the answer rebuilt field by field', async () => {
    const t = setup(() => SPLIT);
    const r = await t.send(SPLIT_BODY);
    expect(r.body).toEqual({
      ok: true,
      replayed: false,
      part: { ...A_PART, keep: [[0, 25000]] },
      second: { ...A_PART, id: PART2, name: null, keep: [[25000, 60000]] },
      order: [PART, PART2],
    });
    expect(t.calls).toEqual([[SQL.split, [PHONE, ME, PART, '25000', REQ, expect.any(String)]]]);
    // Nothing is uploaded, read or signed: the second half plays the file already stored.
    expect(t.storeCalls).toEqual([]);
  });

  it('rec-part-split: the wrong shape is refused before the database', async () => {
    const t = setup(() => SPLIT);
    for (const bad of [
      { at: 0 },
      { at: 10_800_001 },
      { at: 1.5 },
      { at: '25000' },
      { at: undefined },
      { request_id: 'x' },
      { request_id: undefined },
      { part_id: 'x' },
    ]) {
      expect((await t.send({ ...SPLIT_BODY, ...bad })).body.error).toBe('bad_request');
    }
    expect(t.calls).toEqual([]);
  });

  it('rec-part-split: refusals pass on by name; any other is not_found', async () => {
    for (const [error, said] of [
      ['bad_split', 'bad_split'],
      ['not_yours', 'not_yours'],
      ['already_sent', 'already_sent'],
      ['work_closed', 'work_closed'],
      ['too_many_parts', 'too_many_parts'],
      ['uploading', 'uploading'],
      ['weird', 'not_found'],
    ]) {
      const t = setup(() => ({ ok: false, error }));
      // work_closed carries its last day, as every route's does.
      expect((await t.send(SPLIT_BODY)).body).toMatchObject({ ok: false, error: said });
    }
  });

  it('rec-part-update, -move and -delete: one statement each, the wrong shape refused first', async () => {
    const t = setup((p, sql) =>
      sql === SQL.update
        ? { ok: true, part: A_PART }
        : sql === SQL.move
          ? { ok: true, order: [PART2, PART] }
          : { ok: true, deleted: true },
    );
    const base = { session: PHONE, enrollment_id: ME, part_id: PART };
    const u = await t.send({
      ...base,
      route: 'rec-part-update',
      patch: { name: ' Opening ', keep: [[0, 500]], speakers: [ME, PARTNER] },
    });
    expect(u.body).toEqual({ ok: true, part: A_PART });
    expect(t.calls[0]).toEqual([
      SQL.update,
      [
        PHONE,
        ME,
        PART,
        JSON.stringify({ name: 'Opening', keep: [[0, 500]], speakers: [ME, PARTNER] }),
        expect.any(String),
      ],
    ]);
    expect((await t.send({ ...base, route: 'rec-part-move', before_id: PART2 })).body.order).toEqual([PART2, PART]);
    expect((await t.send({ ...base, route: 'rec-part-move', before_id: null })).body.ok).toBe(true);
    expect((await t.send({ ...base, route: 'rec-part-delete' })).body).toEqual({ ok: true, deleted: true });
    const n = t.calls.length;
    for (const bad of [
      { route: 'rec-part-update', patch: {} },
      { route: 'rec-part-update', patch: { colour: 1 } },
      { route: 'rec-part-update', patch: { keep: [[5, 1]] } },
      {
        route: 'rec-part-update',
        patch: {
          keep: [
            [0, 10],
            [5, 20],
          ],
        },
      },
      { route: 'rec-part-update', patch: { speakers: ['x'] } },
      { route: 'rec-part-move', before_id: 'x' },
      { route: 'rec-part-delete', part_id: 'x' },
    ]) {
      expect((await t.send({ ...base, ...bad })).body.error).toBe('bad_request');
    }
    expect(t.calls.length).toBe(n);
  });

  it('rec-send: the transcript is checked and sent as JSON text, by-less; a bad one is refused first', async () => {
    const SENT = {
      ok: true,
      replayed: false,
      submission_id: PART2,
      sent_at: 'x',
      late: false,
      parts: 2,
      ms: 9000,
      extra: 'no',
    };
    const t = setup(() => SENT);
    const body = { route: 'rec-send', session: PHONE, enrollment_id: ME, assessment_id: PIECE, request_id: REQ };
    const tr = { by: 'students', lang: 'en', lines: [{ at: 0, part: PART, text: 'We are here.' }] };
    const r = await t.send({ ...body, transcript: tr });
    expect(r.body).toEqual({
      ok: true,
      replayed: false,
      submission_id: PART2,
      sent_at: 'x',
      late: false,
      parts: 2,
      ms: 9000,
    });
    expect(t.calls[0]).toEqual([
      SQL.send,
      [PHONE, ME, PIECE, JSON.stringify({ lang: 'en', lines: tr.lines }), REQ, expect.any(String)],
    ]);
    await t.send(body);
    expect(t.calls[1][1][3]).toBe(null);
    for (const bad of [
      { lang: '', lines: [] },
      { lang: 'en', lines: [{ at: -1, part: 'p', text: 'x' }] },
      { lang: 'en', lines: [], x: 1 },
    ]) {
      expect((await t.send({ ...body, transcript: bad })).body.error).toBe('bad_request');
    }
    expect(t.calls.length).toBe(2);
    expect(JSON.stringify(t.logs)).not.toContain('We are here');
  });

  it('rec-link: http or https only, trimmed', async () => {
    const t = setup(() => ({ ok: true, replayed: false, submission_id: PART2, url: 'https://example.com/a', at: 'x' }));
    const body = { route: 'rec-link', session: PHONE, enrollment_id: ME, assessment_id: PIECE, request_id: REQ };
    expect((await t.send({ ...body, url: '  https://example.com/a ' })).body.url).toBe('https://example.com/a');
    expect(t.calls[0][1][3]).toBe('https://example.com/a');
    expect((await t.send({ ...body, url: 'http://example.com/a' })).body).toEqual({ ok: false, error: 'https_only' });
    for (const url of ['javascript:alert(1)', 'https://a b.com', 'ftp://example.com', 'https://x', 7]) {
      expect((await t.send({ ...body, url })).body.error).toBe('bad_request');
    }
    expect(t.calls.length).toBe(1);
  });

  it('rec and rec-feedback: answers rebuilt field by field', async () => {
    const REC = {
      ok: true,
      assessment_id: PIECE,
      me: ME,
      parts: [{ ...A_PART, secret: 'no' }],
      members: [{ id: ME, name: 'Cece', initials: 'CT', email: 'no' }],
      status: 'draft',
      sent_at: null,
      sent_by: null,
      can_unsend: false,
      link: null,
      transcript: null,
      target_ms: 300000,
      target_per: 'all',
      settings: { takes_recording: true, open: true, hidden: 'no' },
      path: 'no',
    };
    const t = setup((p, sql) =>
      sql === SQL.rec
        ? REC
        : {
            ok: true,
            returned: true,
            comments: [{ id: 'a', at: 1, crit: null, text: 'Good', rev: 9, mark: false }],
            criteria: [],
          },
    );
    const r = (await t.send({ route: 'rec', session: PHONE, enrollment_id: ME, assessment_id: PIECE })).body;
    expect(r.parts).toEqual([A_PART]);
    expect(r.members).toEqual([{ id: ME, name: 'Cece', initials: 'CT' }]);
    expect(r.settings).toEqual({ takes_recording: true, open: true });
    expect(r).not.toHaveProperty('path');
    const f = (await t.send({ route: 'rec-feedback', session: PHONE, enrollment_id: ME, assessment_id: PIECE })).body;
    expect(f.comments).toEqual([{ id: 'a', at: 1, crit: null, text: 'Good', mark: false }]);
  });

  it('every route needs a session and an enrollment, and the database is not asked', async () => {
    const t = setup(() => ({ ok: true }));
    for (const route of Object.keys(RECORDING_ROUTES)) {
      expect((await t.send({ route, enrollment_id: ME, assessment_id: PIECE, part_id: PART })).body.error).toBe(
        'bad_request',
      );
      expect((await t.send({ route, session: PHONE, assessment_id: PIECE, part_id: PART })).body.error).toBe(
        'bad_request',
      );
    }
    expect(t.calls).toEqual([]);
  });

  it('the removal worker deletes a part queued in student-audio, after rec-part-delete', async () => {
    const t = setup(() => ({ ok: true, deleted: true }), {
      removal: [{ ok: true, items: [{ id: 7, bucket: 'student-audio', path: PATH }], left: 0 }],
    });
    await t.send({ route: 'rec-part-delete', session: PHONE, enrollment_id: ME, part_id: PART });
    expect(t.storeCalls).toEqual([['remove', [PATH], 'student-audio']]);
  });
});
