/**
 * Edit changes everything about a sent bulletin (shared/data-bulletin-files.js; Colin, Dec 9 2026): its kind, and
 * its files. Demo Mode keeps the change on the device; signed in, against stand-in answers for the functions
 * migrations/2026121001_bulletin_kind_and_files.sql adds (add_bulletin_file, remove_bulletin_file) and edit_bulletin
 * taking a kind.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { U, clearClass, seedClass, settle, signIn } from './helpers/pin-save-paths.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
for (const file of ['shared/offline-queue.js', 'shared/build-flags.js']) {
  runInThisContext(appSource(resolve(root, file)), { filename: file });
}

const REAL = U(951);
const STUDENTS = ['s1', 's2'].map((id, i) => ({ id, firstName: ['Ana', 'Ben'][i], lastName: 'Test' }));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ON = { student_page_enabled: true, return_grades: 'on_return' };

const heard = {};
document.addEventListener = (type, fn) => (heard[type] = (heard[type] || []).concat(fn));
document.removeEventListener = (type, fn) => (heard[type] = (heard[type] || []).filter(f => f !== fn));
document.dispatchEvent = e => (heard[e.type] || []).slice().forEach(fn => fn(e));

const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
async function quiet() {
  for (let i = 0; i < 4; i++) {
    await settle(5);
    await window.v2Queue.flush();
  }
  await settle(5);
}
const page = () => ({ blob: new Blob(['jpeg'], { type: 'image/jpeg' }) });
const file = (id, over = {}) => ({
  id,
  kind: 'photo',
  title: 'Board',
  page_count: 1,
  bytes: 4,
  status: 'ready',
  position: 1,
  paths: [`${REAL}/${id}/1.jpg`],
  ...over,
});
function row(n, over = {}) {
  return {
    id: U(1000 + n),
    kind: 'announcement',
    body: 'Words ' + n,
    link_url: null,
    link_title: null,
    pinned: false,
    pinned_until: null,
    assessment_id: null,
    reactions_on: false,
    visible: true,
    posted_at: '2026-11-17T1' + n + ':00:00Z',
    shown_again_at: null,
    edited_at: null,
    created_at: '2026-11-17T1' + n + ':00:00Z',
    updated_at: '2026-11-17T1' + n + ':00:00Z',
    idempotency_key: null,
    files: [],
    seen: 0,
    can_see: 2,
    reactions: { got_it: 0, done: 0, question: 0 },
    ...over,
  };
}
const draft = (b, over = {}) => ({
  kind: b.kind,
  body: b.body,
  linkOn: !!b.link_url,
  linkUrl: b.link_url || '',
  linkTitle: b.link_title || '',
  until: b.pinned ? b.pinned_until || '' : '',
  assessmentId: b.assessment_id || '',
  reactions: b.reactions_on,
  ...over,
});

describe('bulletinEditPatch: only what changed, and what a new kind needs', () => {
  it('nothing changed sends nothing', () => {
    const b = row(1, { kind: 'reminder', pinned: true, pinned_until: '2099-01-02', assessment_id: 'a1' });
    expect(bulletinEditPatch(draft(b), b)).toEqual({});
  });

  it('a reminder made an announcement is unpinned and links no assessment', () => {
    const b = row(1, { kind: 'reminder', pinned: true, pinned_until: '2099-01-02', assessment_id: 'a1' });
    expect(bulletinEditPatch(draft(b, { kind: 'announcement' }), b)).toEqual({
      kind: 'announcement',
      pinned: false,
      pinned_until: null,
      assessment_id: null,
    });
  });

  it('an announcement made a reminder is pinned, with its date and assessment when chosen', () => {
    const b = row(1);
    expect(bulletinEditPatch(draft(b, { kind: 'reminder' }), b)).toEqual({ kind: 'reminder', pinned: true });
    expect(bulletinEditPatch(draft(b, { kind: 'reminder', until: '2099-03-04', assessmentId: 'a2' }), b)).toEqual({
      kind: 'reminder',
      pinned: true,
      pinned_until: '2099-03-04',
      assessment_id: 'a2',
    });
  });

  it('the words, the link and Let Students React as before', () => {
    const b = row(1, { link_url: 'https://a.ca', link_title: 'A' });
    expect(bulletinEditPatch(draft(b, { body: ' New ', linkOn: false, reactions: true }), b)).toEqual({
      body: 'New',
      link_url: null,
      reactions_on: true,
    });
  });
});

describe('Demo Mode: the kind and the files change on the device', () => {
  const CID = 'c-bf';
  let fake;
  let was;
  beforeEach(() => {
    was = { demo: window.isDemoMode, get: globalThis.getSupabase };
    window.isDemoMode = () => true;
    fake = { calls: [], rpc: (...a) => (fake.calls.push(a), Promise.resolve({ data: null, error: null })) };
    globalThis.getSupabase = () => fake;
    clearClass(CID);
    seedClass(CID, { students: STUDENTS, courseConfigs: ON });
    localStorage.removeItem('gb-bulletins-' + CID);
  });
  afterEach(() => {
    window.isDemoMode = was.demo;
    globalThis.getSupabase = was.get;
    localStorage.removeItem('gb-bulletins-' + CID);
    clearClass(CID);
  });

  it('a kind changed, a file added, then the old one taken off: a swap, with nothing sent', async () => {
    saveDemoBulletinsSeed(CID, [{ ...row(1), body: '', files: [file('f-old')] }]);
    await refreshBulletins(CID);
    const id = U(1001);
    const out = await saveBulletinChanges(
      CID,
      id,
      { kind: 'reminder', pinned: true },
      [{ kind: 'photo', title: 'New Board', pages: [page()] }],
      ['f-old'],
    );
    expect(out.ok).toBe(true);
    const b = getBulletins(CID).find(x => x.id === id);
    expect(b).toMatchObject({ kind: 'reminder', pinned: true });
    expect(b.files.map(f => f.title)).toEqual(['New Board']);
    expect(b.edited_at).toBeTruthy();
    expect(fake.calls).toEqual([]);
  });

  it('the last thing a bulletin holds cannot be taken off', async () => {
    saveDemoBulletinsSeed(CID, [{ ...row(1), body: '', files: [file('f-only')] }]);
    await refreshBulletins(CID);
    const out = await removeBulletinFile(CID, U(1001), 'f-only');
    expect(out).toEqual({ ok: false, message: 'Write something, add a link or add a file.' });
    expect(getBulletins(CID)[0].files.length).toBe(1);
  });

  it('a bulletin holds 20 pages at most', async () => {
    saveDemoBulletinsSeed(CID, [{ ...row(1), files: [file('f-pdf', { kind: 'pdf', page_count: 20 })] }]);
    await refreshBulletins(CID);
    const out = await addBulletinFile(CID, U(1001), { kind: 'photo', title: 'One More', pages: [page()] });
    expect(out).toEqual({ ok: false, message: 'A bulletin can hold up to 20 pages in all.' });
  });
});

describe('signed in, against stand-in answers', () => {
  let session;
  let fake;
  let rows;
  let uploads;
  const sent = name => session.sent().filter(c => c[0] === name);
  const NEW = U(3001);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-17T17:00:00'));
    session = signIn();
    fake = session.fake;
    setOnline(true);
    window.v2Queue.clear();
    clearClass(REAL);
    seedClass(REAL, { students: STUDENTS, courseConfigs: ON });
    for (const k of Object.keys(_bltMem)) delete _bltMem[k];
    uploads = [];
    fake.storage = {
      from: bucket => ({
        upload: (path, blob, opts) => (uploads.push([bucket, path, opts]), Promise.resolve({ error: null })),
      }),
    };
    rows = [row(1, { body: '', files: [file(U(2001))] })];
    fake.on('list_bulletins', () => ({
      data: { bulletins: rows, more: false, can_see: 2, no_card: 0, paused: 0, page_on: true },
      error: null,
    }));
    await refreshBulletins(REAL);
  });
  afterEach(async () => {
    await quiet();
    window.v2Queue.clear();
    setOnline(true);
    session.signOut();
    clearClass(REAL);
    vi.useRealTimers();
  });

  const added = () =>
    file(NEW, { title: 'New Board', status: 'uploading', position: 2, paths: [`${REAL}/${NEW}/1.jpg`] });

  it('a swap: add_bulletin_file, its page up, finish, then remove_bulletin_file, each with a key made here', async () => {
    fake.on('add_bulletin_file', () => ({
      data: { bulletin: row(1, { body: '', files: [file(U(2001)), added()] }), file_id: NEW, bucket: 'bulletin-files' },
      error: null,
    }));
    fake.on('finish_bulletin_file', () => ({
      data: { file_id: NEW, bulletin: row(1, { body: '', files: [file(U(2001)), { ...added(), status: 'ready' }] }) },
      error: null,
    }));
    fake.on('remove_bulletin_file', () => ({
      data: { bulletin: row(1, { body: '', files: [{ ...added(), status: 'ready' }], edited_at: 'x' }) },
      error: null,
    }));
    const out = await saveBulletinChanges(
      REAL,
      U(1001),
      {},
      [{ kind: 'photo', title: 'New Board', pages: [page()] }],
      [U(2001)],
    );
    expect(out.ok).toBe(true);
    expect(sent('add_bulletin_file')[0][1]).toMatchObject({
      p_bulletin_id: U(1001),
      p_file: { kind: 'photo', title: 'New Board', pages: 1 },
    });
    expect(fake.calls.find(c => c.name === 'add_bulletin_file').params.p_idempotency_key).toMatch(UUID);
    expect(uploads.map(u => u[1])).toEqual([`${REAL}/${NEW}/1.jpg`]);
    expect(sent('finish_bulletin_file')[0][1].p_bulletin_file_id).toBe(NEW);
    expect(sent('remove_bulletin_file')[0][1]).toMatchObject({ p_bulletin_file_id: U(2001) });
    expect(fake.calls.find(c => c.name === 'remove_bulletin_file').params.p_idempotency_key).toMatch(UUID);
    // Added before the old one went, so the bulletin was never empty.
    const order = session
      .sent()
      .map(c => c[0])
      .filter(n => /bulletin_file/.test(n));
    expect(order).toEqual(['add_bulletin_file', 'finish_bulletin_file', 'remove_bulletin_file']);
    expect(getBulletins(REAL)[0].files.map(f => f.id)).toEqual([NEW]);
  });

  it('a kind change goes with the edit, before any file', async () => {
    fake.on('edit_bulletin', p => ({
      data: { bulletin: row(1, { ...p.p_patch, body: '', files: rows[0].files }) },
      error: null,
    }));
    expect((await saveBulletinChanges(REAL, U(1001), { kind: 'reminder', pinned: true }, [], [])).ok).toBe(true);
    expect(sent('edit_bulletin')[0][1].p_patch).toEqual({ kind: 'reminder', pinned: true });
    expect(getBulletins(REAL)[0]).toMatchObject({ kind: 'reminder', pinned: true });
  });

  it('a refused remove puts the file back and says why; nothing after it is sent', async () => {
    fake.on('remove_bulletin_file', () => ({
      data: null,
      error: { code: '22023', message: 'a bulletin needs words, a link or a file' },
    }));
    const out = await removeBulletinFile(REAL, U(1001), U(2001));
    expect(out).toEqual({ ok: false, message: 'Write something, add a link or add a file.' });
    expect(getBulletins(REAL)[0].files.map(f => f.id)).toEqual([U(2001)]);
  });

  it('a file already gone from the server counts as taken off', async () => {
    fake.on('remove_bulletin_file', () => ({
      data: null,
      error: { code: 'P0002', message: 'bulletin file not found' },
    }));
    expect(await removeBulletinFile(REAL, U(1001), U(2001))).toEqual({ ok: true });
  });

  it('a file that does not go up is taken off again, and the teacher is told', async () => {
    fake.on('add_bulletin_file', () => ({
      data: { bulletin: row(1, { body: '', files: [file(U(2001)), added()] }), file_id: NEW, bucket: 'bulletin-files' },
      error: null,
    }));
    fake.storage = { from: () => ({ upload: () => Promise.resolve({ error: { message: 'network' } }) }) };
    fake.on('remove_bulletin_file', () => ({ data: { bulletin: rows[0] }, error: null }));
    const out = await addBulletinFile(REAL, U(1001), { kind: 'photo', title: 'New Board', pages: [page()] });
    expect(out.ok).toBe(false);
    expect(out.message).toMatch(/did not go up/);
    await quiet();
    expect(sent('remove_bulletin_file').map(c => c[1].p_bulletin_file_id)).toEqual([NEW]);
  });

  it('with no connection a file change sends nothing and keeps the edit', async () => {
    setOnline(false);
    const out = await saveBulletinChanges(REAL, U(1001), { body: 'x' }, [], [U(2001)]);
    expect(out).toMatchObject({ ok: false, offline: true });
    expect(sent('edit_bulletin').concat(sent('remove_bulletin_file'))).toEqual([]);
  });

  it('a made-up id is never named', async () => {
    expect((await addBulletinFile(REAL, 'c1abc', { kind: 'photo', title: 'x', pages: [page()] })).ok).toBe(false);
    expect((await removeBulletinFile(REAL, U(1001), 'c1abc')).ok).toBe(false);
    expect(sent('add_bulletin_file').concat(sent('remove_bulletin_file'))).toEqual([]);
  });
});
