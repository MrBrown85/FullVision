/**
 * A comment pinned to a student's writing when another device saved first (shared/data-writing-comments.ts), against a
 * stand-in for save_writing_comments: the whole list replaced, "changed" on a stale rev (migrations/
 * 2026112702_student_writing.sql). The words just written are kept beside the other device's.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { U, signIn, settle } from './helpers/pin-save-paths.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), { filename: 'shared/offline-queue.ts' });

const CID = U(1);
const note = (id, start, text) => ({ id, start, end: start + 5, text });
const words = list => list.map(c => c.text);

describe('a pinned comment when another device saved first', () => {
  let session, server, sub, n;
  const setOnline = on => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on });
  const save = (list, rev) => saveWritingComments(CID, sub, list, rev, 'key-' + ++n + '-of-this-test', 100);
  // The phone's save lands on the server while this screen is open.
  const phoneSaves = list => (server = { rev: server.rev + 1, comments: list });

  beforeEach(() => {
    setOnline(true);
    localStorage.clear();
    window.v2Queue.clear();
    n = 0;
    sub = { id: crypto.randomUUID(), assessment_id: U(31), enrollment_id: U(11), writing: { chars: 100 } };
    server = { rev: 1, comments: [note('first', 0, 'Clear claim.')] };
    session = signIn();
    session.fake.on('get_submission_writing', () => ({ data: { body: {}, ...server }, error: null }));
    session.fake.on('save_writing_comments', p => {
      if (p.p_base_rev !== server.rev) return { data: { result: 'changed', ...server }, error: null };
      server = { rev: server.rev + 1, comments: p.p_comments };
      return { data: { result: 'saved', rev: server.rev, given_rev: null }, error: null };
    });
  });
  afterEach(() => {
    setOnline(true);
    window.v2Queue.clear();
    session.signOut();
  });

  it('a new comment joins the other device’s', async () => {
    const { comments, rev } = await getWritingComments(CID, sub);
    phoneSaves([...comments, note('phone', 20, 'From the phone.')]);
    const res = await save([...comments, note('laptop', 40, 'From the laptop.')], rev);

    expect(words(server.comments)).toEqual(['Clear claim.', 'From the phone.', 'From the laptop.']);
    expect(res).toMatchObject({ result: 'saved', rev: 3, comments: server.comments });
    expect((await getWritingComments(CID, sub)).comments).toEqual(server.comments);
  });

  it('an edit replaces the words it was made on, and stands beside words changed elsewhere', async () => {
    const { comments, rev } = await getWritingComments(CID, sub);
    phoneSaves([...comments, note('phone', 20, 'From the phone.')]);
    const res = await save([note('first', 0, 'Clear claim, well backed.')], rev);
    expect(words(server.comments)).toEqual(['Clear claim, well backed.', 'From the phone.']);

    phoneSaves([note('first', 0, 'Changed on the phone.')]);
    await save([note('first', 0, 'Changed on the laptop.')], res.rev);
    expect(words(server.comments).sort()).toEqual(['Changed on the laptop.', 'Changed on the phone.']);
  });

  it('a comment typed offline joins the other device’s when it goes', async () => {
    const { comments, rev } = await getWritingComments(CID, sub);
    setOnline(false);
    const res = await save([...comments, note('laptop', 40, 'From the laptop.')], rev);
    expect(res.result).toBe('saved'); // queued: the screen is not held up
    phoneSaves([...comments, note('phone', 20, 'From the phone.')]);
    setOnline(true);
    await window.v2Queue.flush();
    await settle();
    expect(words(server.comments)).toEqual(['Clear claim.', 'From the phone.', 'From the laptop.']);
  });

  it('a comment deleted here comes back when another device saved first', async () => {
    const { comments, rev } = await getWritingComments(CID, sub);
    phoneSaves([...comments, note('phone', 20, 'From the phone.')]);
    const res = await save([], rev);
    expect(res.result).toBe('changed');
    expect(words(res.comments)).toEqual(['Clear claim.', 'From the phone.']);
  });
});
