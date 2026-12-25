// The files chosen for a box: how many it is waiting for, and that Cancel leaves none to come into the next one.
import { expect, it } from 'vitest';
import type { NewBulletinFile } from '../../../data-api/bulletinFiles.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { ended } from '../model/box.ts';
import { fileCame, filesComing, readBox, setBox } from '../model/boxes.ts';

const made = (key: string, pages: number): NewBulletinFile => ({ key, kind: 'pdf', name: key, pages });

it('takes each as it is made, says why one was refused, and holds 20 pages at most (Q10 Q12)', () => {
  const cid = toClassId('files');
  filesComing(cid, 4);
  fileCame(cid, made('a', 12), null);
  fileCame(cid, null, 'locked');
  expect(readBox(cid).note).toBe('That PDF has a password. Save a copy without one, then add it.');
  fileCame(cid, made('b', 9), null);
  expect(readBox(cid)).toMatchObject({ making: 1, note: 'A bulletin can hold up to 20 pages in all.' });
  expect(readBox(cid).files.map(({ key }) => key)).toEqual(['a']);
  setBox(cid, ended);
  fileCame(cid, made('c', 1), null);
  expect(readBox(cid).files).toEqual([]);
});
