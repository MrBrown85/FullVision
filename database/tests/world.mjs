// Two teachers, each with a class, as the tests' starting point. Every run makes new ids and new values.
import { randomUUID } from 'node:crypto';
import { ask, askAs, quoted } from '../throwaway.mjs';

const HOUR = 3_600_000;
export const hoursAgo = hours => hours * HOUR;

/** One more class for a teacher who is already there. */
export async function addClass(owner) {
  const made = { owner, id: randomUUID(), ada: randomUUID(), ben: randomUUID() };
  Object.assign(made, { lab: randomUUID(), rubric: randomUUID(), method: randomUUID(), box: randomUUID() });
  Object.assign(made, { results: randomUUID(), quiz: randomUUID() });
  const [adaPerson, benPerson] = [randomUUID(), randomUUID()];
  await ask(`
    insert into fv.class (id, name) values ('${made.id}', 'Science 8');
    insert into fv.class_adult values ('${made.id}', '${owner}', 'owner');
    insert into fv.student (id, teacher_id, first_name)
      values ('${adaPerson}', '${owner}', 'Ada'), ('${benPerson}', '${owner}', 'Ben');
    insert into fv.enrollment (id, class_id, student_id)
      values ('${made.ada}', '${made.id}', '${adaPerson}'), ('${made.ben}', '${made.id}', '${benPerson}');
    insert into fv.rubric (id, class_id, name) values ('${made.rubric}', '${made.id}', 'Lab');
    insert into fv.criterion (id, class_id, rubric_id, name)
      values ('${made.method}', '${made.id}', '${made.rubric}', 'Method'),
             ('${made.results}', '${made.id}', '${made.rubric}', 'Results');
    insert into fv.checkbox (id, class_id, criterion_id, level, label)
      values ('${made.box}', '${made.id}', '${made.method}', 3, 'Labels every step');
    insert into fv.assessment (id, class_id, title, scoring, rubric_id)
      values ('${made.lab}', '${made.id}', 'Lab 1', 'levels', '${made.rubric}');
    insert into fv.assessment (id, class_id, title, scoring, max_points)
      values ('${made.quiz}', '${made.id}', 'Quiz 1', 'points', 10);`);
  return made;
}

/** One more student in a class. Answers with their place in it. */
export async function addStudent(room, firstName) {
  const [person, place] = [randomUUID(), randomUUID()];
  await ask(`
    insert into fv.student (id, teacher_id, first_name) values ('${person}', '${room.owner}', '${firstName}');
    insert into fv.enrollment (id, class_id, student_id) values ('${place}', '${room.id}', '${person}');`);
  return place;
}

export async function addTeacher() {
  const id = randomUUID();
  await ask(`insert into auth.users (id, email) values ('${id}', '${id}@example.com');
    insert into fv.teacher (id) values ('${id}');`);
  return id;
}

export const makeWorld = async () => ({
  mine: await addClass(await addTeacher()),
  theirs: await addClass(await addTeacher()),
});

/** Another adult given a place in a class. */
export async function addAdult(room, role) {
  const id = await addTeacher();
  await ask(`insert into fv.class_adult values ('${room.id}', '${id}', '${role}')`);
  return id;
}

/** A browser or phone a person is signed in on, open on one class. `as` is the same one with someone else signed in. */
export function deviceFor(person, room, device = randomUUID()) {
  const sendTo = async (to, changes, since = null) => {
    const sent = `${quoted(JSON.stringify(changes))}::jsonb`;
    return JSON.parse(
      await askAs(person, `select public.exchange('${device}', '${to.id}', ${since ?? 'null'}, ${sent})`),
    );
  };
  const send = (changes, since) => sendTo(room, changes, since);
  return { send, sendTo, catchUp: since => send([], since), as: other => deviceFor(other, room, device) };
}

export const change = (edits, age = 0, id = randomUUID()) => ({ id, age, edits });
export const undoOf = (undoes, age = 0) => ({ id: randomUUID(), age, undoes });
export const level = (room, student, put) => ({
  student,
  work: room.lab,
  part: 'level',
  criterion: room.method,
  put: put && { level: put, sign: 0 },
});
export const words = (room, student, part, put) => ({ student, work: room.lab, part, put });

/** One part's value in an answer. `about` narrows it to one piece of work, criterion or competency. */
export const putIn = ({ marks }, student, part, { work, ...about } = {}) =>
  marks
    .find(each => each.student === student && (!work || each.work === work))
    ?.parts.find(each => each.part === part && Object.entries(about).every(([name, id]) => each[name] === id))?.put ??
  null;

/** What the class's owner finds stored for one part, read back by a device that has never opened the class. */
export async function stored(room, student, part, about) {
  return putIn(await deviceFor(room.owner, room).catchUp(null), student, part, about);
}
