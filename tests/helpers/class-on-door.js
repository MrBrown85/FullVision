/**
 * Made-up classes on the new data layer, with data-api/<name>.ts in the place of data-api/<name>.ts as the live site has it
 * (scripts/new-door.mjs): a test asks the pages' own files, and nothing is kept or sent.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import { demoServer } from '../../layer/demo/server.ts';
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
  const asked = new Set();
  // A new file may hand on what it replaces: that name is today's. Here, unlike in a build (scripts/new-door.mjs), what it
  // hands on can be this very stand-in, which then asks it again.
  const read = name => {
    if (asked.has(name)) return todays[name];
    asked.add(name);
    try {
      return own[name] ?? todays[name];
    } finally {
      asked.delete(name);
    }
  };
  return Object.defineProperties(
    {},
    Object.fromEntries(names.map(name => [name, { enumerable: true, get: () => read(name) }])),
  );
}

const loading = [];
/** Once every file `useDoor` was told builds on today's is there. */
export const doorReady = () => Promise.all(loading);

/** For a data-api/ file that uses its twin in data-api/, which isn't there until this answers: its own names are read once it
    has loaded, and all it takes from its twin is today's. */
function onTodays(todays, file) {
  let own = null;
  loading.push(import(file).then(loaded => (own = loaded)));
  const its = [...readFileSync(file, 'utf8').matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map(
    at => at[1],
  );
  const read = name => (its.includes(name) ? own : todays)[name];
  const names = [...new Set([...Object.keys(todays), ...its])];
  return Object.defineProperties(
    {},
    Object.fromEntries(names.map(name => [name, { enumerable: true, get: () => read(name) }])),
  );
}

/** Call it first, then import the pages' files (`await import`). `buildsOnTodays`: data-api/ files a test goes through that
    call a function of their twin in data-api/. Then `await doorReady()` too. */
export function useDoor(...buildsOnTodays) {
  for (const file of readdirSync('door')) {
    const [todays, own] = [resolve('data-api', file), resolve('door', file)];
    if (!file.endsWith('.ts') || !existsSync(todays)) continue;
    const isOnTodays = buildsOnTodays.includes(file.replace('.ts', ''));
    vi.doMock(todays, async original =>
      isOnTodays ? onTodays(await original(), own) : inPlace(await original(), await import(own)),
    );
  }
}

/** A class's own fields, everything in it as [thing, id, fields], and its marks as the layer's edits. Answers with the
    layer's parts, and `waiting`: what a class has to send, oldest first. */
export const openOnDoor = (...classes) => openWithServer(nobody, ...classes);

/** The same, with a server that answers as `exchange` does. */
export const openWithServer = (exchange, ...classes) =>
  openWith({ exchange, classes: nobody }, classes, (parts, { id, fields, things, marks = [] }) => {
    const all = [['class', id, fields], ...things];
    parts.things.make(
      id,
      all.map(([thing, one, put], position) => ({ thing, id: one, fields: { position, ...put } })),
    );
    if (marks.length) parts.changes.add(id, marks);
  });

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

async function openWith(server, classes, fill) {
  const { openFor, putTogether } = await import('../../data-api/parts.ts');
  const { noteChoice, tellPages } = await import('../../data-api/changes.ts');
  const store = memoryStore('made-up');
  const parts = putTogether({
    teacher: 'teacher',
    server,
    store,
    door: { put: nobody, arrived: nobody, get: nobody },
    changed: noteChoice,
  });
  const own = classes.map(({ id, fields }) => ({ ...fieldsFrom('class', field => fields[field]), id, role: 'owner' }));
  openFor({ ...parts, classes: { read: () => own, refresh: nobody } });
  for (const one of classes) {
    await parts.changes.open(one.id);
    fill(parts, one);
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
