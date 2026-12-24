// What a bulletin's menu offers, and what is asked before it is deleted (U1 U5 U6 U7 T11).
import { expect, it } from 'vitest';
import { deleteMessage, menuOf } from '../model/card.ts';
import { madeBulletin, madeFile } from './made.ts';

it('offers Share only for a reminder with something to say, and only Delete for one whose file never finished', () => {
  const link = { href: 'https://example.com/form', site: 'example.com', name: 'The Form' };
  expect(menuOf(madeBulletin({ kind: 'reminder', words: 'Sign it. ', link })).share).toBe(
    'Sign it.\nThe Form: https://example.com/form',
  );
  expect(menuOf(madeBulletin({ words: 'Hello' })).share).toBe('');
  const only = { canEdit: false, share: '', canPin: false };
  expect(menuOf(madeBulletin({ kind: 'reminder', state: 'stalled' }))).toEqual({ ...only, canDelete: true });
  expect(menuOf(madeBulletin({ kind: 'reminder', state: 'waiting' }))).toEqual({ ...only, canDelete: false });
});

it('says what goes with it', () => {
  const words = 'Delete this bulletin? Students will no longer see it, and who has seen it is deleted too.';
  expect(deleteMessage(madeBulletin())).toBe(words);
  expect(deleteMessage(madeBulletin({ files: [madeFile(1)] }))).toBe(
    `${words} Its file is deleted and can’t come back.`,
  );
});
