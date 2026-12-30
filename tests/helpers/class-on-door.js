/**
 * Made-up classes on the new data layer, with door/<name>.ts in the place of data-api/<name>.ts as the live site has it
 * (scripts/new-door.mjs): a test asks the pages' own files, and nothing is kept or sent.
 */
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import { memoryStore } from '../../layer/memory-store.ts';
import { fieldsFrom } from '../../layer/things.ts';

let stopTelling = () => undefined;
const nobody = () => Promise.reject(new Error('There is no server here.'));

/** A server that says no to all it is sent. */
export async function refused({ changes }) {
  const outcomes = changes.map(({ id }) => ({ id, is: 'refused', why: 'not allowed' }));
  return { number: 1, whole: false, outcomes, things: [], marks: [], returns: [] };
}

/** One file's names, each read when it is asked for: files that import each other are not whole as they load. */
function inPlace(todays, own) {
  const names = [...new Set([...Object.keys(todays), ...Object.keys(own)])];
  // A new file may hand on what it replaces: that name is today's.
  const read = name => own[name] ?? todays[name];
  return Object.defineProperties(
    {},
    Object.fromEntries(names.map(name => [name, { enumerable: true, get: () => read(name) }])),
  );
}

/** Call it first, then import the pages' files (`await import`). */
export function useDoor() {
  for (const file of readdirSync('door')) {
    const todays = resolve('data-api', file);
    if (!file.endsWith('.ts') || !existsSync(todays)) continue;
    vi.doMock(todays, async original => inPlace(await original(), await import(resolve('door', file))));
  }
}

/** A class's own fields, everything in it as [thing, id, fields], and its marks as the layer's edits. Answers with the
    layer's parts, and `waiting`: what a class has to send, oldest first. */
export const openOnDoor = (...classes) => openWithServer(nobody, ...classes);

/** The same, with a server that answers as `exchange` does. */
export async function openWithServer(exchange, ...classes) {
  const { openFor, putTogether } = await import('../../door/parts.ts');
  const { noteChoice, tellPages } = await import('../../door/changes.ts');
  const store = memoryStore('made-up');
  const parts = putTogether({
    teacher: 'teacher',
    server: { exchange, classes: nobody },
    store,
    door: { put: nobody, arrived: nobody, get: nobody },
    changed: noteChoice,
  });
  const own = classes.map(({ id, fields }) => ({ ...fieldsFrom('class', field => fields[field]), id, role: 'owner' }));
  openFor({ ...parts, classes: { read: () => own, refresh: nobody } });
  for (const { id, fields, things, marks = [] } of classes) {
    await parts.changes.open(id);
    const all = [['class', id, fields], ...things];
    parts.things.make(
      id,
      all.map(([thing, one, put], position) => ({ thing, id: one, fields: { position, ...put } })),
    );
    if (marks.length) parts.changes.add(id, marks);
  }
  stopTelling();
  stopTelling = tellPages(parts.changes);
  noteChoice();
  return { ...parts, waiting: async classId => (await store.glance(classId)).waiting };
}

/** A student and the person they are. */
export const studentNamed = (id, firstName, lastName) => [
  ['person', `${id}-person`, { firstName, lastName }],
  ['student', id, { person: `${id}-person` }],
];
