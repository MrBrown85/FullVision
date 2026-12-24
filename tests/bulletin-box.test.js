/**
 * The box a bulletin is written in (features/bulletins/model/box.ts), over the real rules of the data layer, and posting,
 * changing and taking back through the door (data-api/bulletinPosts.ts). What students would get is what the box says.
 */
import './setup.js';
import { beforeEach, expect, it, vi } from 'vitest';
import {
  changeBulletin,
  keepBulletinWords,
  keptBulletinWords,
  pinBulletin,
  postBulletin,
  readEditable,
  removeBulletin,
} from '../data-api/bulletinPosts.ts';
import { readBulletins as read } from '../data-api/bulletins.ts';
import { noteChoice } from '../data-api/changes.ts';
import {
  boxShown,
  editingOf,
  ended,
  firstBox,
  isBlank,
  losesWork,
  returnedInto,
  wordsToKeep,
  withWords,
} from '../features/bulletins/model/box.ts';

const cid = 'boxed';
const blank = () => firstBox(cid);
const words = more => ({ ...blank().words, ...more });
const demo = vi.spyOn(window, '_isDemoSession');

/** As the page has it once the data layer has said it changed, which this test's bare document doesn't pass on. */
const readBulletins = id => {
  noteChoice();
  return read(id);
};

beforeEach(() => {
  localStorage.clear();
  demo.mockReturnValue(true); // kept on this device, as in Demo Mode
  COURSES[cid] = { id: cid, name: 'Boxed', timezone: 'America/Vancouver' };
  saveStudents(cid, [{ id: 'ana', firstName: 'Ana', lastName: 'Ruiz' }]);
});

const posted = async more => {
  expect(await postBulletin(cid, words({ text: 'Bring a calculator.', ...more }), [])).toEqual({
    isDone: true,
    why: '',
  });
  return readBulletins(cid).find(each => each.words === (more?.text ?? 'Bring a calculator.'));
};

it('can be posted once it holds something and nothing is wrong, and says what is (P4 P5 Q2 Q5 Q6 Q7)', () => {
  const says = more => {
    const { canPost, problem, count } = boxShown(cid, withWords(blank(), more));
    return [canPost, problem || count];
  };
  expect(says({})).toEqual([false, '']);
  expect(says({ text: 'Hi' })).toEqual([true, '']);
  expect(says({ text: 'a'.repeat(1900) })).toEqual([true, '1900 of 2000']);
  expect(says({ text: 'a'.repeat(2001) })).toEqual([false, 'Over by 1 character']);
  const link = { hasLink: true, text: 'Hi' };
  expect(says({ ...link, link: 'example.com' })).toEqual([false, 'A link must start with http:// or https://.']);
  expect(says({ ...link, link: 'https://me:pw@example.com' })[1]).toBe('A link cannot hold a user name or a password.');
  expect(says({ ...link, link: 'https://example.com', linkName: 'a'.repeat(201) })[0]).toBe(false);
  expect(says({ text: 'Hi', kind: 'reminder', until: '2020-01-01' })).toEqual([
    false,
    'Stays Pinned Until cannot be before today.',
  ]);
  expect(boxShown(cid, { ...withWords(blank(), { text: 'Hi' }), making: 1 }).canPost).toBe(false);
});

it('posts a reminder pinned, and an announcement without what only a reminder has (Q1 Q3)', async () => {
  const until = '2099-01-01';
  expect(await posted({ kind: 'reminder', until })).toMatchObject({ isPinned: true, pinnedUntil: until });
  expect(await posted({ text: 'Plain', until })).toMatchObject({
    isPinned: false,
    pinnedUntil: '',
    kind: 'announcement',
  });
});

it('keeps what is half written on the device, and sets it aside for an edit (P8 V1)', async () => {
  const { id } = await posted();
  const half = { ...withWords(blank(), { text: 'Half' }), isOpen: true };
  keepBulletinWords(cid, wordsToKeep(half));
  expect(firstBox(cid)).toMatchObject({ isOpen: true, words: { text: 'Half' } });
  const edit = editingOf(half, id, readEditable(cid, id));
  expect(edit).toMatchObject({ editing: id, words: { text: 'Bring a calculator.' } });
  expect(wordsToKeep(edit)).toMatchObject({ text: 'Half' });
  expect(ended(edit).words.text).toBe('Half');
  keepBulletinWords(cid, wordsToKeep(blank()));
  expect(isBlank(ended(ended(edit)))).toBe(true);
  keepBulletinWords(cid, null);
  expect(keptBulletinWords(cid)).toBeNull();
});

it('offers Undo only when Cancel loses something', async () => {
  const { id } = await posted();
  const edit = editingOf(blank(), id, readEditable(cid, id));
  expect(
    [blank(), withWords(blank(), { text: 'Hi' }), edit, withWords(edit, { text: 'New' })].map(box =>
      losesWork(cid, box),
    ),
  ).toEqual([false, true, false, true]);
});

it('an edit made an announcement is unpinned; pinned again, a reminder has no last day (V2 V3 V4 U4)', async () => {
  const { id } = await posted({ kind: 'reminder', until: '2099-01-01' });
  const none = { add: [], remove: [] };
  await pinBulletin(cid, id, false);
  noteChoice();
  expect(readEditable(cid, id)).toMatchObject({ isUnpinned: true, words: { until: '' } });
  await pinBulletin(cid, id, true);
  expect(readBulletins(cid)[0]).toMatchObject({ isPinned: true, pinnedUntil: '' });
  noteChoice();
  const { words: was } = readEditable(cid, id);
  expect(await changeBulletin(cid, id, { ...was, kind: 'announcement', text: 'Now this' }, none)).toMatchObject({
    isDone: true,
  });
  expect(readBulletins(cid)[0]).toMatchObject({ kind: 'announcement', isPinned: false, words: 'Now this' });
  await removeBulletin(cid, id);
  expect(readBulletins(cid)).toEqual([]);
  const edit = { ...blank(), editing: id };
  expect(boxShown(cid, edit)).toMatchObject({ canPost: false, problem: 'That bulletin is no longer there.' });
  expect(await changeBulletin(cid, id, was, none)).toMatchObject({ isDone: false });
});

it('says why one that came back is in the box (R7)', () => {
  const back = {
    key: 'k',
    written: new Date(2026, 10, 17, 12, 17).toISOString(),
    words: words({ text: 'Lost' }),
    why: 'No.',
  };
  const box = returnedInto(back, '2026-11-17', true);
  expect(box.note).toBe('Your bulletin from 12:17 p.m. wasn’t posted, so its words are back in the box. No.');
  expect(returnedInto(back, '2026-11-17', false).note).toBe('');
});
