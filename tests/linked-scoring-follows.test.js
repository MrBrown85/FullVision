/**
 * Work that is in another class too, where the copy has Max Points of its own. A change from Points to another scoring is
 * made there as well, so both classes are graded the same way; a change to Max Points alone leaves the copy's own. Both are
 * what the old app did (teacher/assessment-copy.ts, planLinkedEdit).
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, useDoor } from './helpers/class-on-door.js';

const [HERE, THERE] = ['8-1', '8-2'];
let copies, layer;
beforeAll(async () => {
  useDoor();
  copies = await import('../data-api/linkedCopies.ts');
  ({ layer } = await import('../data-api/parts.ts'));
});

const classWith = (id, outOf) => ({
  id,
  fields: { name: `Science ${id}`, grade: '8', gradingStyle: 'both' },
  things: [
    ['assessment', `lab-${id}`, { title: 'Lab', scoring: 'points', outOf, assigned: '2026-10-05', copyGroup: 'labs' }],
  ],
});

/** The same change, made in the other class. Answers with what it says it keeps there, and how the copy is scored then. */
async function changed(fields, own) {
  await openOnDoor(classWith(HERE, 20), classWith(THERE, own));
  const before = { ...layer().work.read(HERE, `lab-${HERE}`) };
  layer().work.set(HERE, before.id, fields);
  const after = { ...layer().work.read(HERE, before.id) };
  const changes = await copies.readLinkedChanges(HERE, before, after);
  copies.makeLinkedChanges(
    HERE,
    before,
    after,
    changes.map(({ copy }) => copy),
  );
  const { scoring, outOf } = layer().work.read(THERE, `lab-${THERE}`);
  return { scoring, outOf, keeps: changes.flatMap(({ keeps }) => keeps) };
}

it.each([20, 30])('Points to Complete/Incomplete goes to a copy out of %d', async own => {
  const now = await changed({ scoring: 'complete', outOf: null }, own);
  expect(now).toEqual({ scoring: 'complete', outOf: null, keeps: [] });
});

it('a copy out of 20 follows to 40, and one with a total of its own keeps it', async () => {
  expect(await changed({ outOf: 40 }, 20)).toMatchObject({ scoring: 'points', outOf: 40 });
  expect(await changed({ outOf: 40 }, 30)).toMatchObject({ scoring: 'points', outOf: 30 });
});
