/**
 * Who can see what, and grades: what Class Settings saves, on the new layer the live site runs on. A copied class starts with
 * its Student Page off and goes on holding grades back; a switch the server refuses goes back, so it can't say hidden while
 * students still see the grade; a new Grade 10 to 12 class starts on the BC Letter Bands; and a delete for good says when
 * photos of student work go too. The rules: docs/DECISIONS.md, "Duplicate Class copies the original's Return Grades choice",
 * "does not copy terms" and "copies categories and weights too".
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { openOnDoor, openWithServer, refused, studentNamed, useDoor } from './helpers/class-on-door.js';

const CLASS = 'cove-class';
let door;
beforeAll(async () => {
  useDoor();
  // Sent as soon as it is asked, with no sign-in to wait for.
  vi.doMock('../data-api/sending.ts', () => ({
    readLine: () => 'fine',
    sendSoon: () => undefined,
    sendNow: classId => door.layer().changes.send([classId]),
    isInStep: classId =>
      door
        .layer()
        .changes.send([classId])
        .then(() => true),
  }));
  door = {
    ...(await import('../data-api/parts.ts')),
    ...(await import('../data-api/classActions.ts')),
    ...(await import('../data-api/pageSwitches.ts')),
    ...(await import('../data-api/newClass.ts')),
    ...(await import('../data-api/deletes.ts')),
    ...(await import('../data-api/grades.ts')),
    ...(await import('../data-api/changes.ts')),
  };
});

const fields = {
  ...{ name: 'Science 8', block: 'C', grade: '8', gradingStyle: 'both', method: 'mostRecent', recentLimit: 3 },
  ...{ studentPage: true, returns: 'on_return', sendWork: true, showOverall: true, cardsWorkUntil: '2027-06-30' },
  terms: [{ number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-12-18' }],
};
const things = [
  ['category', 'labs', { name: 'Labs', weight: 60, counting: 'percent' }],
  ['category', 'tests', { name: 'Tests', weight: 40 }],
  ['folder', 'skills', { name: 'Skills' }],
  ['competency', 'plan', { folder: 'skills', code: 'PL', name: 'Plan', words: 'I can plan.' }],
  ['rubric', 'lab-rubric', { name: 'Lab Report' }],
  ['assessment', 'lab', { title: 'Lab', assigned: '2026-10-05', category: 'labs', competencies: ['plan'] }],
  ...studentNamed('ash', 'Ash', 'Lake'),
  ...studentNamed('birch', 'Birch', 'Moor'),
];
const inClass = (parts, id, thing) => parts.things.list(id, thing);
const level = { student: 'ash', work: 'lab', part: 'level', competency: 'plan', put: { level: 4, sign: 0 } };

describe('Duplicate Class', () => {
  it.each(['on_return', 'on_save', null])('its Student Page starts off, and Return Grades stays %s', async returns => {
    const parts = await openOnDoor({ id: CLASS, fields: { ...fields, returns }, things });
    const { classId } = await door.duplicateClass(CLASS, 'D');
    expect(parts.things.read(classId, 'class', classId)).toMatchObject({ studentPage: false, returns });
    expect(parts.things.read(CLASS, 'class', CLASS)).toMatchObject({ studentPage: true, returns });
  });

  it('what students see waits to be turned on again: Send Work, Reflect on Feedback and Show Overall Grade start off', async () => {
    const parts = await openOnDoor({ id: CLASS, fields: { ...fields, reflect: true }, things });
    const { classId } = await door.duplicateClass(CLASS, 'D');
    const off = { sendWork: false, reflect: false, showOverall: false };
    expect(parts.things.read(classId, 'class', classId)).toMatchObject({ studentPage: false, ...off });
    expect(parts.things.read(CLASS, 'class', CLASS)).toMatchObject({
      sendWork: true,
      reflect: true,
      showOverall: true,
    });
  });

  it('it has the settings, categories and competencies, and no terms, students, work, scores or rubrics', async () => {
    const parts = await openOnDoor({ id: CLASS, fields, things, marks: [level] });
    const { classId } = await door.duplicateClass(CLASS, '');
    const { gradingStyle, method, recentLimit } = fields;
    const own = parts.things.read(classId, 'class', classId);
    expect(own).toMatchObject({
      gradingStyle,
      method,
      recentLimit,
      name: 'Science 8 (Copy)',
      block: null,
      terms: null,
    });
    expect(own.cardsWorkUntil).toBeNull();
    expect(inClass(parts, classId, 'category')).toMatchObject([
      { name: 'Labs', weight: 60, counting: 'percent' },
      { name: 'Tests', weight: 40, counting: 'points' },
    ]);
    const [folder] = inClass(parts, classId, 'folder');
    expect(inClass(parts, classId, 'competency')).toMatchObject([
      { name: 'Plan', words: 'I can plan.', folder: folder.id },
    ]);
    for (const thing of ['student', 'assessment', 'rubric']) expect(inClass(parts, classId, thing)).toEqual([]);
    const ids = id =>
      ['category', 'folder', 'competency'].flatMap(thing => inClass(parts, id, thing)).map(one => one.id);
    expect(ids(classId).filter(id => ids(CLASS).includes(id))).toEqual([]);
  });
});

describe('a switch on the Student Page', () => {
  const EXTRAS = [
    ['Show Overall Grade', 'overall', 'showOverall'],
    ['Send Work', 'sendWork', 'sendWork'],
    ['Reflect on Feedback', 'reflect', 'reflect'],
  ];
  it.each(EXTRAS)('%s is sent by itself', async (_, extra, field) => {
    const parts = await openOnDoor({ id: CLASS, fields: { ...fields, [field]: false }, things });
    const { length } = await parts.waiting(CLASS);
    door.setExtra(CLASS, extra, true);
    const sent = (await parts.waiting(CLASS)).slice(length).flatMap(({ edits }) => edits);
    expect(sent).toEqual([{ thing: 'class', id: CLASS, part: field, put: true }]);
    expect(door.readPageSwitches(CLASS).extras[extra]).toBe(true);
  });

  /** The class as the server already has it, and a server that now says no. */
  async function refusing(settings) {
    let answer = async ({ changes }) => ({
      ...{ number: 1, whole: false, outcomes: changes.map(({ id }) => ({ id, is: 'done', passedOver: [] })) },
      things: [{ thing: 'class', id: CLASS, fields: { ...fields, ...settings, here: true } }],
      ...{ marks: [], returns: [] },
    });
    const parts = await openWithServer(asked => answer(asked), {
      id: CLASS,
      fields: { ...fields, ...settings },
      things,
    });
    await parts.changes.send([CLASS]);
    answer = refused;
    return parts;
  }

  it.each(EXTRAS)('%s goes back when the server refuses it', async (_, extra, field) => {
    const parts = await refusing({ [field]: true });
    door.setExtra(CLASS, extra, false);
    expect(door.readPageSwitches(CLASS).extras[extra]).toBe(false);
    await parts.changes.send([CLASS]);
    expect(door.readPageSwitches(CLASS).extras[extra]).toBe(true);
    expect(await parts.waiting(CLASS)).toEqual([]);
  });

  // Each gives students every grade held back, so it is asked of the server directly and never sent later.
  it.each([
    ['the page itself', { isOn: false }],
    ['when grades show', { returns: 'on_save' }],
  ])('%s stays as it was when the server refuses it, and nothing is left to send', async (_, change) => {
    const parts = await refusing({});
    expect(await door.changePage(CLASS, change)).toBe(false);
    expect(door.readPageSwitches(CLASS)).toMatchObject({ isOn: true, returns: 'on_return' });
    expect(await parts.waiting(CLASS)).toEqual([]);
  });
});

// On the bands a 3+ counts as 86, an A; on the plain scale, a third above Proficient's 75, it is a B.
it.each([
  ['11', 'letter', 'A 86%'],
  ['10', 'both', '3.3 · A 86%'],
  ['9', 'both', '3.3 · B 83.3%'],
])('a new Grade %s class graded %s says %s for a 3+', async (grade, style, said) => {
  const parts = await openOnDoor({ id: CLASS, fields, things });
  const more = { block: '', method: 'average', newer: 65, terms: [], courses: [], skipped: [] };
  const { classId } = await door.createClass({ name: `Biology ${grade}`, grade, style, ...more });
  parts.things.make(
    classId,
    [
      ['competency', 'know', { name: 'Know' }],
      ...studentNamed('cedar', 'Cedar', 'Nash'),
      ['assessment', 'quiz', { title: 'Quiz', assigned: '2026-10-05', competencies: ['know'] }],
    ].map(([thing, id, put]) => ({ thing, id, fields: put })),
  );
  const put = { level: 3, sign: 1 };
  parts.changes.add(classId, [{ student: 'cedar', work: 'quiz', part: 'level', competency: 'know', put }]);
  expect(door.readGrade(classId, 'cedar').text).toBe(said);
});

describe('a delete for good says when photos go too', () => {
  const handin = (student, more) => [
    'handin',
    `${student}-in`,
    { student, work: 'lab', version: 1, isByStudent: true, ...more },
  ];
  const file = student => ['file', `${student}-page`, { handin: `${student}-in`, kind: 'page' }];
  const asked = async (more, settings = {}) => {
    const parts = await openOnDoor({ id: CLASS, fields: { ...fields, ...settings }, things: [...things, ...more] });
    parts.students.withdraw(CLASS, ['ash', 'birch']);
    door.noteChoice();
    return Promise.all([null, 'ash', 'birch'].map(who => door.hasPhotos(CLASS, who)));
  };

  it.each([
    ['none were sent', [], [false, false, false]],
    ['one student sent some, and only they are told of', [handin('ash'), file('ash')], [true, true, false]],
    ['the teacher added them', [handin('ash', { isByStudent: false }), file('ash')], [true, true, false]],
    ['work came on paper, with no photo', [handin('ash', { onPaper: true })], [false, false, false]],
  ])('%s', async (_, more, told) => expect(await asked(more)).toEqual(told));

  it('Send Work turned off after they were sent', async () => {
    expect(await asked([handin('ash'), file('ash')], { sendWork: false, studentPage: false })).toEqual([
      true,
      true,
      false,
    ]);
  });
});
