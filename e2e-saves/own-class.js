// A class of a test's own, on the new layer: two competencies and the students it names, made as the app makes them. Its
// changes touch no other test, and what a file makes goes with it: a name is looked up over every class (saves.js).
import { randomUUID } from 'node:crypto';
import { ask, quoted } from './local-database.js';
import { teacherId } from './new/database.js';
import { daysAgo, deviceOn } from './new/device.js';

/** Takes away every class and student made while this file's tests ran, once their pages are closed. */
export function leavesNothing(test) {
  const all = async () =>
    (await ask('select id from fv.class where id not in (select id from fv.teacher) union select id from fv.person'))
      .split('\n')
      .filter(Boolean);
  let before = [];
  test.beforeAll(async () => (before = await all()));
  test.afterAll(async () => {
    const made = (await all()).filter(id => !before.includes(id)).map(quoted);
    if (!made.length) return;
    await ask(`delete from fv.class where id in (${made}); delete from fv.person where id in (${made});`);
  });
}

/** Answers with the ids of the class, its competencies and its students, and the device that made it. */
export async function ownClass(name, students, more = {}) {
  const [id, course, one, two] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const device = await deviceOn(await teacherId(), id);
  const competency = (called, code, position) => {
    return { course, name: called, colour: '#336699', code, heading: called, words: `I can ${called}`, position };
  };
  device.things.make(id, [
    { thing: 'class', id, fields: { name, grade: '8', gradingStyle: 'both', ...more } },
    { thing: 'course', id: course, fields: { name: 'Science', position: 0 } },
    { thing: 'competency', id: one, fields: competency('Measure With Care', 'MC1', 0) },
    { thing: 'competency', id: two, fields: competency('Draw a Graph', 'DG1', 1) },
  ]);
  const { ids } = device.students.add(id, students);
  await device.send();
  return { id, competencies: [one, two], students: ids, device };
}

/** Gives the class a quiz out of 20, and every student these points on it. */
export async function giveQuiz({ id, students, device }, title, points) {
  const { id: work } = device.work.make(id, { title, scoring: 'points', outOf: 20, assigned: daysAgo(3) });
  const put = { points, outOf: null };
  device.marks.give(
    id,
    students.map(student => ({ student, work, part: 'score', put })),
  );
  await device.send();
}

/** Has the page hear of classes made since it opened. Until it has, a link to Reporting opens the class before. */
export async function hearOf(page, ...ids) {
  await page.goto('/gradebook');
  for (const id of ids) await page.locator(`option[value="${id}"]`).first().waitFor({ state: 'attached' });
}

/** The page asks the server what is new in the class and has the whole answer: with it goes all the class had to send. */
export async function heard(page, classId, words = '') {
  const isIt = async answer => {
    if (!answer.url().endsWith('/rpc/exchange')) return false;
    return answer.request().postDataJSON().p_class === classId && (await answer.text()).includes(words);
  };
  await page.context().setOffline(true);
  const answer = page.waitForResponse(isIt);
  await page.context().setOffline(false);
  await answer;
}
