/**
 * Made-up classes on the data layer: a test asks the pages' own files (data-api/), and nothing is kept or sent.
 */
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
