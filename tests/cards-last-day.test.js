/**
 * A save, and who can see what: the last day a class's student cards work, on the live site's data layer. It is kept with
 * the class. When the server refuses a new one the page must go back to the day the cards really stop on: a teacher who
 * reads another would think a lost card had stopped opening a student's grades.
 *
 * The rules are the old app's (tests/student-cards.test.js, Cards Work Until, signed in: "a change the server refuses goes
 * back to the server's day").
 */
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { useDoor } from './helpers/class-on-door.js';

const CID = 'cards-class';
/** What the class has on the server as each test starts. */
const [SET, SOONER] = ['2027-01-29', '2026-12-18'];

let app;
let server;
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00-07:00') });
  useDoor();
  app = {
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/changes.ts')),
    ...(await import('../data-api/cards.ts')),
    ...(await import('../data-api/session.ts')),
  };
});
afterAll(() => vi.useRealTimers());

beforeEach(async () => {
  const fields = { name: 'Science 8', grade: '8', studentPage: true, cardsWorkUntil: SET };
  const things = [
    { thing: 'class', id: CID, fields },
    { thing: 'person', id: 'person-ana', fields: { firstName: 'Ana', lastName: 'Abel' } },
    { thing: 'student', id: 'ana', fields: { person: 'person-ana', position: 0 } },
  ];
  server = await app.openAll([[CID, { things, marks: [] }]]);
  await send();
  // Her card, as the server lists it.
  const row = {
    id: 'card-1',
    student: 'ana',
    seq: 1,
    madeAt: '2026-11-02T18:00:00Z',
    printedAt: '2026-11-02T18:00:00Z',
  };
  vi.spyOn(app.cards, 'read').mockResolvedValue([row]);
});

async function send() {
  await app.layer().changes.send([CID]);
  app.noteChoice();
}
/** The server says no to every change it is sent. */
function refuse() {
  const { exchange } = server;
  server.exchange = async ({ changes, ...asked }) => {
    const answer = await exchange({ ...asked, changes: [] });
    return { ...answer, outcomes: changes.map(({ id }) => ({ id, is: 'refused', why: 'not yours to change' })) };
  };
}
const onServer = async () => {
  const { things } = await server.exchange({ device: 'another', classId: CID, since: null, changes: [] });
  return things.find(({ thing }) => thing === 'class').fields.cardsWorkUntil;
};
/** The day the page says, and the one on her card. */
const days = async () => [app.readUntil(CID).day, (await app.readCards(CID))[0].until];

it('keeps a new last day, on the server and on each card', async () => {
  expect(await days()).toEqual([SET, SET]);
  app.setUntil(CID, SOONER, () => undefined);
  await send();
  expect(await onServer()).toBe(SOONER);
  expect(await days()).toEqual([SOONER, SOONER]);
});

it('goes back to the day it was when the server refuses the new one, and the sync dot says so', async () => {
  refuse();
  app.setUntil(CID, SOONER, () => undefined);
  expect(await days()).toEqual([SOONER, SOONER]); // until the server has answered
  await send();
  expect(await onServer()).toBe(SET);
  expect(await days()).toEqual([SET, SET]);
  expect(app.readUntil(CID).chosen).toBe(SET);
  expect(app.layer().changes.saving()).toMatchObject({ waiting: 0, hasProblem: true });
});

it('goes back to a day chosen before when End of the School Year is refused, not to that end', async () => {
  refuse();
  app.setUntil(CID, null, () => undefined);
  expect(app.readUntil(CID).day).toBe('2027-06-30'); // no reporting period is ahead
  await send();
  expect(await days()).toEqual([SET, SET]);
});
