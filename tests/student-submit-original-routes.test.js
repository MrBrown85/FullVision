/**
 * The Word file a piece of writing came from, kept for the teacher (Colin, Dec 1 2026), through the student-submit
 * edge function (supabase/functions/student-submit/original-routes.ts, _shared/docx-check.ts; the database side is
 * 2026113001_word_files.sql, git tag before-lean), with a stand-in database and bucket.
 *
 * - The server's own look at the bytes: real Word files from Mac and Windows Word pass; a .docm, a macro-enabled
 *   type renamed .docx, a Pages file, an older .doc or an encrypted file (OLE), a cut zip, an empty file and one
 *   over 20 MB do not.
 * - Each route's one statement, the hashed address last for a student; a teacher only through Auth and the
 *   database, every other token 401 before the database is asked.
 * - A start signs one upload link in work-originals for the name the database gave, only when that name is the
 *   submission's; a finish reads only the name `where` gives, and tells the database the measured size and sha256,
 *   or that it was refused; nothing stored is answered missing and the database is not asked to finish.
 * - A link downloads (download=<piece - student>.docx) and lives 60 seconds.
 * - The removal worker deletes an original queued in work-originals.
 * - A log line holds no name, id, path or byte.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { SQL as SEND_SQL } from '../supabase/functions/student-submit/send-routes.ts';
import { ORIGINAL_ROUTES, SQL, fileName } from '../supabase/functions/student-submit/original-routes.ts';
import { inspectDocx } from '../supabase/functions/_shared/docx-check.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';

runInThisContext(readFileSync(new URL('../vendor/fflate/fflate.min.js', import.meta.url), 'utf-8'));
const fflate = globalThis.fflate;

const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const COURSE = 'c0c0c0c0-0000-4000-8000-000000000001';
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const SUB = '5b5b5b5b-0000-4000-8000-000000000001';
const OTHER = '5b5b5b5b-0000-4000-8000-000000000002';
const TEACHER = '7a7a7a7a-0000-4000-8000-000000000001';
const TOKEN = 'teacher-token-' + 'x'.repeat(30);
const PATH = COURSE + '/' + SUB + '.docx';

const fixture = name => new Uint8Array(readFileSync(new URL(`./fixtures/docx/${name}`, import.meta.url)));
const enc = s => new TextEncoder().encode(s);
const TYPES =
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const zip = (parts, types = TYPES) => fflate.zipSync({ '[Content_Types].xml': enc(types), ...parts });
const WORD = zip({ 'word/document.xml': enc('<w:document/>') });
const sha = b => createHash('sha256').update(b).digest('hex');

describe("the server's own look at a Word file (docx-check.ts)", () => {
  it.each([
    'mac-word-letter.docx',
    'mac-word-tracked.docx',
    'windows/tables.docx',
    'windows/footnotes.docx',
    'windows/strict-format.docx',
  ])('%s is a Word document', async name => {
    expect(await inspectDocx(fixture(name))).toEqual({ ok: true });
  });

  it('refuses macros, by the part or by the type, whatever the name', async () => {
    expect(await inspectDocx(zip({ 'word/document.xml': enc('x'), 'word/vbaProject.bin': enc('x') }))).toEqual({
      ok: false,
      why: 'macros',
    });
    const docm = zip(
      { 'word/document.xml': enc('x') },
      TYPES.replace('document.main+xml', 'document.macroEnabled.main+xml'),
    );
    expect(await inspectDocx(docm)).toEqual({ ok: false, why: 'macros' });
  });

  it('refuses a Pages file, another Office file, an OLE file (an older .doc, or encrypted), a cut zip and sizes', async () => {
    expect((await inspectDocx(fflate.zipSync({ 'Index/Document.iwa': enc('x') }))).why).toBe('not_word');
    expect((await inspectDocx(zip({ 'ppt/presentation.xml': enc('x') }))).why).toBe('not_word');
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
    expect((await inspectDocx(ole)).why).toBe('not_zip');
    expect((await inspectDocx(WORD.slice(0, WORD.length - 30))).ok).toBe(false);
    expect((await inspectDocx(new Uint8Array(0))).why).toBe('size');
    expect((await inspectDocx(new Uint8Array(20 * 1024 * 1024 + 1))).why).toBe('size');
  });

  it("refuses a template's or a glossary's main part (not a document)", async () => {
    const dotx = zip({ 'word/document.xml': enc('x') }, TYPES.replace('document.main+xml', 'template.main+xml'));
    expect((await inspectDocx(dotx)).why).toBe('not_word');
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
      Object.fromEntries(
        paths.map(p => [p, 'https://x.supabase.co/storage/v1/object/sign/' + bucket + '/' + p + '?token=t']),
      )
    ),
    read: async (path, max, bucket) => (
      storeCalls.push(['read', path, bucket]),
      stored[path] ? { bytes: stored[path] } : 'missing'
    ),
    remove: async (paths, bucket) => storeCalls.push(['remove', paths, bucket]),
  };
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    store,
    whoIs: async t => (t === TOKEN ? TEACHER : null),
    db: {
      call: async (sql, params) => {
        if (sql === SEND_SQL.removalBatch)
          return opts.removal
            ? opts.removal.shift() || { ok: true, items: [], left: 0 }
            : { ok: true, items: [], left: 0 };
        if (sql === SEND_SQL.removalDone) return { ok: true, gone: params[0].split(',').length };
        if (sql === SEND_SQL.isTeacher) return params[0] === TEACHER;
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

const START = { ok: true, bucket: 'work-originals', path: PATH, finish_by: '2026-12-01T05:00:00Z' };

describe('the routes', () => {
  it('are the five', () => {
    expect(Object.keys(ORIGINAL_ROUTES).sort()).toEqual([
      'original-finish',
      'original-start',
      'teacher-original-finish',
      'teacher-original-link',
      'teacher-original-start',
    ]);
  });

  it("original-start: the student's start, then one upload link in work-originals for the database's name", async () => {
    const t = setup(() => START);
    const r = await t.send({
      route: 'original-start',
      session: PHONE,
      enrollment_id: ME,
      submission_id: SUB,
      bytes: 15795,
    });
    expect(r.body).toEqual({ ok: true, upload_url: 'https://up.example/1', finish_by: START.finish_by });
    expect(t.calls).toEqual([[SQL.start, [PHONE, ME, SUB, '15795', expect.any(String)]]]);
    expect(t.storeCalls).toEqual([['signUpload', PATH, 'work-originals']]);
  });

  it("original-start: a name that is not this submission's is a server error, and nothing is signed", async () => {
    const t = setup(() => ({ ...START, path: COURSE + '/' + OTHER + '.docx' }));
    const r = await t.send({
      route: 'original-start',
      session: PHONE,
      enrollment_id: ME,
      submission_id: SUB,
      bytes: 10,
    });
    expect(r.status).toBe(500);
    expect(t.storeCalls).toEqual([]);
  });

  it('original-start: a request of the wrong shape is refused before the database (no size, over 20 MB, a bad id)', async () => {
    const t = setup(() => START);
    for (const bad of [{}, { bytes: 0 }, { bytes: 20 * 1024 * 1024 + 1 }, { bytes: 10, submission_id: 'x' }]) {
      const r = await t.send({
        route: 'original-start',
        session: PHONE,
        enrollment_id: ME,
        submission_id: SUB,
        ...bad,
      });
      expect(r.body.error).toBe('bad_request');
    }
    expect(t.calls).toEqual([]);
  });

  it('original-start: refusals pass on by name; any other is not_found', async () => {
    for (const [error, said] of [
      ['has_original', 'has_original'],
      ['signed_out', 'signed_out'],
      ['weird', 'not_found'],
    ]) {
      const t = setup(() => ({ ok: false, error }));
      const r = await t.send({
        route: 'original-start',
        session: PHONE,
        enrollment_id: ME,
        submission_id: SUB,
        bytes: 10,
      });
      expect(r.body).toEqual({ ok: false, error: said });
    }
  });

  it('original-finish: a Word document is read from the name `where` gives and finished with its size and sha256', async () => {
    const doc = fixture('mac-word-letter.docx');
    const t = setup(
      (p, sql) =>
        sql === SQL.where ? { ok: true, bucket: 'work-originals', path: PATH } : { ok: true, bytes: doc.length },
      {
        stored: { [PATH]: doc },
      },
    );
    const r = await t.send({
      route: 'original-finish',
      session: PHONE,
      enrollment_id: ME,
      submission_id: SUB,
      course_id: OTHER,
    });
    expect(r.body).toEqual({ ok: true, bytes: doc.length });
    expect(t.storeCalls).toEqual([['read', PATH, 'work-originals']]);
    expect(t.calls[1]).toEqual([SQL.finish, [PHONE, ME, SUB, String(doc.length), sha(doc), expect.any(String)]]);
  });

  it('original-finish: bytes that are not a Word document are finished as refused (no sha256), and logged without a name', async () => {
    const docm = zip({ 'word/document.xml': enc('x'), 'word/vbaProject.bin': enc('x') });
    const t = setup(
      (p, sql) =>
        sql === SQL.where ? { ok: true, bucket: 'work-originals', path: PATH } : { ok: false, error: 'not_word' },
      {
        stored: { [PATH]: docm },
      },
    );
    const r = await t.send({ route: 'original-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(r.body).toEqual({ ok: false, error: 'not_word' });
    expect(t.calls[1]).toEqual([SQL.finish, [PHONE, ME, SUB, '1', null, expect.any(String)]]);
    const said = JSON.stringify(t.logs);
    expect(said).toMatch(/"why":"macros"/);
    expect(said).not.toContain(SUB);
    expect(said).not.toContain(COURSE);
  });

  it('original-finish: nothing stored yet is missing, and the database is not asked to finish', async () => {
    const t = setup(() => ({ ok: true, bucket: 'work-originals', path: PATH }));
    const r = await t.send({ route: 'original-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(r.body).toEqual({ ok: false, error: 'missing' });
    expect(t.calls.map(c => c[0])).toEqual([SQL.where]);
  });

  it("original-finish: `where`'s refusal is passed on and nothing is read", async () => {
    const t = setup(() => ({ ok: false, error: 'not_found' }));
    const r = await t.send({ route: 'original-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(r.body).toEqual({ ok: false, error: 'not_found' });
    expect(t.storeCalls).toEqual([]);
  });

  it("a teacher's routes: any token but a teacher's is 401 before the database is asked", async () => {
    const t = setup(() => START);
    for (const route of ['teacher-original-start', 'teacher-original-finish', 'teacher-original-link']) {
      for (const token of [undefined, 'short', 'someone-else-' + 'y'.repeat(30)]) {
        const r = await t.send({ route, access_token: token, submission_id: SUB, bytes: 10 });
        expect(r.status).toBe(401);
      }
    }
    expect(t.calls).toEqual([]);
  });

  it("teacher-original-start and -finish: the teacher's id from Auth, never from the request", async () => {
    const doc = fixture('windows/tables.docx');
    const t = setup(
      (p, sql) =>
        sql === SQL.teacherStart
          ? START
          : sql === SQL.teacherWhere
            ? { ok: true, bucket: 'work-originals', path: PATH }
            : { ok: true, bytes: doc.length },
      { stored: { [PATH]: doc } },
    );
    expect(
      (
        await t.send({
          route: 'teacher-original-start',
          access_token: TOKEN,
          submission_id: SUB,
          bytes: 99,
          teacher_id: OTHER,
        })
      ).body,
    ).toEqual({
      ok: true,
      upload_url: 'https://up.example/1',
      finish_by: START.finish_by,
    });
    expect((await t.send({ route: 'teacher-original-finish', access_token: TOKEN, submission_id: SUB })).body).toEqual({
      ok: true,
      bytes: doc.length,
    });
    expect(t.calls).toEqual([
      [SQL.teacherStart, [TEACHER, SUB, '99']],
      [SQL.teacherWhere, [TEACHER, SUB]],
      [SQL.teacherFinish, [TEACHER, SUB, String(doc.length), sha(doc)]],
    ]);
  });

  it('teacher-original-link: a 60-second link that downloads, named for the piece and the student', async () => {
    const t = setup(() => ({
      ok: true,
      bucket: 'work-originals',
      path: PATH,
      bytes: 4800,
      title: 'Home Front: Letter',
      first: 'Cece',
      last: 'Tester',
    }));
    const r = await t.send({ route: 'teacher-original-link', access_token: TOKEN, submission_id: SUB });
    expect(r.body.name).toBe('Home Front Letter - Cece Tester.docx');
    expect(r.body.url).toBe(
      'https://x.supabase.co/storage/v1/object/sign/work-originals/' +
        PATH +
        '?token=t&download=' +
        encodeURIComponent(r.body.name),
    );
    expect(t.storeCalls).toEqual([['signDownloads', [PATH], 60, 'work-originals']]);
  });

  it('a file name holds nothing a file name cannot', () => {
    expect(fileName('a/b:c*?"<>|', 'D\u0007', null)).toBe('a b c - D.docx');
    expect(fileName('', '', '')).toBe('Writing.docx');
  });

  it('the removal worker deletes an original queued in work-originals', async () => {
    const t = setup(() => START, {
      removal: [{ ok: true, items: [{ id: 7, bucket: 'work-originals', path: PATH }], left: 0 }],
      stored: { [PATH]: WORD },
    });
    await t.send({ route: 'original-start', session: PHONE, enrollment_id: ME, submission_id: SUB, bytes: 10 });
    await t.send({ route: 'original-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(t.storeCalls).toContainEqual(['remove', [PATH], 'work-originals']);
  });
});
