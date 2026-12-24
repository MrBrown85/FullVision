import { expect, it } from 'vitest';
import { listReader } from '../web/listReader.ts';

/** A file whose words come when `arrive` is called. */
function slow(name: string) {
  const file = new File([], name);
  let arrive = (_text: string) => {};
  file.text = () => new Promise(resolve => (arrive = resolve));
  return { file, arrive: (text: string) => arrive(text) };
}

it('goes by the last file chosen, however long an earlier one takes', async () => {
  const reader = listReader();
  const first = slow('first.csv');
  const reading = reader.read(first.file);
  expect(await reader.read(new File(['Name\nKit Marsh'], 'last.csv'))).toMatchObject({ fileName: 'last.csv' });
  first.arrive('Name\nRowan Fairweather');
  expect(await reading).toBeNull();
});

it('says nothing of a file once Cancel is pressed', async () => {
  const reader = listReader();
  const first = slow('first.csv');
  const reading = reader.read(first.file);
  reader.stop();
  first.arrive('Name\nKit Marsh');
  expect(await reading).toBeNull();
});

it('says that a file couldn’t be read, and not that it is empty', async () => {
  const file = new File(['Name\nKit Marsh'], 'moved.csv');
  file.text = () => Promise.reject(new DOMException('gone', 'NotFoundError'));
  expect((await listReader().read(file))?.card).toMatchObject({ kind: 'not read' });
});
