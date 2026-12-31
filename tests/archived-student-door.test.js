/**
 * A save, and who can see what: the page of a student in an archived class. It has that class's marks, not those of the class
 * in use, and a level set by hand there is kept in that class alone. On the new layer the live site runs on. The browser
 * test that held it runs on the old layer alone (e2e/new-student.spec.js, "an archived class’s student").
 */
import { beforeAll, expect, it } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('../data-api/classes.ts')),
    ...(await import('../data-api/open.ts')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/sending.ts')),
    ...(await import('../features/student/model/page.ts')),
    ...(await import('../features/student/model/setLevel.ts')),
  };
});

/** Each class has the same student with one piece of work, at a level of its own. */
const classOf = (id, name, level, isArchived) => ({
  id,
  fields: { name, isArchived, grade: '8', gradingStyle: 'proficiency', method: 'average' },
  things: [
    ...studentNamed('ash', 'Ash', 'Lake'),
    ['competency', 'plan', { name: 'Planning', words: '' }],
    ['assessment', 'lab', { title: `${name} Lab`, scoring: 'levels', competencies: ['plan'], assigned: '2026-10-02' }],
  ],
  marks: [{ student: 'ash', work: 'lab', parts: [{ part: 'level', competency: 'plan', put: { level, sign: 0 } }] }],
});
async function open(n) {
  const [now, old] = [`now-${n}`, `old-${n}`];
  const { server, started } = await startLive([
    classOf(now, 'Science 8', 2, false),
    classOf(old, 'Last Year', 4, true),
  ]);
  await started;
  return { server, now, old };
}
/** The overall level on Ash's page in a class, opened from a link as the page does. */
async function levelIn(classId) {
  await app.openClass(classId);
  return app.readStudentPage(classId, 'ash', { tab: 'grades', observation: '', hadWork: false }).shown.figures.level
    .word;
}
/** What a class keeps of the levels set by hand, as another device is given it. */
const setIn = async (server, classId) =>
  (await server.read(classId)).things.filter(({ thing }) => thing === 'progress').map(({ fields }) => fields.level);

it('has that class’s marks, and a level set by hand there is kept in that class alone', async () => {
  const { server, now, old } = await open(1);
  expect([await levelIn(now), await levelIn(old)]).toEqual(['Developing', 'Extending']);

  expect(app.saveLevel(old, 'ash', 'plan', { level: 1, reason: 'Seen in class' })).toBeNull();
  await app.sendNow(old);
  await app.sendNow(now);
  expect(await setIn(server, old)).toEqual([expect.objectContaining({ level: 1, reason: 'Seen in class' })]);
  expect(await setIn(server, now)).toEqual([]);
  expect([await levelIn(now), await levelIn(old)]).toEqual(['Developing', 'Emerging']);
});

it('is open until another class is, and is never the class FullVision opens on', async () => {
  const { now, old } = await open(2);
  await app.openClass(now);
  await app.openClass(old);
  expect(app.openClassId()).toBe(old);
  expect(app.layer().own.choice('open_class')).toBe(now);
  app.leaveArchived(); // the Dashboard does
  expect(app.openClassId()).toBe(now);
});
