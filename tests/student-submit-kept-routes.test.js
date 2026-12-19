/**
 * Send Just the File (2026120106; Colin, Dec 1 2026): a .doc or Pages file handed in as it is and kept for the
 * teacher, through the student-submit edge function (supabase/functions/student-submit/kept-routes.ts,
 * _shared/kept-file-check.ts), with a stand-in database and bucket. The database side is
 * migrations/2026120106_keep_pages_doc.sql (migrations/local-test/keep_pages_doc.py).
 *
 * - The server's own look at the bytes: a real .doc (macOS's own Word writer) passes; a .doc holding macros, a
 *   password-protected .docx (OLE, EncryptedPackage), a .docx, a renamed zip, an empty file and one over 20 MB do
 *   not. A Pages-shaped zip (Index/Document.iwa, or index.xml) passes; a .docx renamed .pages does not.
 * - file-start: one statement, every value a parameter, the hashed address last; one upload link in
 *   work-originals for the database's name, only when it is that submission's and that kind's; a request of the
 *   wrong shape refused before the database; refusals by name.
 * - file-finish: reads only the name file_where gives, tells file_finish the measured size and sha256 or that it
 *   was refused; nothing stored is missing and the database is not asked to finish; the removal worker after.
 * - The teacher's link names a .pages file .pages; the removal worker deletes a kept .pages file.
 * - A log line holds no name, id, path or byte.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { SQL as SEND_SQL } from '../supabase/functions/student-submit/send-routes.ts';
import { SQL as ORIGINAL_SQL } from '../supabase/functions/student-submit/original-routes.ts';
import { KEPT_ROUTES, SQL } from '../supabase/functions/student-submit/kept-routes.ts';
import { inspectDoc, inspectKept, inspectPages, KEPT_TYPES } from '../supabase/functions/_shared/kept-file-check.ts';
import { originalPathParts } from '../supabase/functions/_shared/storage-rest.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';

runInThisContext(readFileSync(new URL('../vendor/fflate/fflate.min.js', import.meta.url), 'utf-8'));
const fflate = globalThis.fflate;

const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const COURSE = 'c0c0c0c0-0000-4000-8000-000000000001';
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const PIECE = 'a1a1a1a1-0000-4000-8000-000000000001';
const SUB = '5b5b5b5b-0000-4000-8000-000000000001';
const OTHER = '5b5b5b5b-0000-4000-8000-000000000002';
const REQ = '9e9e9e9e-0000-4000-8000-000000000001';
const TEACHER = '7a7a7a7a-0000-4000-8000-000000000001';
const TOKEN = 'teacher-token-' + 'x'.repeat(30);
const PAGES_PATH = COURSE + '/' + SUB + '.pages';
const DOC_PATH = COURSE + '/' + SUB + '.doc';

const DOC = new Uint8Array(readFileSync(new URL('./fixtures/doc/textutil-letter.doc', import.meta.url)));
const enc = s => new TextEncoder().encode(s);
const PAGES = fflate.zipSync({
  'Index/Document.iwa': enc('iwa'),
  'Index/Metadata.iwa': enc('iwa'),
  'Metadata/Properties.plist': enc('<plist/>'),
});
const OLD_PAGES = fflate.zipSync({ 'index.xml': enc('<sl:document/>'), 'QuickLook/Thumbnail.jpg': enc('x') });
const DOCX = new Uint8Array(readFileSync(new URL('./fixtures/docx/mac-word-letter.docx', import.meta.url)));
const sha = b => createHash('sha256').update(b).digest('hex');

/* The real .doc with one directory entry changed: its name (UTF-16) and, optionally, its type. */
function withEntry(from, to, type) {
  const b = DOC.slice();
  const want = [...from].flatMap(c => [c.charCodeAt(0), 0]);
  for (let at = 0; at < b.length - 128; at += 128) {
    if (want.every((x, i) => b[at + i] === x) && b[at + 64] === want.length + 2) {
      b.fill(0, at, at + 64);
      [...to].forEach((c, i) => (b[at + i * 2] = c.charCodeAt(0)));
      b[at + 64] = to.length * 2 + 2;
      if (type) b[at + 66] = type;
      return b;
    }
  }
  throw new Error('no entry ' + from);
}

describe("the server's own look at a kept file (kept-file-check.ts)", () => {
  it('a real .doc, written by macOS, is an older Word file', () => {
    expect(inspectDoc(DOC)).toEqual({ ok: true });
  });

  it('refuses a .doc holding macros, a password-protected .docx (no WordDocument), a .docx, a cut file and sizes', () => {
    expect(inspectDoc(withEntry('1Table', 'Macros', 1))).toEqual({ ok: false, why: 'macros' });
    expect(inspectDoc(withEntry('1Table', '_VBA_PROJECT_CUR', 1))).toEqual({ ok: false, why: 'macros' });
    expect(inspectDoc(withEntry('WordDocument', 'EncryptedPackage'))).toEqual({ ok: false, why: 'not_doc' });
    expect(inspectDoc(DOCX).why).toBe('not_ole');
    expect(inspectDoc(DOC.slice(0, 600)).ok).toBe(false);
    expect(inspectDoc(new Uint8Array(0)).why).toBe('size');
    expect(inspectDoc(new Uint8Array(20 * 1024 * 1024 + 1)).why).toBe('size');
  });

  /* The review's crafted file (Dec 1): 8 MB, its DIFAT chain pointing at itself; before the fix it took 1.16 GB. And
     one whose DIFAT names more FAT sectors than the file could hold, across a chain that does not loop. */
  function crafted(loop) {
    const size = 512;
    const b = new Uint8Array(8 * 1024 * 1024);
    [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].forEach((x, i) => (b[i] = x));
    b[30] = 9;
    const w = (at, v) => {
      b[at] = v & 255;
      b[at + 1] = (v >> 8) & 255;
      b[at + 2] = (v >> 16) & 255;
      b[at + 3] = (v >>> 24) & 255;
    };
    for (let i = 0; i < 109; i++) w(76 + i * 4, 0xffffffff);
    w(68, 1);
    w(48, 0xfffffffe);
    for (let s = 1; s < (loop ? 2 : 200); s++) {
      const base = size + s * size;
      for (let i = 0; i < 127; i++) w(base + i * 4, 2);
      w(base + size - 4, loop ? 1 : s + 1);
    }
    if (!loop) w(size + 200 * size + size - 4, 0xfffffffe);
    return b;
  }

  it.each([
    ['a DIFAT chain that points to itself', true, 'bad_difat'],
    ['a DIFAT naming more FAT sectors than the file holds', false, 'bad_fat'],
  ])('refuses %s, at once and without memory to spare', (what, loop, why) => {
    const b = crafted(loop);
    const heap = process.memoryUsage().heapUsed;
    const t0 = Date.now();
    expect(inspectDoc(b)).toEqual({ ok: false, why });
    expect(Date.now() - t0).toBeLessThan(500);
    expect(process.memoryUsage().heapUsed - heap).toBeLessThan(64 * 1024 * 1024);
  });

  it('a Pages file, new (Index/Document.iwa) or old (index.xml); never a .docx renamed, an OLE file or a cut zip', () => {
    expect(inspectPages(PAGES)).toEqual({ ok: true });
    expect(inspectPages(OLD_PAGES)).toEqual({ ok: true });
    expect(inspectPages(DOCX).why).toBe('not_pages');
    expect(inspectPages(fflate.zipSync({ 'Index/Document.iwa': enc('x'), 'word/document.xml': enc('x') })).why).toBe(
      'not_pages',
    );
    expect(inspectPages(fflate.zipSync({ 'notes.txt': enc('x') })).why).toBe('not_pages');
    expect(inspectPages(DOC).why).toBe('not_zip');
    expect(inspectPages(PAGES.slice(0, PAGES.length - 30)).ok).toBe(false);
    expect(inspectPages(new Uint8Array(0)).why).toBe('size');
  });

  // 2026121901 (Colin, Dec 19 2026: "student should be able to submit powerpoint files and excel docs as well").
  it('PowerPoint and Excel files, new and old, with no macros; Keynote and Numbers as Pages is', () => {
    const office = (part, more = {}) =>
      fflate.zipSync({ '[Content_Types].xml': enc('<Types/>'), [part]: enc('<x/>'), ...more });
    const pptx = office('ppt/presentation.xml');
    const xlsx = office('xl/workbook.xml');
    expect(inspectKept('pptx', pptx)).toEqual({ ok: true });
    expect(inspectKept('xlsx', xlsx)).toEqual({ ok: true });
    expect(inspectKept('pptx', xlsx).why).toBe('not_pptx');
    expect(inspectKept('xlsx', DOCX).why).toBe('not_xlsx');
    expect(inspectKept('pptx', office('ppt/presentation.xml', { 'ppt/vbaProject.bin': enc('x') })).why).toBe('macros');
    expect(inspectKept('xlsx', office('xl/workbook.xml', { 'xl/vbaProject.bin': enc('x') })).why).toBe('macros');
    expect(inspectKept('ppt', withEntry('WordDocument', 'PowerPoint Document'))).toEqual({ ok: true });
    expect(inspectKept('xls', withEntry('WordDocument', 'Workbook'))).toEqual({ ok: true });
    expect(inspectKept('ppt', DOC).why).toBe('not_ppt');
    expect(inspectKept('xls', DOC).why).toBe('not_xls');
    expect(inspectKept('xls', withEntry('1Table', '_VBA_PROJECT_CUR', 1)).why).toBe('macros');
    expect(inspectKept('key', PAGES)).toEqual({ ok: true });
    expect(inspectKept('numbers', PAGES)).toEqual({ ok: true });
    expect(inspectKept('key', fflate.zipSync({ 'index.apxl': enc('<key/>') }))).toEqual({ ok: true });
    expect(inspectKept('key', pptx).why).toBe('not_pages');
  });

  it('the types stored are the ones the bucket takes besides Word', () => {
    expect(KEPT_TYPES).toEqual({
      doc: 'application/msword',
      pages: 'application/vnd.apple.pages',
      ppt: 'application/vnd.ms-powerpoint',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      xls: 'application/vnd.ms-excel',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      key: 'application/vnd.apple.keynote',
      numbers: 'application/vnd.apple.numbers',
    });
  });

  it('a kept name is <class>/<submission>.docx, .doc or .pages, and nothing else', () => {
    expect(originalPathParts(PAGES_PATH)).toEqual({ course: COURSE, submission: SUB, kind: 'pages' });
    expect(originalPathParts(DOC_PATH).kind).toBe('doc');
    for (const kind of ['pptx', 'ppt', 'xlsx', 'xls', 'key', 'numbers']) {
      expect(originalPathParts(COURSE + '/' + SUB + '.' + kind).kind).toBe(kind);
    }
    for (const bad of [
      COURSE + '/' + SUB + '.docm',
      COURSE + '/' + SUB + '.pptm',
      COURSE + '/' + SUB + '.xlsm',
      COURSE + '/' + SUB + '.pages.zip',
      SUB + '.pages',
      7,
    ]) {
      expect(originalPathParts(bad)).toBeNull();
    }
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
      Object.fromEntries(paths.map(p => [p, 'https://x.supabase.co/storage/v1/object/sign/' + bucket + '/' + p + '?t']))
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
        if (!Object.values(SQL).includes(sql) && !Object.values(ORIGINAL_SQL).includes(sql)) {
          throw new Error('unknown statement');
        }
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

const START = {
  ok: true,
  replayed: false,
  submission_id: SUB,
  state: 'sending',
  late: false,
  bucket: 'work-originals',
  path: PAGES_PATH,
  finish_by: '2026-12-01T05:00:00Z',
};
const ASK = {
  route: 'file-start',
  session: PHONE,
  enrollment_id: ME,
  assessment_id: PIECE,
  intent: 'new',
  kind: 'pages',
  bytes: 5000,
  request_id: REQ,
};

describe('the routes', () => {
  it('are the two', () => {
    expect(Object.keys(KEPT_ROUTES).sort()).toEqual(['file-finish', 'file-start']);
  });

  it('file-start: one statement, then one upload link in work-originals for the database’s name', async () => {
    const t = setup(() => START);
    const r = await t.send({ ...ASK, note: 'Here it is', followed_plan: 'yes' });
    expect(r.body).toEqual({
      ok: true,
      submission_id: SUB,
      state: 'sending',
      replayed: false,
      late: false,
      finish_by: START.finish_by,
      upload_url: 'https://up.example/1',
    });
    expect(t.calls).toEqual([
      [SQL.start, [PHONE, ME, PIECE, 'new', 'pages', '5000', 'Here it is', 'yes', REQ, expect.any(String)]],
    ]);
    expect(t.storeCalls).toEqual([['signUpload', PAGES_PATH, 'work-originals']]);
  });

  it('file-start: a name that is not this submission’s, or not this kind’s, is a server error, and nothing is signed', async () => {
    for (const path of [COURSE + '/' + OTHER + '.pages', DOC_PATH, COURSE + '/' + SUB + '.docx']) {
      const t = setup(() => ({ ...START, path }));
      expect((await t.send(ASK)).status).toBe(500);
      expect(t.storeCalls).toEqual([]);
    }
  });

  it('file-start: already handed in (the same request) is answered sent, with no link', async () => {
    const t = setup(() => ({ ok: true, replayed: true, submission_id: SUB, state: 'sent' }));
    expect((await t.send(ASK)).body).toEqual({ ok: true, submission_id: SUB, state: 'sent', replayed: true });
    expect(t.storeCalls).toEqual([]);
  });

  it('file-start: a request of the wrong shape is refused before the database', async () => {
    const t = setup(() => START);
    for (const bad of [
      { kind: 'docx' },
      { kind: 'docm' },
      { intent: 'revision' },
      { bytes: 0 },
      { bytes: 20 * 1024 * 1024 + 1 },
      { request_id: 'x' },
      { assessment_id: undefined },
      { followed_plan: 'maybe' },
    ]) {
      expect((await t.send({ ...ASK, ...bad })).body.error).toBe('bad_request');
    }
    expect(t.calls).toEqual([]);
  });

  it('file-start: refusals pass on by name; any other is not_found', async () => {
    for (const [error, said] of [
      ['class_full', 'class_full'],
      ['one_at_a_time', 'one_at_a_time'],
      ['student_full', 'student_full'],
      ['already_sent', 'already_sent'],
      ['grading_started', 'grading_started'],
      ['weird', 'not_found'],
    ]) {
      const t = setup(() => ({ ok: false, error }));
      expect((await t.send(ASK)).body).toEqual({ ok: false, error: said });
    }
  });

  it('file-finish: a Pages file is read from the name file_where gives and finished with its size and sha256', async () => {
    const t = setup(
      (p, sql) =>
        sql === SQL.where
          ? { ok: true, bucket: 'work-originals', path: PAGES_PATH, kind: 'pages' }
          : { ok: true, replayed: false, submission_id: SUB, sent_at: '2026-12-01T04:00:00Z', late: false, pages: 0 },
      { stored: { [PAGES_PATH]: PAGES } },
    );
    const r = await t.send({ route: 'file-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(r.body).toEqual({
      ok: true,
      submission_id: SUB,
      replayed: false,
      sent_at: '2026-12-01T04:00:00Z',
      late: false,
    });
    expect(t.storeCalls[0]).toEqual(['read', PAGES_PATH, 'work-originals']);
    expect(t.calls).toEqual([
      [SQL.where, [PHONE, ME, SUB, expect.any(String)]],
      [SQL.finish, [PHONE, ME, SUB, String(PAGES.length), sha(PAGES), expect.any(String)]],
    ]);
  });

  it('file-finish: a .doc the same way', async () => {
    const t = setup(
      (p, sql) =>
        sql === SQL.where ? { ok: true, bucket: 'work-originals', path: DOC_PATH, kind: 'doc' } : { ok: true },
      { stored: { [DOC_PATH]: DOC } },
    );
    await t.send({ route: 'file-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(t.calls[1]).toEqual([SQL.finish, [PHONE, ME, SUB, String(DOC.length), sha(DOC), expect.any(String)]]);
  });

  it('file-finish: bytes that are not what the name says are finished as refused, logged without a name', async () => {
    const t = setup(
      (p, sql) =>
        sql === SQL.where
          ? { ok: true, bucket: 'work-originals', path: PAGES_PATH, kind: 'pages' }
          : { ok: false, error: 'not_kept' },
      { stored: { [PAGES_PATH]: DOCX } },
    );
    const r = await t.send({ route: 'file-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(r.body).toEqual({ ok: false, error: 'not_kept' });
    expect(t.calls[1]).toEqual([SQL.finish, [PHONE, ME, SUB, '1', null, expect.any(String)]]);
    const said = JSON.stringify(t.logs);
    expect(said).toMatch(/"why":"not_pages"/);
    expect(said).not.toContain(SUB);
    expect(said).not.toContain(COURSE);
  });

  it('file-finish: nothing stored yet is missing, and the database is not asked to finish', async () => {
    const t = setup(() => ({ ok: true, bucket: 'work-originals', path: PAGES_PATH, kind: 'pages' }));
    const r = await t.send({ route: 'file-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(r.body).toEqual({ ok: false, error: 'missing' });
    expect(t.calls.map(c => c[0])).toEqual([SQL.where]);
  });

  it('file-finish: nothing waiting (sent already, or gone) asks the finish, which answers which; nothing is read', async () => {
    const t = setup((p, sql) =>
      sql === SQL.where ? { ok: false, error: 'not_found' } : { ok: true, replayed: true, submission_id: SUB },
    );
    const r = await t.send({ route: 'file-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(r.body).toEqual({ ok: true, submission_id: SUB, replayed: true });
    expect(t.storeCalls.filter(c => c[0] === 'read')).toEqual([]);
  });

  it('file-finish: file_where’s other refusals pass on, and nothing is read or finished', async () => {
    const t = setup(() => ({ ok: false, error: 'too_many', retry_after_s: 60 }));
    const r = await t.send({ route: 'file-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(r.body).toEqual({ ok: false, error: 'too_many', retry_after_s: 60 });
    expect(t.calls.map(c => c[0])).toEqual([SQL.where]);
  });

  it('file-finish: a name that is not this submission’s is a server error, and nothing is read', async () => {
    const t = setup(() => ({
      ok: true,
      bucket: 'work-originals',
      path: COURSE + '/' + OTHER + '.pages',
      kind: 'pages',
    }));
    expect((await t.send({ route: 'file-finish', session: PHONE, enrollment_id: ME, submission_id: SUB })).status).toBe(
      500,
    );
    expect(t.storeCalls).toEqual([]);
  });

  it('the teacher’s link names a kept Pages file .pages, by its own name’s ending', async () => {
    const t = setup(() => ({
      ok: true,
      bucket: 'work-originals',
      path: PAGES_PATH,
      kind: 'pages',
      bytes: 4800,
      title: 'Home Front Letter',
      first: 'Cece',
      last: 'Tester',
    }));
    const r = await t.send({ route: 'teacher-original-link', access_token: TOKEN, submission_id: SUB });
    expect(r.body.name).toBe('Home Front Letter - Cece Tester.pages');
    expect(r.body.kind).toBe('pages');
  });

  it('the Word file routes still take only a .docx name', async () => {
    const t = setup(() => ({ ok: true, bucket: 'work-originals', path: PAGES_PATH }));
    const r = await t.send({
      route: 'original-start',
      session: PHONE,
      enrollment_id: ME,
      submission_id: SUB,
      bytes: 9,
    });
    expect(r.status).toBe(500);
  });

  it('the removal worker deletes a kept .pages file queued in work-originals', async () => {
    const t = setup(
      (p, sql) =>
        sql === SQL.where ? { ok: true, bucket: 'work-originals', path: PAGES_PATH, kind: 'pages' } : { ok: true },
      {
        removal: [{ ok: true, items: [{ id: 7, bucket: 'work-originals', path: PAGES_PATH }], left: 0 }],
        stored: { [PAGES_PATH]: PAGES },
      },
    );
    await t.send({ route: 'file-finish', session: PHONE, enrollment_id: ME, submission_id: SUB });
    expect(t.storeCalls).toContainEqual(['remove', [PAGES_PATH], 'work-originals']);
  });
});
