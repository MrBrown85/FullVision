/**
 * Who can see what: a class list chosen for Import Roster is read on this device and held only on the page. Nothing of it is
 * kept, sent or written to the console until Add is pressed, and then only those ticked. An email in it goes nowhere, ever. On
 * the new layer the live site runs on. The browser test that held it runs on the old layer alone
 * (e2e/new-import-roster.spec.js, "keeps and sends nothing").
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { draw, takeAway, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/students.ts')),
    ...(await import('../data-api/sending.ts')),
    ...(await import('../features/class-settings/web/listReader.ts')),
    ...(await import('../features/class-settings/web/useImport.ts')),
  };
});
afterEach(() => {
  takeAway();
  vi.restoreAllMocks();
});

const LIST = [
  'Legal Surname,Legal First Name,Student Number,Grade,Student Email,Parent Email',
  'Marsh,Kit,100001,8,k.marsh@home.example,marsh.family@home.example',
  'Lee,Rowan,100002,8,rowan@home.example,',
].join('\n');
const OF_THE_FILE = /marsh|rowan|10000[12]|home\.example/i;
const EMAIL = /home\.example|e-?mail/i;

/** The class list checked in Import Roster, as the page holds it. */
async function choose(n, things) {
  const classId = `import-${n}`;
  const { server, started } = await startLive([{ id: classId, fields: { name: 'Science 8', grade: '8' }, things }]);
  await started;
  await app.sendNow();
  const said = ['log', 'info', 'warn', 'error', 'debug'].map(name => vi.spyOn(console, name).mockImplementation(() => undefined)); // prettier-ignore
  const before = JSON.stringify({ ...localStorage });
  const { list, card } = await app.listReader().read(new File([LIST], 'list.csv'));
  expect(card.kind).toBe('read');
  let importing;
  const onDone = vi.fn();
  await draw(
    app.createElement(() => {
      importing = app.useImport(classId, list, onDone);
      return null;
    }),
  );
  await app.sendNow(classId);
  return {
    ...{ classId, server, onDone, before },
    page: () => importing,
    /** All that has left the page: sent, kept on this device, or in the console. */
    left: () => JSON.stringify([server.sent, { ...localStorage }, { ...sessionStorage }, said.map(({ mock }) => mock.calls)]), // prettier-ignore
  };
}
/** Everything the server has of the class. */
const kept = async ({ server, classId }) => (await server.read(classId)).things;

it('nothing of it leaves the page before Add is pressed, and Cancel leaves nothing', async () => {
  const list = await choose('cancel', []);
  expect(list.page().plan.added.map(({ student }) => student.lastName)).toEqual(['Marsh', 'Lee']);
  expect(list.server.sent).toEqual([]);
  expect(JSON.stringify({ ...localStorage })).toBe(list.before);
  expect(list.left()).not.toMatch(OF_THE_FILE);
  takeAway();
  await app.sendNow(list.classId);
  expect(list.left()).not.toMatch(OF_THE_FILE);
  expect(await kept(list)).toHaveLength(1);
});

it('Add sends those ticked, by name and number, and no email', async () => {
  const list = await choose('add', []);
  const lee = list.page().plan.added.find(({ student }) => student.lastName === 'Lee');
  list.page().tick([lee.key], false);
  await vi.waitFor(() => expect(list.page().foot).toMatchObject({ mayGo: true, button: 'Add 1 Student' }));
  list.page().save();
  expect(list.onDone).toHaveBeenCalledOnce();
  await app.sendNow(list.classId);
  const people = (await kept(list)).filter(({ thing }) => thing === 'person').map(({ fields }) => fields);
  expect(people).toHaveLength(1);
  expect(people[0]).toMatchObject({ firstName: 'Kit', lastName: 'Marsh', schoolNumber: '100001' });
  expect(list.left()).toMatch(/Marsh/);
  expect(list.left()).not.toMatch(/Rowan|100002/);
  expect(list.left()).not.toMatch(EMAIL);
  expect(JSON.stringify(await kept(list))).not.toMatch(EMAIL);
});

it('nor when the list changes students already there', async () => {
  const list = await choose('again', studentNamed('kit', 'Kit', 'Marsh'));
  expect(list.server.sent).toEqual([]);
  list.page().save();
  await app.sendNow(list.classId);
  expect(list.server.sent.length).toBeGreaterThan(0);
  expect(list.left()).toContain('100002');
  expect(list.left()).not.toMatch(EMAIL);
  expect(JSON.stringify(await kept(list))).not.toMatch(EMAIL);
});
