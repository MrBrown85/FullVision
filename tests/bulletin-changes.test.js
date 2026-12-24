/**
 * Saving an edit with files (data-api/bulletinPosts.ts, changeBulletin): new files go up before old ones come off, and
 * what got through is never sent twice when the teacher presses Save again (V5 V6 V10 V12).
 */
import './setup.js';
import { beforeEach, expect, it, vi } from 'vitest';

const steps = vi.hoisted(() => ({ save: null }));
vi.mock('../shared/data-bulletin-files.ts', async original => ({
  ...(await original()),
  saveBulletinChanges: (...asked) => steps.save(...asked),
}));
vi.mock('../data-api/bulletinFiles.ts', async original => ({
  ...(await original()),
  heldFiles: files => files.map(({ key }) => ({ title: key, kind: 'photo', pages: [{}] })),
}));
const { changeBulletin } = await import('../data-api/bulletinPosts.ts');

const [cid, id] = ['filed', 'one'];
const words = {
  kind: 'announcement',
  text: 'New words',
  hasLink: false,
  link: '',
  linkName: '',
  until: '',
  workId: null,
  reactionsOn: false,
};
const file = key => ({ key, kind: 'photo', name: key, pages: 1 });
const all = { add: [file('a'), file('b')], remove: ['old'] };
let sent;

beforeEach(() => {
  COURSES[cid] = { id: cid, name: 'Filed' };
  _bltMemory(cid).list = [{ id, kind: 'announcement', body: 'Old words', files: [], reactions: {}, visible: true }];
  sent = [];
  steps.save = async (_cid, _id, patch, adds, removes) => {
    sent.push(...Object.keys(patch), ...adds.map(({ title }) => title), ...removes);
    return { ok: true };
  };
});

it('sends the words, then each new file, then each taken off', async () => {
  expect(await changeBulletin(cid, id, words, all)).toEqual({ isDone: true, why: '', left: { add: [], remove: [] } });
  expect(sent).toEqual(['body', 'a', 'b', 'old']);
});

it('stops at one that does not go up, and keeps only what is left to do', async () => {
  const works = steps.save;
  steps.save = async (...asked) =>
    asked[3][0]?.title === 'b' ? { ok: false, message: 'It did not go up.' } : works(...asked);
  const answer = await changeBulletin(cid, id, words, all);
  expect(answer).toEqual({ isDone: false, why: 'It did not go up.', left: { add: [file('b')], remove: ['old'] } });
  expect(sent).toEqual(['body', 'a']);
});

it('with no internet sends nothing at all, and says so', async () => {
  vi.stubGlobal('navigator', { onLine: false });
  steps.save = async (_cid, _id, patch) => {
    sent.push(...Object.keys(patch));
    return { ok: false, message: 'A file needs a connection.' };
  };
  const answer = await changeBulletin(cid, id, words, all);
  vi.unstubAllGlobals();
  expect(answer).toEqual({ isDone: false, why: 'A file needs a connection.', left: all });
  expect(sent).toEqual([]);
});
