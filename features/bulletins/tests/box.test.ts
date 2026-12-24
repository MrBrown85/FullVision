// What leaving the box, editing over it and a bulletin that comes back do to it. Posting, and what is wrong with one, are
// tests/bulletin-box.test.js.
import { expect, it } from 'vitest';
import type { BulletinWords } from '../../../data-api/bulletinPosts.ts';
import { toBulletinId } from '../../../data-api/ids.ts';
import { editingOf, ended, isBlank, returnedInto, wordsToKeep } from '../model/box.ts';

const TODAY = '2026-11-17';
const words = (text: string): BulletinWords => ({
  kind: 'announcement',
  text,
  hasLink: false,
  link: '',
  linkName: '',
  until: '',
  workId: null,
  reactionsOn: false,
});
const back = { key: 'k', written: new Date(2026, 10, 17, 12, 17).toISOString(), words: words('Lost'), why: 'No.' };

it('says why one that came back by itself is in the box (R7)', () => {
  const said = 'Your bulletin from 12:17 p.m. wasn’t posted, so its words are back in the box. No.';
  expect(returnedInto(back, TODAY, true).note).toBe(said);
  expect(returnedInto(back, TODAY, false)).toMatchObject({ note: '', isOpen: true, words: { text: 'Lost' } });
});

it('sets a half-written one aside for an edit, still kept on the device, and brings it back (V1)', () => {
  const half = returnedInto(back, TODAY, true);
  const edit = editingOf(half, toBulletinId('one'), { words: words('Posted'), files: [], isUnpinned: false });
  expect(edit).toMatchObject({ editing: 'one', words: { text: 'Posted' }, note: '' });
  expect(wordsToKeep(edit)?.text).toBe('Lost');
  expect(ended(edit).words.text).toBe('Lost');
  expect(isBlank(ended(ended(edit)))).toBe(true);
});
