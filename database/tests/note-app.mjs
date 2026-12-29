// One device open on a class, with its notes as the screens have them, for the tests.
import { randomUUID } from 'node:crypto';
import { openBulletins } from '../../layer/bulletins.ts';
import { openFeedback } from '../../layer/feedback.ts';
import { openFiles } from '../../layer/files.ts';
import { openForms } from '../../layer/forms.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { openObservations } from '../../layer/observations.ts';
import { openOwn } from '../../layer/own.ts';
import { openProgress } from '../../layer/progress.ts';
import { openThings } from '../../layer/things.ts';
import { appFor } from './app.mjs';
import { server } from './server.mjs';

export async function noteApp(room, store = memoryStore(randomUUID())) {
  const app = await appFor(room, room.owner, store);
  await app.open(room.owner);
  const things = openThings(app);
  const now = () => new Date();
  const files = openFiles({ changes: app, store, door: server.door(room.owner) });
  const needs = { changes: app, things, now, newId: randomUUID };
  return {
    app,
    things,
    files,
    observations: openObservations(needs),
    progress: openProgress(needs),
    forms: openForms(needs),
    feedback: openFeedback(needs),
    bulletins: openBulletins({
      ...needs,
      files,
      readers: (classId, ids) => server.readers(room.owner, classId, ids),
    }),
    own: openOwn({ ...needs, teacher: room.owner, uses: () => server.starterUses(room.owner) }),
    /** Closed, and opened again on what the device kept. */
    close: () => noteApp(room, store),
  };
}

/** Two devices of one teacher, both up to date. */
export async function twoApps(room) {
  const both = [await noteApp(room), await noteApp(room)];
  for (const { app } of both) await app.send();
  return both;
}

/** What a device that has never been here finds. */
export async function freshApp(room) {
  const device = await noteApp(room);
  await device.app.send();
  return device;
}
