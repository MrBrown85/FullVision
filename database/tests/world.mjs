// Two teachers, each with a class, as the tests' starting point. Every run makes new ids and new values.
import { randomUUID } from 'node:crypto';
import { server } from './server.mjs';

const HOUR = 3_600_000;
export const hoursAgo = hours => hours * HOUR;

/** One more class for a teacher who is already there. */
export async function addClass(owner) {
  const made = { owner, id: randomUUID(), ada: randomUUID(), ben: randomUUID() };
  Object.assign(made, { lab: randomUUID(), rubric: randomUUID(), method: randomUUID(), box: randomUUID() });
  Object.assign(made, { adaPerson: randomUUID(), benPerson: randomUUID() });
  Object.assign(made, { results: randomUUID(), quiz: randomUUID(), competency: randomUUID() });
  await server.addClass(made);
  return made;
}

/** One more student in a class. Answers with their place in it. */
export async function addStudent(room, firstName, more = {}) {
  const [id, person] = [randomUUID(), randomUUID()];
  await deviceFor(room.owner, room).send([change(newStudent(id, person, { firstName, ...more }))]);
  return id;
}

/** The edits that put a new person in a class. */
export const newStudent = (id, person, puts, place = {}) => [
  ...fields('person', person, { here: true, ...puts }),
  ...fields('student', id, { here: true, person, ...place }),
];

/** Withdrawn, and then deleted for good. */
export async function deleteStudent(room, id) {
  await deviceFor(room.owner, room).send([
    change(fields('student', id, { here: false })),
    change(fields('student', id, { forever: true })),
  ]);
}

export async function addTeacher() {
  const id = randomUUID();
  await server.addTeacher(id);
  return id;
}

export const makeWorld = async () => ({
  mine: await addClass(await addTeacher()),
  theirs: await addClass(await addTeacher()),
});

/** Another adult given a place in a class. */
export async function addAdult(room, role) {
  const id = await addTeacher();
  await server.addAdult(room, id, role);
  return id;
}

/** A browser or phone a person is signed in on, open on one class. `as` is the same one with someone else signed in. */
export function deviceFor(person, room, device = randomUUID()) {
  const sendTo = (to, changes, since = null) => server.exchange(person, { device, classId: to.id, since, changes });
  const send = (changes, since) => sendTo(room, changes, since);
  return { send, sendTo, catchUp: since => send([], since), as: other => deviceFor(other, room, device) };
}

export const change = (edits, age = 0, id = randomUUID()) => ({ id, age, edits });
export const undoOf = (undoes, age = 0) => ({ id: randomUUID(), age, undoes, edits: [] });
export const level = (room, student, put) => ({
  student,
  work: room.lab,
  part: 'level',
  criterion: room.method,
  put: put && { level: put, sign: 0 },
});
export const words = (room, student, part, put) => ({ student, work: room.lab, part, put });

/** The edits that put these in a thing's fields. */
export const fields = (thing, id, puts) => Object.entries(puts).map(([part, put]) => ({ thing, id, part, put }));

/** One thing of a class as its owner finds it stored, or null when it is gone. */
export async function storedThing(room, thing, id = room.id) {
  const { things } = await deviceFor(room.owner, room).catchUp(null);
  const found = things.find(each => each.thing === thing && each.id === id);
  return found && !found.goneAt ? found.fields : null;
}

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
