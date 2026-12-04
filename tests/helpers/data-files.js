// Every file the data layer is made of: shared/data.js and each shared/data-*.js
// beside it. A test that reads the data layer takes this list, so a file cut out
// of data.js later is read without anyone adding it to the test.
import { readdirSync } from 'fs';

const ROOT = new URL('../../', import.meta.url).pathname;

/** Paths from the repo root, shared/data.js first, the rest in name order. */
export function dataFiles() {
  return [
    'shared/data.js',
    ...readdirSync(ROOT + 'shared')
      .filter(f => /^data-.*\.js$/.test(f))
      .sort()
      .map(f => 'shared/' + f),
  ];
}
