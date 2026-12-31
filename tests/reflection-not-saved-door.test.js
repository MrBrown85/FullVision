/**
 * A save: a reflection the teacher has written that can't be saved (features/class-settings/web/Builder.tsx). They are told, it
 * stays as it was typed, also after the page is loaded again, and nothing half made is left. On the new layer the live site
 * runs on. The browser test that held it runs on the old layer alone (e2e/new-class-settings.spec.js, "a reflection that can't
 * be saved").
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { boxFor, draw, takeAway, type, usePage } from './helpers/live-page.js';
import { startLive, useLive } from './helpers/live-start.js';

// A preview in a phone's frame, which needs a browser.
vi.mock('../features/class-settings/web/TryReflection.tsx', () => ({ TryReflection: () => null }));

let app;
beforeAll(async () => {
  usePage();
  useLive();
  app = {
    ...(await import('react')),
    ...(await import('../data-api/access.ts')),
    ...(await import('../data-api/classDetails.ts')),
    ...(await import('../data-api/reflections.ts')),
    ...(await import('../data-api/saving.ts')),
    ...(await import('../data-api/sending.ts')),
    ...(await import('../features/class-settings/web/ReflectTab.tsx')),
  };
});
afterEach(takeAway);

const button = name => [...document.querySelectorAll('button')].find(each => each.textContent === name);
const press = name => button(name).dispatchEvent(new Event('click', { bubbles: true }));
const isUp = name => vi.waitFor(() => expect(button(name)).toBeDefined());

const TYPED = { Title: 'Exit Reflection', 'Question 1': 'What helped?', 'Option 1': 'Labs', 'Option 2': 'Notes' };
const typed = () => Object.fromEntries(Object.keys(TYPED).map(label => [label, boxFor(label)?.value]));

/** The Reflect tab, with a new reflection written and not saved. */
async function write(n) {
  const id = `reflect-${n}`;
  const fields = { name: 'Science 8', grade: '8', studentPage: true, reflect: true };
  const { server, started } = await startLive([{ id, fields, things: [] }]);
  await started;
  await app.sendNow(id);
  const open = () =>
    draw(
      app.createElement(app.ReflectTab, {
        ...{ of: app.readClassDetails(id), ask: () => Promise.resolve(true), say: () => undefined },
      }),
    );
  await open();
  press('New Reflection');
  await isUp('Save, Keep Off');
  for (const [label, words] of Object.entries(TYPED)) type(boxFor(label), words);
  expect(typed()).toEqual(TYPED);
  /** The reflections and questions the server has. */
  const kept = async () => (await server.read(id)).things.filter(({ thing }) => thing === 'form' || thing === 'ask');
  return { id, server, open, kept };
}

it('one that can’t be saved says so and stays as it was typed, and nothing of it is made', async () => {
  const { id, server, open, kept } = await write('failed');
  server.role = 'view';
  app.startSending(); // which asks for the class list again
  await vi.waitFor(() => expect(app.may(id, 'manage')).toBe(false));
  press('Save, Keep Off');
  const said = 'Could not save this reflection. Check the connection and try again.';
  await vi.waitFor(() => expect(document.body.textContent).toContain(said));
  expect(typed()).toEqual(TYPED);
  await app.sendNow(id);
  expect(server.sent).toEqual([]);
  expect(await kept()).toEqual([]);
  expect(app.readReflections(id).map(({ title }) => title)).not.toContain('Exit Reflection');

  // The page is loaded again: this device kept it.
  takeAway();
  await open();
  expect(boxFor('Title').value).toBe('Exit Reflection');
  const { cards } = JSON.parse(app.readDraft(id));
  expect(cards).toMatchObject([{ prompt: 'What helped?', options: { choices: ['Labs', 'Notes'] } }]);
});

it('one that is saved is made whole, once, and nothing is left to write again', async () => {
  const { id, server, kept } = await write('saved');
  press('Save, Keep Off');
  await isUp('New Reflection');
  await app.sendNow(id);
  expect(server.sent).toHaveLength(1);
  const [form, question, ...more] = await kept();
  expect(more).toEqual([]);
  expect(form.fields).toMatchObject({ kind: 'custom', title: 'Exit Reflection', isOn: false });
  expect(question.fields).toMatchObject({
    form: form.id,
    words: 'What helped?',
    options: { choices: ['Labs', 'Notes'] },
  });
  expect(app.readDraft(id)).toBe('');
});

it('one the server refuses is not half made, here or there, and the sync dot says so', async () => {
  const { id, server, kept } = await write('refused');
  server.refuse(({ edits }) => (edits.some(({ thing }) => thing === 'form' || thing === 'ask') ? 'not possible' : ''));
  press('Save, Keep Off');
  await isUp('New Reflection');
  await app.sendNow(id);
  expect(await kept()).toEqual([]);
  await vi.waitFor(() => expect(app.readReflections(id).map(({ title }) => title)).not.toContain('Exit Reflection'));
  expect(app.readSaving().state).toBe('problem');
});
