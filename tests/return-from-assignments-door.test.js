/**
 * Who can see what: Return on the Assignments page and Return N Graded in the Grader give the grades they name to the students
 * they name, on that piece of work and no other, with a partner's; and in a class whose students see nothing until then, or
 * see every save, they give nothing. Read back from the server, on the live layer. The old app's were
 * tests/assignments-return.test.js ("signed in") and tests/cm-student-page-return-grades.test.js.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { studentNamed } from './helpers/class-on-door.js';
import { startLive, useLive } from './helpers/live-start.js';

let app;
beforeAll(async () => {
  useLive();
  app = {
    ...(await import('../data-api/pageSwitches.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../door/sending.ts')),
    ...(await import('../features/assignments/model/returning.ts')),
  };
});

const level = (student, work, put = 3) => ({ student, work, part: { part: 'level', competency: 'plan', put: { level: put, sign: 0 } } }); // prettier-ignore
/** Ash and Birch are partners on the Lab; Dune is Missing on it, over a level; Elm has nothing. Cedar has a Quiz too. */
const MARKS = [
  level('ash', 'lab'),
  level('birch', 'lab'),
  level('cedar', 'lab', 2),
  level('dune', 'lab'),
  { student: 'dune', work: 'lab', part: { part: 'status', put: 'missing' } },
  level('cedar', 'quiz', 4),
];

async function open(n, settings = {}) {
  const id = `returning-${n}`;
  const work = (key, title, more) => ['assessment', key, { title, assigned: '2026-10-05', scoring: 'levels', competencies: ['plan'], ...more }]; // prettier-ignore
  const { server, started } = await startLive([
    {
      id,
      fields: { name: 'Science 8', grade: '8', studentPage: true, returns: 'on_return', ...settings },
      things: [
        ['competency', 'plan', { name: 'Planning' }],
        ...['Ash Lake', 'Birch Moor', 'Cedar Nash', 'Dune Oak', 'Elm Park'].flatMap(name => {
          const [first, last] = name.split(' ');
          return studentNamed(first.toLowerCase(), first, last);
        }),
        work('lab', 'Lab', { way: 'pair', groups: [['ash', 'birch']], groupWork: 'group' }),
        work('quiz', 'Quiz'),
      ],
    },
  ]);
  await started;
  await server.elsewhere(id, MARKS.map(({ student, work: on, part }) => ({ student, work: on, ...part }))); // prettier-ignore
  await app.sendNow(id);
  server.sent.length = 0;
  /** Whose grade each piece's students can see, as the server has it. */
  const seen = async () => {
    const { returns } = await server.read(id);
    return returns.filter(({ given }) => given).map(row => `${row.work}: ${row.student}`).sort(); // prettier-ignore
  };
  return { id, server, seen };
}

describe('in a class that holds grades until they are returned', () => {
  it('a card’s Return names who gets a grade, and gives those, a partner’s too, on that piece alone', async () => {
    const { id, server, seen } = await open('card');
    expect(await seen()).toEqual([]);
    const { label, question } = app.readCardReturn(id, 'lab');
    expect([label, question.message]).toEqual([
      'Return 3 Graded',
      '3 drafts: Ash, Birch and Cedar can’t see them yet.',
    ]);
    // Asking gives nothing.
    await app.sendNow(id);
    expect([server.sent, await seen()]).toEqual([[], []]);
    app.cardReturned(id, 'lab');
    await app.sendNow(id);
    expect(await seen()).toEqual(['lab: ash', 'lab: birch', 'lab: cedar']);
    expect(app.readCardReturn(id, 'lab')).toBeNull();
    expect(app.readCardReturn(id, 'quiz').label).toBe('Return 1 Graded');
  });

  it('one student’s Return gives theirs at once, and a partner’s only after asking', async () => {
    const { id, seen } = await open('one');
    expect(app.readOneReturn(id, 'lab', 'cedar')).toMatchObject({ canReturn: true, question: null });
    app.oneReturned(id, 'lab', 'cedar');
    await app.sendNow(id);
    expect(await seen()).toEqual(['lab: cedar']);
    expect(app.readOneReturn(id, 'lab', 'ash').question.message).toBe('2 drafts: Ash and Birch can’t see them yet.');
    app.oneReturned(id, 'lab', 'ash');
    await app.sendNow(id);
    expect(await seen()).toEqual(['lab: ash', 'lab: birch', 'lab: cedar']);
  });

  it('nobody’s grade goes with no score, or under Missing, whoever is asked about', async () => {
    const { id, server, seen } = await open('none');
    for (const student of ['dune', 'elm']) {
      expect(app.readOneReturn(id, 'lab', student)).toBeNull();
      app.oneReturned(id, 'lab', student);
    }
    await app.sendNow(id);
    expect([server.sent, await seen()]).toEqual([[], []]);
  });

  it('a Return the server refuses gives nothing, and the grades wait again', async () => {
    const { id, server, seen } = await open('refused');
    server.refuse(({ edits }) => (edits.some(({ part }) => part === 'return') ? 'not allowed' : ''));
    app.cardReturned(id, 'lab');
    await app.sendNow(id);
    expect(await seen()).toEqual([]);
    expect(app.readCardReturn(id, 'lab').label).toBe('Return 3 Graded');
  });
});

it.each([
  ['whose Student Page is off', { studentPage: false }],
  ['whose students see each save', { returns: 'on_save' }],
])('in a class %s there is nothing to return, and nothing is sent', async (_what, settings) => {
  const { id, server, seen } = await open(Object.keys(settings)[0], settings);
  const before = await seen();
  expect(app.readCardReturn(id, 'lab')).toBeNull();
  expect(app.readOneReturn(id, 'lab', 'ash')).toBeNull();
  app.cardReturned(id, 'lab');
  app.oneReturned(id, 'quiz', 'cedar');
  await app.sendNow(id);
  expect([server.sent, await seen()]).toEqual([[], before]);
});
