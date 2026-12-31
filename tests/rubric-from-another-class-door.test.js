/**
 * A grade: a rubric brought from another class has its rows tied to the competencies of the same words here, so a mark on a
 * row counts for that one and no other. With another curriculum, or no such words, a row is tied to nothing. On the live
 * layer (data-api/rubricElsewhere.ts), read back from the server. The old app's were in tests/assessment.test.js.
 */
import { beforeAll, expect, it } from 'vitest';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('../data-api/rubricElsewhere.ts')),
    ...(await import('../data-api/rubricSave.ts')),
    ...(await import('../data-api/wholeRubric.ts')),
    ...(await import('../data-api/sending.ts')),
  };
});

/** A Lab rubric there: Fair Test on Planning, Table on Data, and Safety on a competency this class doesn't have. This
    class has the first two in the other order. */
async function open(n, courses) {
  const [here, there] = [`here-${n}`, `there-${n}`];
  const row = (id, name, competency) => ['criterion', id, { rubric: 'guide', name, competencies: [competency] }];
  const { server, started } = await startLive([
    {
      id: here,
      fields: { name: 'Science 9', grade: '9', gradingStyle: 'proficiency', method: 'average', courses: ['SCI9'] },
      things: [
        ['competency', 'h-data', { name: 'Data', position: 0 }],
        ['competency', 'h-plan', { name: 'Planning', position: 1 }],
      ],
    },
    {
      id: there,
      fields: { name: 'Science 9 B', grade: '9', courses },
      things: [
        ['competency', 't-plan', { name: 'Planning', position: 0 }],
        ['competency', 't-data', { name: 'Data', position: 1 }],
        ['competency', 't-safe', { name: 'Safety', position: 2 }],
        ['rubric', 'guide', { name: 'Lab Guide' }],
        row('fair', 'Fair Test', 't-plan'),
        row('table', 'Table', 't-data'),
        row('safe', 'Safe Bench', 't-safe'),
      ],
    },
  ]);
  await started;
  await app.lookInClass(there);
  const copy = app.broughtTo(here, there, app.readWholeRubric(there, 'guide'));
  await app.saveRubric(here, copy);
  await app.sendNow(here);
  const { things } = await server.read(here);
  const tied = things
    .filter(({ thing }) => thing === 'criterion')
    .map(({ fields }) => [fields.name, fields.competencies ?? []]);
  return { here, there, copy, server, tied: Object.fromEntries(tied) };
}

it('from a class of the same curriculum, each row goes to the competency of its own words here', async () => {
  const { tied, server, there, copy } = await open('same', ['SCI9']);
  expect(tied).toEqual({ 'Fair Test': ['h-plan'], Table: ['h-data'], 'Safe Bench': [] });
  // The first one is as it was, and the two share no row.
  const { things } = await server.read(there);
  const rows = things.filter(({ thing }) => thing === 'criterion');
  expect(rows.map(({ id, fields }) => [id, fields.competencies])).toEqual([
    ['fair', ['t-plan']],
    ['table', ['t-data']],
    ['safe', ['t-safe']],
  ]);
  expect(copy.rows.filter(({ id }) => rows.some(each => each.id === id))).toEqual([]);
});

it('from another curriculum no row is tied to anything', async () => {
  const { tied } = await open('other', ['SCI8']);
  expect(tied).toEqual({ 'Fair Test': [], Table: [], 'Safe Bench': [] });
});
