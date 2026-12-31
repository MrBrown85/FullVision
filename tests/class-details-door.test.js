/**
 * A save: a class's name, block, description and Late Work Policy in Class Settings (features/class-settings/web/
 * DetailsTab.tsx). Each is one change, of that and nothing else, as its box is left, by whatever way: another box, another
 * class, or another page. On the new layer the live site runs on. The browser tests that held it run on the old layer alone
 * (e2e/new-class-settings.spec.js).
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { alerts, boxFor, draw, enter, leave, takeAway, type, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/useDoor.ts')),
    ...(await import('../data-api/classDetails.ts')),
    ...(await import('../features/class-settings/web/DetailsTab.tsx')),
    ...(await import('../data-api/sending.ts')),
  };
});
afterEach(takeAway);

const SAID = { block: 'A', description: 'Room 204', lateWork: 'Hand it in within a week.' };

/** Details open on the first of two classes. `show` opens it on another, as a press in the class list does. */
async function openDetails(n, own = {}) {
  const ids = [`details-${n}`, `other-${n}`];
  const [id, other] = ids;
  const { server, started } = await startLive([
    { id, fields: { name: 'Science 8', grade: '8', ...SAID, ...own } },
    { id: other, fields: { name: 'Art 9', grade: '9', description: 'Room 101\n' } },
  ]);
  await started;
  await app.readClassesIn(id);
  const Page = ({ classId }) => {
    const of = app.useDoor(() => app.readClassDetails(classId));
    return app.createElement(app.DetailsTab, { key: classId, of, ask: () => Promise.resolve(true) });
  };
  const show = classId => draw(app.createElement(Page, { classId }));
  await show(id);
  /** The class as the server has it, for another device. */
  const kept = async (classId = id) => {
    const { things } = await server.read(classId);
    return things.find(({ thing }) => thing === 'class').fields;
  };
  const edit = (part, put, classId = id) => ({ classId, edits: [{ thing: 'class', id: classId, part, put }] });
  return { id, other, server, show, kept, edit };
}
const chosen = () =>
  [...document.querySelectorAll('button[aria-pressed="true"], [role="radio"][aria-checked="true"]')].map(
    each => each.textContent,
  );

it('each saves as it is left, trimmed, as one change of its own', async () => {
  const { id, server, kept, edit } = await openDetails('each');
  type(boxFor('Class Name'), ' Science 9 ');
  await app.sendNow();
  expect(server.sent).toEqual([]);
  leave(boxFor('Class Name'));
  type(boxFor('Late Work Policy'), '');
  leave(boxFor('Late Work Policy'));
  expect(chosen()).toContain('A');
  type(boxFor('Other'), 'lunch club');
  leave(boxFor('Other'));
  await app.sendNow(id);
  expect(server.sent).toEqual([edit('name', 'Science 9'), edit('lateWork', null), edit('block', 'lunch club')]);
  expect(await kept()).toMatchObject({ name: 'Science 9', block: 'lunch club', description: 'Room 204' });
  expect((await kept()).lateWork ?? null).toBeNull();
  expect(chosen()).not.toContain('A');
});

it('the description is sent once, and not again when it is left as it was, whatever spaces it has', async () => {
  const { id, other, server, show, kept, edit } = await openDetails('once');
  type(boxFor('Description'), '  Room 310 ');
  leave(boxFor('Description'));
  await vi.waitFor(() => expect(boxFor('Description').value).toBe('Room 310'));
  enter(boxFor('Description'));
  leave(boxFor('Description'));
  await app.sendNow(id);
  expect(server.sent).toEqual([edit('description', 'Room 310')]);
  expect(await kept()).toMatchObject({ name: 'Science 8', ...SAID, description: 'Room 310' });

  await show(other);
  enter(boxFor('Description'));
  leave(boxFor('Description'));
  await app.sendNow(other);
  expect(server.sent).toHaveLength(1);
  expect((await kept(other)).description).toBe('Room 101\n');
});

it('a blank name is not saved', async () => {
  const { id, server, kept } = await openDetails('blank');
  type(boxFor('Class Name'), '  ');
  leave(boxFor('Class Name'));
  expect(document.body.textContent).toContain('A class needs a name.');
  await app.sendNow(id);
  expect(server.sent).toEqual([]);
  expect((await kept()).name).toBe('Science 8');
});

it.each([
  ['another class', ({ show, other }) => show(other)],
  ['another page, by a link, Back or Forward', async () => takeAway()],
])('what is typed is saved when the teacher goes to %s with the cursor still in the box', async (way, go) => {
  const page = await openDetails(way.length);
  type(boxFor('Description'), 'Half a thought');
  type(boxFor('Class Name'), 'Science 9');
  await go(page);
  await app.sendNow(page.id);
  await vi.waitFor(() => expect(page.server.sent).toHaveLength(2));
  expect(await page.kept()).toMatchObject({ name: 'Science 9', description: 'Half a thought' });
  expect((await page.kept(page.other)).description).toBe('Room 101\n');
  await page.show(page.id);
  expect(boxFor('Description').value).toBe('Half a thought');
});

it('with no internet a change shows at once, says nothing of it, and goes when there is some', async () => {
  const { id, server, kept } = await openDetails('offline');
  server.isOff = true;
  type(boxFor('Description'), 'Room 12');
  leave(boxFor('Description'));
  await expect(app.sendNow(id)).rejects.toThrow();
  expect(boxFor('Description').value).toBe('Room 12');
  expect(alerts()).toEqual([]);
  expect((await kept()).description).toBe('Room 204');
  server.isOff = false;
  await app.sendNow(id);
  expect((await kept()).description).toBe('Room 12');
  expect(boxFor('Description').value).toBe('Room 12');
});
