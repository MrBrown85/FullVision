import { expect, it, vi } from 'vitest';
import { toPageId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { makePictures } from '../web/pictures.ts';
import { ana, cell, cy } from './made.ts';

const [one, two] = [toPageId('one'), toPageId('two')];
const bens: Cell = cell;
const cys: Cell = { ...cell, studentId: cy.id };

/** Pictures that come only when the test says so. */
function made() {
  const waiting: { readonly key: string; readonly come: (address: string | null) => void }[] = [];
  const openPicture = vi.fn(
    ({ studentId }: Cell, id: string, size: string) =>
      new Promise<string | null>(come => void waiting.push({ key: `${studentId} ${id} ${size}`, come })),
  );
  const letGo = vi.fn();
  const pictures = makePictures({ letGo, openPicture });
  const come = async (key: string, address: string | null) => {
    waiting.find(each => each.key === key)?.come(address);
    await Promise.resolve();
    await Promise.resolve();
  };
  return { pictures, openPicture, letGo, come };
}

it('keeps a picture that comes late for the student it was asked for, and no other (D20)', async () => {
  const { pictures, come } = made();
  const leave = pictures.show(bens, one, 'page');
  leave();
  // Two students’ pages may even have one id.
  pictures.show(cys, one, 'page');
  await come('ben one page', 'blob:ben');
  expect(pictures.read(cys, one, 'page')).toEqual({ state: 'opening', address: '' });
  await come('cy one page', 'blob:cy');
  expect(pictures.read(cys, one, 'page').address).toBe('blob:cy');
  expect(pictures.read(bens, one, 'page').address).toBe('blob:ben');
});

it('drops a picture that comes after the Grader closed', async () => {
  const { pictures, letGo, come } = made();
  pictures.show(bens, one, 'page');
  pictures.shut();
  await come('ben one page', 'blob:ben');
  expect(letGo).toHaveBeenCalledWith('blob:ben');
  expect(pictures.read(bens, one, 'page').address).toBe('');
});

it('downloads nothing again on the way back (D19)', async () => {
  const { pictures, openPicture, come } = made();
  pictures.show(bens, one, 'page')();
  await come('ben one page', 'blob:ben');
  pictures.show(cys, one, 'page')();
  pictures.show(bens, one, 'page');
  expect(openPicture).toHaveBeenCalledTimes(2);
});

it('says which page failed, by itself, and asks for it again', async () => {
  const { pictures, openPicture, letGo, come } = made();
  pictures.show(bens, one, 'page');
  pictures.show(bens, two, 'page');
  await come('ben one page', null);
  await come('ben two page', 'blob:two');
  expect([one, two].map(id => pictures.read(bens, id, 'page').state)).toEqual(['failed', 'here']);
  pictures.ask(bens, one, 'page');
  expect(openPicture).toHaveBeenCalledTimes(3);
  pictures.broke(bens, two, 'page');
  expect(pictures.read(bens, two, 'page').state).toBe('failed');
  expect(letGo).toHaveBeenCalledWith('blob:two');
});

it('lets the longest unseen go when it holds many, and never one on screen', async () => {
  const { pictures, letGo, come } = made();
  pictures.show(bens, one, 'page');
  await come('ben one page', 'blob:ben');
  for (let at = 0; at < 61; at += 1) {
    pictures.ask({ ...cell, studentId: ana.id }, toPageId(`p${at}`), 'page');
    await come(`ana p${at} page`, `blob:${at}`);
  }
  expect(letGo.mock.calls).toEqual([['blob:0'], ['blob:1']]);
  expect(pictures.read(bens, one, 'page').address).toBe('blob:ben');
});
