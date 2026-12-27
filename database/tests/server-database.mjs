// The new database, on this computer, as the tests' server.
import { randomUUID } from 'node:crypto';
import { ask, askAs, makeDatabase, quoted } from '../throwaway.mjs';

const student = (room, place, firstName) => {
  const person = randomUUID();
  return `
    insert into fv.student (id, teacher_id, first_name) values ('${person}', '${room.owner}', '${firstName}');
    insert into fv.enrollment (id, class_id, student_id) values ('${place}', '${room.id}', '${person}');`;
};

export const server = {
  start: makeDatabase,
  addTeacher: id =>
    ask(`insert into auth.users (id, email) values ('${id}', '${id}@example.com');
      insert into fv.teacher (id) values ('${id}');`),
  addClass: room =>
    ask(`
    insert into fv.class (id, name) values ('${room.id}', 'Science 8');
    insert into fv.class_adult values ('${room.id}', '${room.owner}', 'owner');
    ${student(room, room.ada, 'Ada')} ${student(room, room.ben, 'Ben')}
    insert into fv.competency (id, class_id, name) values ('${room.competency}', '${room.id}', 'Planning');
    insert into fv.rubric (id, class_id, name) values ('${room.rubric}', '${room.id}', 'Lab');
    insert into fv.criterion (id, class_id, rubric_id, name)
      values ('${room.method}', '${room.id}', '${room.rubric}', 'Method'),
             ('${room.results}', '${room.id}', '${room.rubric}', 'Results');
    insert into fv.checkbox (id, class_id, criterion_id, level, label)
      values ('${room.box}', '${room.id}', '${room.method}', 3, 'Labels every step');
    insert into fv.assessment (id, class_id, title, scoring, rubric_id)
      values ('${room.lab}', '${room.id}', 'Lab 1', 'levels', '${room.rubric}');
    insert into fv.assessment (id, class_id, title, scoring, max_points)
      values ('${room.quiz}', '${room.id}', 'Quiz 1', 'points', 10);`),
  addStudent: (room, place, firstName) => ask(student(room, place, firstName)),
  removeStudent: (_room, place) => ask(`delete from fv.enrollment where id = '${place}'`),
  addAdult: (room, id, role) => ask(`insert into fv.class_adult values ('${room.id}', '${id}', '${role}')`),
  classes: async person => JSON.parse(await askAs(person, 'select public.my_classes()')),
  async exchange(person, { device, classId, since, changes }) {
    const sent = `${quoted(JSON.stringify(changes))}::jsonb`;
    return JSON.parse(
      await askAs(person, `select public.exchange('${device}', '${classId}', ${since ?? 'null'}, ${sent})`),
    );
  },
};
