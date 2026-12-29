// What a visitor has done in Demo Mode, kept by the iPhone app in the browser's place (../../demo/log.ts).
import type { DemoLog, Entry } from '../../demo/log.ts';
import { inTurn, row, shelf } from '../shelf.ts';

const NAME = 'fullvision demo log';
const ENTRIES = `${NAME} entries`;
const ABOUT = `${NAME} about`;
const fileId = (name: string): string => `${NAME} ${name}`;

const entries = (): readonly (readonly [number, Entry])[] =>
  shelf()
    .read<Entry>(ENTRIES)
    .map(([number, entry]) => [Number(number), entry] as const);

export async function openDemoLog(now: () => number): Promise<DemoLog> {
  const [kept] = shelf().read<number>(ABOUT);
  const opened = kept?.[1] ?? now();
  if (!kept) shelf().write([row(ABOUT, 'opened', opened)]);
  let last = entries().at(-1)?.[0] ?? 0;
  return {
    opened,
    shelf: {
      get: async name => (await shelf().files.blobs(fileId(name)))?.photo,
      put: (name, data) =>
        shelf().files.putAll([{ meta: { id: fileId(name), owner: NAME }, photo: data, thumb: null }]),
    },
    after: async number => entries().filter(([each]) => each > number),
    async add(entry) {
      last += 1;
      shelf().write([row(ENTRIES, String(last), entry)]);
      return last;
    },
    alone: inTurn(),
  };
}

export async function forgetDemoLog(): Promise<void> {
  shelf().write([{ space: ENTRIES }, { space: ABOUT }]);
  const files = (await shelf().files.list()).filter(({ owner }) => owner === NAME);
  if (files.length) await shelf().files.remove(files.map(({ id }) => id));
}
