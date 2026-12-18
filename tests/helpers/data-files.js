// Every file the data layer is made of: shared/data.ts and each shared/data-*.ts
// beside it. A test that reads the data layer takes this list, so a file cut out
// of data.js later is read without anyone adding it to the test.
import { readdirSync } from 'fs';

const ROOT = new URL('../../', import.meta.url).pathname;

/** Paths from the repo root, shared/data.ts first, the rest in name order. */
export function dataFiles() {
  return [
    'shared/data.ts',
    ...readdirSync(ROOT + 'shared')
      .filter(f => /^data-.*\.(js|ts)$/.test(f))
      .sort()
      .map(f => 'shared/' + f),
  ];
}
