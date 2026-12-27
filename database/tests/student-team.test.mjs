// Who can see what, and grades: groups students make with a code. The new database only. The rules are from
// docs/plans/audio-submissions-plan.md, "The teams seam", and student_submit's team functions in migrations/.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, makeDatabase } from '../throwaway.mjs';
import { server } from './server.mjs';
import { openPage } from './student-app.mjs';
import { addClass, addStudent, addTeacher, change, deleteStudent, deviceFor, fields, stored } from './world.mjs';
import { handIn, workApp } from './work-app.mjs';

const BORN = { birthday: '2011-02-03' };
let stop = () => {};
let mine, laptop, device, lab, ada, ben;
const press = (...edits) => laptop.send(edits.map(each => change(each)));
before(() => {
  stop = makeDatabase();
});
after(() => stop());
test.beforeEach(async () => {
  mine = await addClass(await addTeacher());
  await server.signIn(mine.owner);
  laptop = deviceFor(mine.owner, mine);
  lab = { assessment_id: mine.lab };
  await press(
    fields('class', mine.id, { studentPage: true, returns: 'on_return', sendWork: true }),
    fields('person', mine.adaPerson, { born: BORN.birthday }),
    fields('person', mine.benPerson, { born: BORN.birthday }),
    fields('assessment', mine.lab, { takes: ['photos'], selfGroups: 'ok' }),
  );
  device = await workApp(mine);
  [ada, ben] = [await openPage(mine, mine.ada, BORN), await openPage(mine, mine.ben, BORN)];
});
const joined = async (code, as) => as('team-join', { ...lab, code });
const start = async () => (await ada('team-start', lab)).team.code;
const pagesFor = async as => (await as('group-links', lab)).files.length;
/** The one group asking, on a device that has caught up. */
const asking = async () => {
  await device.app.send();
  return device.teams.list(mine.id)[0];
};

test('a group’s work is seen by those who joined it, and by nobody else', async () => {
  const theirs = await addClass(await addTeacher());
  await server.signIn(theirs.owner);
  await deviceFor(theirs.owner, theirs).send([
    change(fields('class', theirs.id, { studentPage: true, sendWork: true })),
    change(fields('person', theirs.adaPerson, { born: BORN.birthday })),
    change(fields('assessment', theirs.lab, { takes: ['photos'], selfGroups: 'yes' })),
  ]);
  const stranger = await openPage(theirs, theirs.ada, BORN);
  const code = await start();
  await handIn(device, mine, { student: mine.ada });
  assert.deepEqual([await pagesFor(ada), await pagesFor(ben)], [1, 0]);
  // From another class it opens nothing, whether they name this work or their own.
  assert.equal((await joined(code, stranger)).error, 'not_found');
  assert.equal((await stranger('team-join', { assessment_id: theirs.lab, code })).error, 'wrong_code');
  assert.equal((await stranger('team', lab)).error, 'not_found');
  assert.equal((await joined(code, ben)).ok, true);
  assert.equal(await pagesFor(ben), 1);
  // The teacher says No: each has their own again.
  const { id } = await asking();
  device.teams.answer(mine.id, id, 'no');
  await device.app.send();
  assert.deepEqual([await pagesFor(ada), await pagesFor(ben)], [1, 0]);
  assert.equal((await joined(code, ben)).error, 'wrong_code');
});

test('a teacher’s OK never counts for a student who joined after they looked', async () => {
  const cal = await addStudent(mine, 'Cal', { born: BORN.birthday });
  const code = await start();
  await joined(code, ben);
  const seen = await asking();
  assert.deepEqual([seen.state, seen.members], ['asking', [mine.ada, mine.ben]]);
  await joined(code, await openPage(mine, cal, BORN));
  device.teams.answer(mine.id, seen.id, 'ok');
  await device.app.send();
  assert.equal((await ada('team', lab)).team.state, 'asking');
  device.teams.answer(mine.id, (await asking()).id, 'ok');
  await device.app.send();
  assert.equal((await ada('team', lab)).team.state, 'ok');
});

test('a grade given to one reaches the group, and a graded student stays where they were', async () => {
  await joined(await start(), ben);
  // A teacher's device that hasn't heard of the group sets groups of its own: the students' stands.
  await press(fields('assessment', mine.lab, { way: 'group', groups: [[mine.ada], [mine.ben]] }));
  await device.app.send();
  device.level(mine.ada, mine.method, 3);
  await device.app.send();
  const levels = [mine.ada, mine.ben].map(student => stored(mine, student, 'level'));
  assert.deepEqual(await Promise.all(levels), Array(2).fill({ level: 3, sign: 0 }));
  assert.equal((await ben('team-leave', lab)).error, 'graded');
  assert.equal((await ada('team-remove', { ...lab, member_id: mine.ben })).error, 'graded');
  const { stayed } = device.teams.regroup(mine.id, mine.lab, []);
  await device.app.send();
  assert.deepEqual(stayed, [mine.ada, mine.ben]);
  assert.equal((await ben('team', lab)).team.members.length, 2);
});

test('a student deleted for good is in no group any more, and their classmates still are', async () => {
  await joined(await start(), ben);
  await deleteStudent(mine, mine.ada);
  assert.deepEqual(
    (await ben('team', lab)).team.members.map(({ id }) => id),
    [mine.ben],
  );
  assert.equal(await ask(`select count(*) from fv.team t where t::text like '%${mine.ada}%'`), '0');
});
