/**
 * Made-up classes on the new data layer, with door/<name>.ts in the place of data-api/<name>.ts as the live site has it
 * (scripts/new-door.mjs): a test asks the pages' own files, and nothing is kept or sent.
 */
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import { demoServer } from '../../layer/demo/server.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { fieldsFrom } from '../../layer/things.ts';

const nobody = () => Promise.reject(new Error('There is no server here.'));

/** One file's names, each read when it is asked for: files that import each other are not whole as they load. */
function inPlace(todays, own) {
  const names = [...new Set([...Object.keys(todays), ...Object.keys(own)])];
  const read = name => (name in own ? own : todays)[name];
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

/** The same for one class, with Demo Mode's server behind it: `parts.changes.send([id])` sends what waits. */
export async function openOnServer({ id, fields, things }) {
  const rows = [['class', id, fields], ...things].map(([thing, one, put], position) => ({
    thing,
    id: one,
    fields: { position, ...put },
  }));
  const server = demoServer({
    now: () => Date.now(),
    classIds: () => [id],
    classOf: asked => (asked === id ? { things: rows } : undefined),
    isOwn: () => false,
  });
  const parts = await openWith(server, [{ id, fields, things: [] }], () => {});
  await parts.changes.send([id]);
  return parts;
}

/** A class's own fields, everything in it as [thing, id, fields], and its marks as the layer's edits. */
export const openOnDoor = (...classes) =>
  openWith({ exchange: nobody, classes: nobody }, classes, (parts, { id, fields, things, marks = [] }) => {
    const all = [['class', id, fields], ...things];
    parts.things.make(
      id,
      all.map(([thing, one, put], position) => ({ thing, id: one, fields: { position, ...put } })),
    );
    if (marks.length) parts.changes.add(id, marks);
  });

async function openWith(server, classes, fill) {
  const { openFor, putTogether } = await import('../../door/parts.ts');
  const { noteChoice } = await import('../../door/changes.ts');
  const parts = putTogether({
    teacher: 'teacher',
    server,
    store: memoryStore('made-up'),
    door: { put: nobody, arrived: nobody, get: nobody },
    changed: noteChoice,
  });
  const own = classes.map(({ id, fields }) => ({ ...fieldsFrom('class', field => fields[field]), id, role: 'owner' }));
  openFor({ ...parts, classes: { read: () => own, refresh: nobody } });
  for (const one of classes) {
    await parts.changes.open(one.id);
    fill(parts, one);
  }
  noteChoice();
  return parts;
}

/** A student and the person they are. */
export const studentNamed = (id, firstName, lastName) => [
  ['person', `${id}-person`, { firstName, lastName }],
  ['student', id, { person: `${id}-person` }],
];
