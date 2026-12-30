/**
 * Made-up classes on the new data layer, with door/<name>.ts in the place of data-api/<name>.ts as the live site has it
 * (scripts/new-door.mjs): a test asks the pages' own files, and nothing is kept or sent.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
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

const loading = [];
/** Once every file `useDoor` was told builds on today's is there. */
export const doorReady = () => Promise.all(loading);

/** For a door/ file that uses its twin in data-api/, which isn't there until this answers: its own names are read once it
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

/** Call it first, then import the pages' files (`await import`). `buildsOnTodays`: door/ files a test goes through that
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

/** A class's own fields, everything in it as [thing, id, fields], and its marks as the layer's edits. */
export async function openOnDoor(...classes) {
  const { openFor, putTogether } = await import('../../door/parts.ts');
  const { noteChoice } = await import('../../door/changes.ts');
  const parts = putTogether({
    teacher: 'teacher',
    server: { exchange: nobody, classes: nobody },
    store: memoryStore('made-up'),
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
  noteChoice();
  return parts;
}

/** A student and the person they are. */
export const studentNamed = (id, firstName, lastName) => [
  ['person', `${id}-person`, { firstName, lastName }],
  ['student', id, { person: `${id}-person` }],
];
