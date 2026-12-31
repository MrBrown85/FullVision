/**
 * A save: a student's boxes in Class Settings (features/class-settings/web/StudentsTable.tsx). Each saves as it is left, once.
 * One that is refused says so in its row and changes nothing kept, and a newer value from another device takes its place. On
 * the new layer the live site runs on. The browser tests that held it run on the old layer alone
 * (e2e/new-class-settings-students.spec.js).
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { alerts, boxFor, draw, enter, leave, press, takeAway, type, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/useDoor.ts')),
    ...(await import('../data-api/access.ts')),
    ...(await import('../data-api/classStudents.ts')),
    ...(await import('../data-api/saving.ts')),
    ...(await import('../features/class-settings/web/StudentsTable.tsx')),
    ...(await import('../data-api/sending.ts')),
  };
});
afterEach(takeAway);

const SOL = { id: 'sol', person: 'sol-person' };
const NOT_SAVED = 'The change was not saved. Try again.';

/** The Students tab's table on a class of two. */
async function openTable(n) {
  const id = `boxes-${n}`;
  const things = [...studentNamed('ash', 'Ash', 'Lake'), ...studentNamed(SOL.id, 'Sol', 'Zimmer')];
  const { server, started } = await startLive([{ id, fields: { name: 'Science 8', grade: '8' }, things }]);
  await started;
  await app.sendNow(id);
  const own = {
    ...{ classId: id, says: '', order: 'lastName', canChange: true, isNew: () => false },
    ...{ onSort: () => undefined, onOpen: () => undefined, onWithdraw: () => undefined },
    sideways: { more: {}, measure: () => undefined, watch: () => () => undefined },
  };
  const Page = () => {
    const rows = app.useDoor(() => app.readStudentRows(id, 'lastName'));
    return app.createElement(app.StudentsTable, { ...own, rows });
  };
  await draw(app.createElement(Page));
  /** A student as the server has them, for another device. */
  const kept = async who => {
    const { things: all } = await server.read(id);
    const read = one => all.find(each => each.id === one)?.fields;
    return { ...read(who.person), designations: read(who.id)?.designations ?? [] };
  };
  return { id, server, kept };
}
const box = (what, who = 'Sol Zimmer') => boxFor(`${what}, ${who}`);
/** The server says this teacher may only look, and this device hears. */
async function role(server, id, now) {
  server.role = now;
  app.startSending(); // which asks for the class list again
  await vi.waitFor(() => expect(app.may(id, 'manage')).toBe(now === 'owner'));
}

it('a box saves as it is left, once, trimmed, and one left as it was sends nothing', async () => {
  const { id, server, kept } = await openTable('leave');
  type(box('First name'), ' Solomon ');
  await app.sendNow(id);
  expect(server.sent).toEqual([]);
  leave(box('First name'));
  await app.sendNow(id);
  const put = { thing: 'person', id: SOL.person, part: 'firstName', put: 'Solomon' };
  expect(server.sent).toEqual([{ classId: id, edits: [put] }]);
  expect(await kept(SOL)).toMatchObject({ firstName: 'Solomon', lastName: 'Zimmer' });

  // Entered and left; typed over with the same; and put back with Escape.
  const last = box('Last name', 'Solomon Zimmer');
  enter(last);
  leave(last);
  type(last, 'Zimmerman');
  type(last, 'Zimmer');
  leave(last);
  type(last, 'Zimmerman');
  press(last, 'Escape');
  leave(last);
  await app.sendNow(id);
  expect(server.sent).toHaveLength(1);
});

it('a change that is refused says so in its row and is not kept, and the words stay until they are saved', async () => {
  const { id, server, kept } = await openTable('refused');
  await role(server, id, 'view');
  const first = box('First name');
  type(first, 'Solomon');
  leave(first);
  expect(alerts()).toEqual([NOT_SAVED]);
  expect(first.value).toBe('Solomon');
  expect(first.getAttribute('aria-invalid')).toBe('true');
  expect(app.setDesignation(id, SOL.id, 'ELL', true)).toBe('not allowed');
  await app.sendNow(id);
  expect(server.sent).toEqual([]);
  expect(await kept(SOL)).toMatchObject({ firstName: 'Sol', designations: [] });

  // With the saved words back there is nothing left to save, or to say.
  type(first, 'Sol');
  expect(alerts()).toEqual([]);
  type(first, 'Solomon');
  leave(first);
  expect(alerts()).toEqual([NOT_SAVED]);
  await role(server, id, 'owner');
  leave(first);
  expect(alerts()).toEqual([]);
  await app.sendNow(id);
  expect(await kept(SOL)).toMatchObject({ firstName: 'Solomon' });
});

it('one the server refuses is not kept here either, the other changes are, and the sync dot says so', async () => {
  const { id, server, kept } = await openTable('server');
  server.refuse(({ edits }) => (edits.some(({ put }) => put === 'Solomon') ? 'not possible' : ''));
  type(box('First name'), 'Solomon');
  leave(box('First name'));
  type(box('First name', 'Ash Lake'), 'Ashlyn');
  leave(box('First name', 'Ash Lake'));
  await app.sendNow(id);
  await vi.waitFor(() => expect(box('First name').value).toBe('Sol'));
  expect(box('First name', 'Ashlyn Lake').value).toBe('Ashlyn');
  expect(await kept(SOL)).toMatchObject({ firstName: 'Sol' });
  expect(await kept({ id: 'ash', person: 'ash-person' })).toMatchObject({ firstName: 'Ashlyn' });
  expect(app.readSaving().state).toBe('problem');
});

it('another device’s name takes the place of refused words, and the row says no more of them', async () => {
  const { id, server, kept } = await openTable('newer');
  await role(server, id, 'view');
  type(box('First name'), 'Solomon');
  leave(box('First name'));
  expect(alerts()).toEqual([NOT_SAVED]);
  await server.elsewhere(id, [{ thing: 'person', id: SOL.person, part: 'firstName', put: 'Solveig' }]);
  await app.sendNow(id);
  await vi.waitFor(() => expect(box('First name', 'Solveig Zimmer')).toBeDefined());
  const now = box('First name', 'Solveig Zimmer');
  expect(now.value).toBe('Solveig');
  expect(alerts()).toEqual([]);
  // Nothing of the refused words is left to be saved later.
  await role(server, id, 'owner');
  enter(now);
  leave(now);
  await app.sendNow(id);
  expect(await kept(SOL)).toMatchObject({ firstName: 'Solveig' });
});

it('going from one box to the next keeps what was said of the box left', async () => {
  const { id, server, kept } = await openTable('next');
  type(box('First name'), '');
  leave(box('First name'));
  expect(alerts()).toEqual(['First name is required.']);
  await role(server, id, 'view');
  type(box('Last name'), 'Zimmerman');
  leave(box('Last name'));
  enter(box('First name'));
  expect(alerts()).toEqual([NOT_SAVED]);
  expect(box('Last name').value).toBe('Zimmerman');
  await app.sendNow(id);
  expect(await kept(SOL)).toMatchObject({ firstName: 'Sol', lastName: 'Zimmer' });
});
