/**
 * Who can see what: a class that didn't load, asked for again with Try Again (data-api/readAgain.ts), comes after the teacher has
 * gone on to another. It is only had ready: the class they picked stays the one open, here and on their other devices. On
 * the new layer the live site runs on. The browser test that held it runs on the old layer alone
 * (e2e/new-gradebook-opening.spec.js, "an answer to Try Again").
 */
import { beforeAll, expect, it, vi } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('../data-api/classes.ts')),
    ...(await import('../data-api/open.ts')),
    ...(await import('../data-api/readAgain.ts')),
    ...(await import('../data-api/students.ts')),
    ...(await import('../data-api/parts.ts')),
  };
});

const FIELDS = { grade: '8', gradingStyle: 'proficiency' };
const [HERE, LATE] = ['picked', 'late'];
/** The students of the class on screen. */
const shown = () => app.readStudents(app.openClassId(), 'lastName').map(({ name }) => name);

it('a class that comes late from Try Again leaves the one picked since open, with its own students', async () => {
  const { server, started } = await startLive([
    { id: HERE, fields: { ...FIELDS, name: 'Science 8' }, things: studentNamed('ash', 'Ash', 'Lake') },
    { id: LATE, fields: { ...FIELDS, name: 'Math 9' }, things: studentNamed('bo', 'Bo', 'Ray') },
  ]);
  await started;
  await app.openClass(HERE);

  server.isOff = true;
  await app.openClass(LATE).catch(() => undefined);
  expect(app.readClassState(LATE)).toBe('failed');

  server.isOff = false;
  const land = server.hold(LATE);
  const again = app.readClassAgain(LATE);
  await vi.waitFor(() => expect(server.asked.at(-1)).toBe(LATE));
  await app.openClass(HERE);
  land();
  await again;

  expect(app.isHere(LATE)).toBe(true);
  expect(app.openClassId()).toBe(HERE);
  expect(shown()).toEqual(['Ash Lake']);
  expect(app.layer().own.choice('open_class')).toBe(HERE);
  // It was only late.
  await app.openClass(LATE);
  expect(shown()).toEqual(['Bo Ray']);
});
