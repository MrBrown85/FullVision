// The files in changes/ say every step the live database took: undone one by one, the files' database is the one from before the
// first, and made again it is the files' own. So a file changed with no change written, or an undo that leaves something, fails.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { BASELINE, CHANGES, differences, make, makeLive, shape, undo } from '../changes.mjs';

let stop = () => {};
before(async () => (stop = await makeLive()));
after(() => stop());

test('the baseline and the changes give the same database as the files', async () => {
  const files = await shape();
  for (const change of CHANGES.toReversed()) await undo(change);
  assert.deepEqual(differences(BASELINE, await shape()), []);
  for (const change of CHANGES) await make(change);
  assert.deepEqual(differences(files, await shape()), []);
});
