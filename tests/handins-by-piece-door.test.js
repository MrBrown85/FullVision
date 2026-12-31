/**
 * Who can see what, and what waits to be graded: each student's own work is found for their piece, whoever of a group sent it,
 * and as it is now: after a save, after news from another device, and in each of two classes open together. What a class's
 * hand-ins and files say of a piece is looked up (layer/handins.ts), where every piece once went through all of them. Every
 * answer here is held to that walk, written out below, and the ones that matter to what is written by hand.
 */
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('../data-api/enrolment.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/waiting.ts')),
    ...(await import('../data-api/open.ts')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/sending.ts')),
    ...(await import('../layer/view.ts')),
    ...(await import('../layer/when.ts')),
  };
});

const WORK = ['lab', 'essay', 'poster'];
const PEOPLE = { ash: 'Lake', birch: 'Moor', cedar: 'Nash', dune: 'Oak', elm: 'Park' };
const handin = (id, student, work, version, more) => ['handin', id, { student, work, version, isByStudent: true, onPaper: false, isLate: false, ...more }]; // prettier-ignore
const page = (id, of, position) => ['file', id, { handin: of, kind: 'page', type: 'image/jpeg', position, bytes: 1, smallBytes: null, rotation: 0, isByStudent: true, arrivedAt: '2026-10-06T17:00:00Z' }]; // prettier-ignore
const cells = Object.keys(PEOPLE).flatMap(student => WORK.map(work => ({ student, work })));

/** What a piece showed before there was anything to look up in: every hand-in and every file gone through. */
function walked(classId, { student, work }) {
  const { changes, things, teams } = app.layer();
  const group = teams.on(classId, work).find(({ members, isTogether }) => isTogether && members.includes(student));
  const senders = group?.members ?? [student];
  return things
    .list(classId, 'handin')
    .filter(each => each.work === work && each.student !== null && senders.includes(each.student))
    .map(each => ({
      ...each,
      at: app.madeAt(changes.read(classId, `handin/${each.id}`)),
      files: things.list(classId, 'file').filter(file => file.handin === each.id),
    }))
    .sort((one, other) => other.version - one.version || app.newestFirst(one.at, other.at));
}
const now = (classId, cell) => app.layer().handins.of(classId, cell);

/** The class's work, as "ash's lab: h1 (p1, p2)", each held to the walk first. */
function inClass(classId) {
  return cells.flatMap(cell => {
    const all = now(classId, cell);
    expect(all).toEqual(walked(classId, cell));
    return all.length
      ? [
          `${cell.student}, ${cell.work}: ${all.map(({ id, files }) => `${id} (${files.map(file => file.id)})`).join(', ')}`,
        ]
      : [];
  });
}

let n = 0;
let one;
let two;
let server;
/** Two classes with the same ids in them, open together. Ash and Birch hand the Lab in as one; the Poster's pair each hand
    in their own; the Essay is alone. */
beforeEach(async () => {
  n += 1;
  [one, two] = [`by-piece-${n}`, `by-piece-${n}-two`];
  const all = extra => [
    ...Object.entries(PEOPLE).flatMap(([id, last]) => studentNamed(id, id, last)),
    ['assessment', 'lab', { title: 'Lab', assigned: '2026-10-05', scoring: 'levels', takes: ['photos'], way: 'pair', groups: [['ash', 'birch']], groupWork: 'group' }], // prettier-ignore
    ['assessment', 'essay', { title: 'Essay', assigned: '2026-10-05', scoring: 'levels', takes: ['photos'] }],
    ['assessment', 'poster', { title: 'Poster', assigned: '2026-10-05', scoring: 'levels', takes: ['photos'], way: 'pair', groups: [['cedar', 'dune']], groupWork: 'each' }], // prettier-ignore
    ...extra,
  ];
  const fields = { grade: '8', studentPage: true, sendWork: true, returns: 'on_return' };
  const started = await startLive([
    {
      id: one,
      fields: { name: 'Science 8', ...fields },
      things: all([
        handin('h-lab', 'birch', 'lab', 1),
        page('lab-2', 'h-lab', 2),
        page('lab-1', 'h-lab', 1),
        handin('h-essay', 'cedar', 'essay', 1),
        page('essay-1', 'h-essay', 1),
        handin('h-dune', 'dune', 'poster', 1),
        page('dune-1', 'h-dune', 1),
      ]),
    },
    { id: two, fields: { name: 'Science 9', ...fields }, things: all([handin('h-two', 'ash', 'essay', 1)]) },
  ]);
  server = started.server;
  await started.started;
  await app.bring(two);
  await app.sendNow();
});

const START = [
  'ash, lab: h-lab (lab-1,lab-2)',
  'birch, lab: h-lab (lab-1,lab-2)',
  'cedar, essay: h-essay (essay-1)',
  'dune, poster: h-dune (dune-1)',
];

it('finds each student’s own, a group’s whoever sent it, and nobody else’s, in each of two classes', () => {
  expect(inClass(one)).toEqual(START);
  expect(inClass(two)).toEqual(['ash, essay: h-two ()']);
  expect(app.workStateOf(one, 'ash', 'lab')).toBe('toGrade');
  expect(app.workStateOf(one, 'cedar', 'poster')).toBe('notIn');
  expect(app.workStateOf(two, 'cedar', 'essay')).toBe('notIn');
});

it('follows what the teacher does: work put in, taken out and put back, and a page taken away', async () => {
  const { things, handins } = app.layer();
  expect(inClass(one)).toEqual(START);
  const [paper] = handins.onPaper(one, 'essay', ['elm']);
  expect(paper).toBeTruthy();
  const [made] = now(one, { student: 'elm', work: 'essay' });
  expect(inClass(one)).toEqual([...START, `elm, essay: ${made.id} ()`]);
  handins.remove(one, 'h-essay');
  things.remove(one, 'file', 'lab-1');
  const then = ['ash, lab: h-lab (lab-2)', 'birch, lab: h-lab (lab-2)', 'dune, poster: h-dune (dune-1)', `elm, essay: ${made.id} ()`]; // prettier-ignore
  expect(inClass(one)).toEqual(then);
  expect(app.workStateOf(one, 'cedar', 'essay')).toBe('notIn');
  await app.sendNow();
  expect(inClass(one)).toEqual(then);
  things.putBack(one, 'handin', 'h-essay');
  expect(inClass(one)[2]).toBe('cedar, essay: h-essay (essay-1)');
  expect(inClass(two)).toEqual(['ash, essay: h-two ()']);
});

it('follows work graded, returned, and handed in again from another device', async () => {
  const at = { student: 'cedar', work: 'essay' };
  await server.elsewhere(one, [{ ...at, part: 'level', competency: null, put: { level: 2, sign: 0 } }]);
  await app.sendNow();
  expect(inClass(one)).toEqual(START);
  app.returnGrades(one, 'essay', ['cedar']);
  await app.sendNow();
  expect(inClass(one)).toEqual(START);
  server.bring(one, [handin('h-again', 'cedar', 'essay', 2), page('again-1', 'h-again', 1)]);
  await app.sendNow();
  expect(inClass(one)[2]).toBe('cedar, essay: h-again (again-1), h-essay (essay-1)');
  await server.elsewhere(one, [{ thing: 'file', id: 'again-1', part: 'here', put: false }]);
  await app.sendNow();
  expect(inClass(one)[2]).toBe('cedar, essay: h-again (), h-essay (essay-1)');
});

it('follows a student who leaves and comes back, and groups changed', async () => {
  app.withdraw(one, 'birch');
  expect(inClass(one)).toEqual(['birch, lab: h-lab (lab-1,lab-2)', ...START.slice(2)]);
  // Birch has left the class, and so the group: what Birch sent is Ash's no more.
  expect(now(one, { student: 'ash', work: 'lab' })).toEqual([]);
  app.reenrol(one, 'birch');
  expect(inClass(one)).toEqual(START);
  app.layer().work.set(one, 'lab', { groups: [['birch', 'elm']] });
  expect(inClass(one)).toEqual(['birch, lab: h-lab (lab-1,lab-2)', ...START.slice(2), 'elm, lab: h-lab (lab-1,lab-2)']);
  await server.elsewhere(one, [{ thing: 'assessment', id: 'lab', part: 'groupWork', put: 'each' }]);
  await app.sendNow();
  expect(inClass(one)).toEqual(['birch, lab: h-lab (lab-1,lab-2)', ...START.slice(2)]);
});
