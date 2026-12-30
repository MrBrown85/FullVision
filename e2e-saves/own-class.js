// A class of a test's own, on the new layer: two competencies and the students it names, made as the app makes them. Its
// changes touch no other test.
import { randomUUID } from 'node:crypto';
import { teacherId } from './new/database.js';
import { daysAgo, deviceOn } from './new/device.js';

/** Answers with the ids of the class, its competencies and its students, and the device that made it. */
export async function ownClass(name, students = [{ firstName: 'Iris', lastName: 'Kemp' }], more = {}) {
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
