// What the Mac's box does with what is typed in it: Cancel gives it back once, and only until something else is begun.
import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { boxCancelled, boxOpened, boxRestored, boxWrote, readBoxNow } from '../model/boxNow.ts';

it('empties at Cancel, and Undo fills it again (P7)', () => {
  const cid = toClassId('cancels');
  boxOpened(cid, false);
  boxCancelled(cid);
  expect(readBoxNow(cid)).toMatchObject({ isOpen: false, canUndo: false });
  boxOpened(cid, true);
  boxWrote(cid, { ...readBoxNow(cid).words, text: 'Half' });
  boxCancelled(cid);
  expect(readBoxNow(cid)).toMatchObject({ isOpen: false, canUndo: true, words: { text: '' } });
  boxRestored(cid);
  expect(readBoxNow(cid)).toMatchObject({ isOpen: true, canUndo: false, words: { text: 'Half', hasLink: true } });
  boxCancelled(cid);
  boxOpened(cid, false);
  expect(readBoxNow(cid)).toMatchObject({ canUndo: false, words: { text: '' } });
});
