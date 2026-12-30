/**
 * Who can see what: a student's work added from one pile with two classes' papers in it. Each file goes to the student it
 * names, in their own class; a name both classes have waits for the teacher; and what is sent is in that class alone. On the
 * new layer the live site runs on. The browser test that held it runs on the old layer alone (e2e/new-add-work.spec.js,
 * "one pile, two classes").
 */
import { beforeAll, expect, it } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('../data-api/open.ts')),
    ...(await import('../data-api/addWork.ts')),
    ...(await import('../data-api/sameAssessment.ts')),
    ...(await import('../features/add-work/model/match.ts')),
    ...(await import('../features/add-work/model/pile.ts')),
    ...(await import('../features/add-work/model/run.ts')),
    ...(await import('../features/add-work/model/send.ts')),
    ...(await import('../features/add-work/model/twoClasses.ts')),
    ...(await import('../features/add-work/model/where.ts')),
    ...(await import('../features/add-work/model/writes.ts')),
  };
});

const FIELDS = { grade: '8', gradingStyle: 'proficiency', studentPage: true, sendWork: true };
const [FIRST, SECOND] = ['block-a', 'block-b'];
const lab = (id, title) => ['assessment', id, { title, scoring: 'levels', assigned: '2026-11-01', takes: ['photo'] }];
/** Each class has a Mei Ito, and one student the other hasn't. */
const CLASSES = [
  {
    id: FIRST,
    fields: { ...FIELDS, name: 'Block A' },
    things: [...studentNamed('a-mei', 'Mei', 'Ito'), ...studentNamed('ash', 'Ash', 'Lake'), lab('a-lab', 'Cell Lab')],
  },
  {
    id: SECOND,
    fields: { ...FIELDS, name: 'Block B' },
    things: [
      ...studentNamed('b-mei', 'Mei', 'Ito'),
      ...studentNamed('xi', 'Ximena', 'Quill'),
      lab('b-lab', ' cell  LAB'),
    ],
  },
];

/** A page's own words are its picture, so it is known again on the server. */
const pageOf = words => ({ blob: new Blob([words]), thumb: new Blob(['small']), hash: words, width: 3, height: 4 });
const placed = ({ files }) => Object.fromEntries(files.map(({ name, studentId }) => [name, studentId]));
/** Whose each file in a class is, as another device is given it. */
async function filesIn(server, classId) {
  const { things } = await server.read(classId);
  const of = Object.fromEntries(things.filter(({ thing }) => thing === 'handin').map(({ id, fields }) => [id, fields]));
  return things
    .filter(({ thing }) => thing === 'file')
    .map(({ fields }) => [of[fields.handin].student, of[fields.handin].work, fields.sha256]);
}

/** The server says a file has come once it is in the class's own place. */
function takesFiles(server) {
  const [ask, put, came] = [server.ask.bind(server), server.put, []];
  server.put = (name, data) => {
    came.push(name);
    return put(name, data);
  };
  server.ask = async (name, asks) =>
    name === 'files_arrived'
      ? asks.p_files.filter(id => came.some(each => each.startsWith(`${asks.p_class}/${id}`)))
      : ask(name, asks);
}

it('each file goes to its own student in their own class, and a name in both waits and is not sent', async () => {
  const { server, started } = await startLive(CLASSES, takesFiles);
  await started;
  await app.openClass(SECOND);
  await app.openClass(FIRST);
  await app.lookForWorkIn(FIRST);

  // The teacher says the pile has the other class's too.
  const first = { classId: FIRST, assessmentId: 'a-lab' };
  const [other] = app.readSameWork(FIRST, 'a-lab');
  expect(other).toEqual({ classId: SECOND, assessmentId: 'b-lab', className: 'Block B' });
  let pile = app.NO_FILES;
  const names = ['Mei Ito', 'Ash Lake', 'Ximena Quill'];
  for (const name of names)
    pile = app.fileRead(
      pile,
      { id: name, name: `${name}.jpg`, pages: 1, refusal: '' },
      app.matchIn([first], `${name}.jpg`),
    );
  // Block A's page knows one Mei, and nobody named Ximena.
  expect(placed(pile)).toEqual({ 'Mei Ito.jpg': 'a-mei', 'Ash Lake.jpg': 'ash', 'Ximena Quill.jpg': null });
  expect(await app.readOtherClass(other)).toBe('read');
  const both = [first, { classId: other.classId, assessmentId: other.assessmentId }];
  await app.lookForWorkIn(SECOND);
  pile = app.noticed(both, app.secondClassOn(both, pile).pile);
  expect(placed(pile)).toEqual({ 'Mei Ito.jpg': null, 'Ash Lake.jpg': 'ash', 'Ximena Quill.jpg': 'xi' });

  let adding = { pile, run: app.NOT_RUN };
  const pages = new Map(names.map(name => [name, [pageOf(name)]]));
  await app.sendAll(app.writesOf(both, adding, 'all'), pages, next => (adding = next(adding)));

  expect(await filesIn(server, FIRST)).toEqual([['ash', 'a-lab', 'Ash Lake']]);
  expect(await filesIn(server, SECOND)).toEqual([['xi', 'b-lab', 'Ximena Quill']]);
  expect(placed(adding.pile)).toEqual({ 'Mei Ito.jpg': null });

  // The second class taken off again: its student has no file here to be sent by mistake.
  const off = app.secondClassOff(both, pile).pile;
  expect(placed(off)).toMatchObject({ 'Ash Lake.jpg': 'ash', 'Ximena Quill.jpg': null });
});
