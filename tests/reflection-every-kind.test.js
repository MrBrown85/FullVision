/**
 * A save, and who can see what: a reflection with every kind of question, on the live site's data layer. What the builder
 * saves is read back from the server as another device would have it, and what each student sent is counted from their
 * reply as their page sends it. No answer is a grade, and none is averaged but a ranking's place.
 *
 * The answers are the old builder's and See Answers' (tests/reflect-builder.test.js, reflect-answers.test.js), counted by
 * hand. One case of theirs is left out by name: "the newest submission" of a student who sent twice. The database takes
 * one reply from a student for a form (fv.reply, unique on form_id and student_id), so there is no older one to count.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { doorReady, useDoor } from './helpers/class-on-door.js';

const CID = 'reflect-class';
let app;
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00-07:00') });
  useDoor('reflectAnswers');
  const answers = await import('../data-api/reflectAnswers.ts');
  await doorReady();
  app = {
    ...answers,
    ...(await import('./helpers/kept-quiz-door.js')),
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/changes.ts')),
    ...(await import('../data-api/enrolment.ts')),
    ...(await import('../data-api/reflections.ts')),
    ...(await import('../features/class-settings/model/answers.ts')),
    ...(await import('../features/class-settings/model/builder.ts')),
  };
});
afterAll(() => vi.useRealTimers());

const STUDENTS = ['ada', 'ben', 'cam', 'dee', 'eli', 'fay'];
const row = (thing, id, fields) => ({ thing, id, fields });

let server;
async function open(...things) {
  const students = STUDENTS.flatMap((id, position) => [
    row('person', `person-${id}`, { firstName: id, lastName: 'Abel' }),
    row('student', id, { person: `person-${id}`, position }),
  ]);
  const its = row('class', CID, { name: 'Science 8', grade: '8', studentPage: true, reflect: true });
  server = await app.openAll([[CID, { things: [its, ...students, ...things], marks: [] }]]);
  await app.layer().changes.send([CID]);
  app.noteChoice();
}

describe('what the builder saves', () => {
  /** A card as the builder makes it, then changed as a teacher does. */
  const card = (kind, change) => ({ ...app.blankCard(kind), ...change });
  /** Each question as the teacher makes it, and what is kept of it. */
  const made = () => [
    [
      card('text', { words: ' What did you learn? ', isLong: false, isRequired: true }),
      { required: true, long: false },
    ],
    [card('text', { words: 'Tell me more' }), {}],
    [
      card('choice', {
        ...{ words: 'Which helped?', choices: ['Labs', ' Notes ', ''], hasOther: true, isDropDown: true },
        ...{ isShuffled: true, hasSubtitle: true, subtitle: 'Pick one' },
      }),
      {
        ...{ subtitle: 'Pick one', choices: ['Labs', 'Notes'], multiple: false },
        ...{ other: true, dropdown: true, shuffle: true },
      },
    ],
    // One that takes many answers is never a drop-down.
    [
      card('choice', { words: 'Which ones?', choices: ['Labs', 'Notes'], isMultiple: true, isDropDown: true }),
      { choices: ['Labs', 'Notes'] },
    ],
    [
      card('rating', { words: 'How sure?', levels: 4, low: 'Not Yet', high: 'Could Teach It' }),
      { levels: 4, low: 'Not Yet', high: 'Could Teach It' },
    ],
    [card('section', { words: 'Part 2', subtitle: 'About labs', isRequired: true }), { subtitle: 'About labs' }],
    [card('date', { words: 'When is your test?' }), {}],
    [card('ranking', { words: 'Put these in order', choices: ['A', 'B', ''] }), { choices: ['A', 'B'] }],
    [
      card('likert', { words: 'How often?', statements: ['I asked', ''], columns: ['Never', 'Always'] }),
      { statements: ['I asked'], choices: ['Never', 'Always'] },
    ],
  ];
  const isAsk = ({ thing, fields }) => thing === 'ask' && fields.here !== false;
  /** The questions the server has, in their order. */
  async function onServer() {
    await app.layer().changes.send([CID]);
    const { things } = await server.exchange({ device: 'another', classId: CID, since: null, changes: [] });
    return things.filter(isAsk).sort((one, other) => one.fields.position - other.fields.position);
  }
  const reflections = () => app.readReflections(CID);

  it('keeps every kind of question with its own settings, and opens it again the same', async () => {
    await open();
    const asked = made();
    const blank = app.startDraft(null);
    const draft = { ...blank, title: 'Unit 2', about: 'About 5 minutes.', cards: asked.map(([each]) => each) };
    expect(await app.saveOwn(CID, app.toOwn(draft, true))).toBe(true);

    const kept = await onServer();
    expect(kept.map(({ fields }) => [fields.words, fields.kind, fields.options])).toEqual(
      asked.map(([{ words, kind }, options]) => [words.trim(), kind, options]),
    );
    const [saved] = reflections();
    expect(saved).toMatchObject({ kind: 'custom', title: 'Unit 2', about: 'About 5 minutes.', state: 'open' });

    // Opened and saved again with nothing changed, each is the same question: its id is what its answers are under.
    expect(await app.saveOwn(CID, app.toOwn(app.startDraft(saved), true))).toBe(true);
    const again = await onServer();
    expect(again.map(({ id, fields }) => [id, fields.options])).toEqual(
      kept.map(({ id, fields }) => [id, fields.options]),
    );
  });
});

describe('what students sent', () => {
  const FORM = 'exit-form';
  const ask = (id, kind, options = {}, more = {}) => ({ id, kind, options, words: `Ask ${id}`, ...more });
  const reply = (student, day, answers) =>
    row('reply', `reply-${student}`, { form: FORM, student, answers, sentAt: `2026-11-${day}T18:00:00.000Z` });
  const text = words => ({ text: words });
  const pick = (...picks) => ({ text: picks.join(', '), json: picks });

  /** The one question's answers, counted. `said`: what each student sent to it, and the day. */
  async function counted(question, said) {
    const asked = row('ask', question.id, { ...question, form: FORM, position: 0 });
    const replies = Object.entries(said).map(([student, answer], at) =>
      reply(student, answer.day ?? String(10 + at), { [question.id]: answer }),
    );
    await open(row('form', FORM, { kind: 'custom', title: 'Exit', isOn: true }), asked, ...replies);
    const [{ questions }] = app.readReflections(CID);
    const [{ answers }] = app.asked(questions, app.readSent(CID, FORM)).live;
    return app.countAnswers(questions[0], answers, id => app.readCores().find(core => core.id === id).name);
  }
  const barsOf = ({ bars }) => bars.map(({ name, students }) => [name, students.join(' ')]);

  it('lists written answers newest first', async () => {
    const { said } = await counted(ask('q', 'text'), {
      ada: { ...text('first'), day: '10' },
      ben: { ...text('newest'), day: '12' },
      cam: { ...text('middle'), day: '11' },
      dee: text('  '), // blank
    });
    expect(said).toEqual([
      { studentId: 'ben', words: 'newest' },
      { studentId: 'cam', words: 'middle' },
      { studentId: 'ada', words: 'first' },
    ]);
  });

  it('puts several short answers on one line with what each is for, and leaves out the blank one', async () => {
    const { said } = await counted(ask('q', 'short_set', { labels: ['A strength', 'An interest'] }), {
      ada: { json: ['Curious', ''] },
      ben: { json: ['Kind', 'Chess'] },
    });
    expect(said.map(({ words }) => words)).toEqual(['A strength: Kind · An interest: Chess', 'A strength: Curious']);
  });

  it('counts each choice, most chosen first, none left out, with what was typed under Other', async () => {
    const choices = ['Labs', 'Notes', 'Group Work'];
    const count = await counted(ask('q', 'choice', { choices, other: true }), {
      ada: pick('Labs'),
      ben: pick('Group Work', 'Labs'),
      cam: pick('the video'),
      dee: text('Labs'), // kept as words alone
      eli: pick('Group Work'),
    });
    expect(barsOf(count)).toEqual([
      ['Labs', 'ada ben dee'],
      ['Group Work', 'ben eli'],
      ['Notes', ''],
      ['Other', 'cam'],
    ]);
    expect(count.more).toEqual([{ studentId: 'cam', words: 'the video' }]);
  });

  it('counts a rating at each step, the highest first', async () => {
    const question = ask('q', 'rating', { levels: 3, low: 'Not Yet', high: 'Could Teach It' });
    expect(barsOf(await counted(question, { ada: { num: 3 }, ben: { num: 1 }, cam: { num: 3 } }))).toEqual([
      ['3 · Could Teach It', 'ada cam'],
      ['2', ''],
      ['1 · Not Yet', 'ben'],
    ]);
  });

  it('counts dates in their order', async () => {
    const said = { ada: text('2026-11-20'), ben: text('2026-11-18'), cam: text('2026-11-20') };
    expect(barsOf(await counted(ask('q', 'date'), said))).toEqual([
      ['November 18, 2026', 'ben'],
      ['November 20, 2026', 'ada cam'],
    ]);
  });

  it('puts a ranking in the class’s own order, with who put each first', async () => {
    // Places: Labs 2 2 2 1, on average 1.75. Notes 1 1 3 3: 2. Practice 3 3 1 2: 2.25. More put Notes first than Labs.
    const { items } = await counted(ask('q', 'ranking', { choices: ['Notes', 'Labs', 'Practice'] }), {
      ada: { json: ['Notes', 'Labs', 'Practice'] },
      ben: { json: ['Notes', 'Labs', 'Practice'] },
      cam: { text: '1. Practice · 2. Labs · 3. Notes' }, // kept as words alone
      dee: { json: ['Labs', 'Practice', 'Notes'] },
    });
    expect(items.map(({ name, students }) => [name, students.join(' ')])).toEqual([
      ['Labs', 'dee'],
      ['Notes', 'ada ben'],
      ['Practice', 'cam'],
    ]);
  });

  it('counts a grid by statement and column', async () => {
    const question = ask('q', 'likert', { statements: ['I asked', 'I checked'], choices: ['Never', 'Often'] });
    const { rows, most } = await counted(question, {
      ada: { json: { 'I asked': 'Never', 'I checked': 'Often' } },
      ben: { json: { 'I asked': 'Never' } }, // left one statement blank
      cam: { text: 'I asked: Often · I checked: Often' },
    });
    expect(rows.map(({ cells }) => cells.map(({ students }) => students.join(' ')))).toEqual([
      ['ada ben', 'cam'],
      ['', 'ada cam'],
    ]);
    expect(most).toBe(2);
  });

  it('counts each Core Competency’s four steps apart, with why', async () => {
    const { cores } = await counted(ask('q', 'scale4', {}, { cores: ['PAR', 'PPI'] }), {
      ada: { json: { levels: { PAR: 2, PPI: 3 }, why: { PAR: 'I forget goals.' } } },
      ben: { json: { levels: { PAR: 2 } } },
    });
    expect(cores.map(core => [core.name, barsOf(core), core.why])).toEqual([
      [
        'Personal Awareness & Responsibility',
        [
          ['Beginning', ''],
          ['Growing', 'ada ben'],
          ['Confident', ''],
          ['Leading', ''],
        ],
        [{ studentId: 'ada', words: 'I forget goals.' }],
      ],
      [
        'Personal & Cultural Identity',
        [
          ['Beginning', ''],
          ['Growing', ''],
          ['Confident', 'ada'],
          ['Leading', ''],
        ],
        [],
      ],
    ]);
  });

  it('counts how goals are going in the question’s order, and the competency picked most first', async () => {
    const goal = ask('q', 'goal_status', { choices: ['Not Started', 'Working On It', 'Done'] });
    expect(barsOf(await counted(goal, { ada: { num: 2, text: 'Working On It' }, ben: { num: 3 } }))).toEqual([
      ['Not Started', ''],
      ['Working On It', 'ada'],
      ['Done', 'ben'],
    ]);
    const picked = ask('q', 'core_pick', {}, { cores: ['COM', 'PAR'] });
    expect(barsOf(await counted(picked, { ada: text('PAR') }))).toEqual([
      ['Personal Awareness & Responsibility', 'ada'],
      ['Communicating', ''],
    ]);
  });

  it('counts only students in the class: not one withdrawn, though they had answered', async () => {
    const said = { ada: text('Mine'), ben: text('Gone'), cam: text('Also mine') };
    await counted(ask('q', 'text'), said);
    expect(app.readReflections(CID)[0].answered).toEqual(['ada', 'ben', 'cam']);
    app.withdraw(CID, 'ben');
    app.noteChoice();
    expect(app.readReflections(CID)[0].answered).toEqual(['ada', 'cam']);
    expect(app.readSent(CID, FORM).map(({ studentId }) => studentId)).toEqual(['ada', 'cam']);
  });
});
