// The new database, on this computer, as the tests' server.
import { ask, askAs, makeDatabase, quoted } from '../throwaway.mjs';

const student = (room, place, person, firstName) => {
  return `
    insert into fv.person (id, teacher_id, first_name) values ('${person}', '${room.owner}', '${firstName}');
    insert into fv.student (id, class_id, person_id) values ('${place}', '${room.id}', '${person}');`;
};

/** Takes the class's next number, as every write to it does. */
const nextNumber = room => `
  insert into fv.class_log (class_id, number) values ('${room.id}', 1)
      on conflict (class_id) do update set number = fv.class_log.number + 1;`;
const theNumber = room => `(select number from fv.class_log where class_id = '${room.id}')`;

export const server = {
  start: makeDatabase,
  addTeacher: id =>
    ask(`insert into auth.users (id, email) values ('${id}', '${id}@example.com');
      insert into fv.teacher (id) values ('${id}');`),
  addClass: room =>
    ask(`
    insert into fv.class (id, name) values ('${room.id}', 'Science 8');
    insert into fv.class_adult values ('${room.id}', '${room.owner}', 'owner');
    ${student(room, room.ada, room.adaPerson, 'Ada')} ${student(room, room.ben, room.benPerson, 'Ben')}
    insert into fv.competency (id, class_id, name) values ('${room.competency}', '${room.id}', 'Planning');
    insert into fv.rubric (id, class_id, name) values ('${room.rubric}', '${room.id}', 'Lab');
    insert into fv.criterion (id, class_id, rubric_id, name, position)
      values ('${room.method}', '${room.id}', '${room.rubric}', 'Method', 0),
             ('${room.results}', '${room.id}', '${room.rubric}', 'Results', 1);
    insert into fv.checkbox (id, class_id, criterion_id, level, label)
      values ('${room.box}', '${room.id}', '${room.method}', 3, 'Labels every step');
    insert into fv.assessment (id, class_id, title, scoring, rubric_id)
      values ('${room.lab}', '${room.id}', 'Lab 1', 'levels', '${room.rubric}');
    insert into fv.assessment (id, class_id, title, scoring, max_points)
      values ('${room.quiz}', '${room.id}', 'Quiz 1', 'points', 10);`),
  addAdult: (room, id, role) => ask(`insert into fv.class_adult values ('${room.id}', '${id}', '${role}')`),
  /** Work a student sends: one page, already stored. */
  addHandin: (room, { id, file, student: by, version = 1, work = room.lab, writing = null }) =>
    ask(`begin; ${nextNumber(room)}
    insert into fv.handin (id, class_id, student_id, assessment_id, version, by_student, writing, number)
      values ('${id}', '${room.id}', '${by}', '${work}', ${version}, true,
              ${writing ? quoted(JSON.stringify(writing)) : 'null'}, ${theNumber(room)});
    insert into fv.file (id, class_id, handin_id, kind, type, bytes, sha256, by_student, arrived_at, number)
      values ('${file}', '${room.id}', '${id}', 'page', 'image/jpeg', 9, repeat('b', 64), true, now(), ${theNumber(room)});
    commit;`),
  addTry: (room, { id, student: by, place, answers }) =>
    ask(`begin; ${nextNumber(room)}
    insert into fv.try (id, class_id, student_id, assessment_id, place, started_at, sent_at, answers, number)
      values ('${id}', '${room.id}', '${by}', '${room.quiz}', ${place}, now(), now(), ${quoted(JSON.stringify(answers))},
              ${theNumber(room)});
    commit;`),
  /** A group students made with a code, which stands. The first started it. */
  addTeam: (room, { id, work, code, members }) => {
    const joined = members.map(student => ({ student, joined: new Date().toISOString(), left: null, by: null }));
    return ask(`begin; ${nextNumber(room)}
    insert into fv.team (id, class_id, assessment_id, code, started_by, members, needs_ok, number)
      values ('${id}', '${room.id}', '${work}', '${code}', '${members[0]}', ${quoted(JSON.stringify(joined))}, false,
              ${theNumber(room)});
    commit;`);
  },
  /** A teacher's first sign-in, which gives them a place of their own. */
  signIn: person => askAs(person, `select public.me('Ms Owner')`),
  addReply: (room, { id, form, student: by, answers }) =>
    ask(`begin; ${nextNumber(room)}
    insert into fv.reply (id, class_id, form_id, student_id, answers, sent_at, number)
      values ('${id}', '${room.id}', '${form}', '${by}', ${quoted(JSON.stringify(answers))}, now(), ${theNumber(room)});
    commit;`),
  addFeedback: (room, { id, student: by, work, question }) =>
    ask(`begin; ${nextNumber(room)}
    insert into fv.feedback (id, class_id, student_id, assessment_id, makes_sense, question, sent_at, number)
      values ('${id}', '${room.id}', '${by}', '${work}', false, ${quoted(question)}, now(), ${theNumber(room)});
    commit;`),
  see: (room, { bulletin, student: by, reaction = null }) =>
    ask(`insert into fv.bulletin_reader (class_id, bulletin_id, student_id, seen_at, reaction)
      values ('${room.id}', '${bulletin}', '${by}', now(), ${reaction ? quoted(reaction) : 'null'})`),
  readers: async (person, classId, ids) =>
    JSON.parse(await askAs(person, `select public.bulletin_readers('${classId}', '{${ids.join(',')}}')`)),
  starterUses: async person => JSON.parse(await askAs(person, 'select public.starter_uses()')),
  /** What a student's page may read of all this. */
  studentReads: async (_room, by) => JSON.parse(await ask(`select fv.student_reads('${by}')`)),
  /** What a student may see of one piece of their work. */
  studentHas: async (_room, by, work) => JSON.parse(await ask(`select fv.student_has('${by}', '${work}')`)),
  /** Storage, as a signed-in person reaches it. */
  door: person => ({
    put: async (name, data) =>
      askAs(
        person,
        `insert into storage.objects (id, bucket_id, name, metadata)
           values (md5(${quoted(name)})::uuid, 'work', ${quoted(name)}, '{"size": ${data.size}}')
           on conflict (id) do update set metadata = excluded.metadata`,
      ).then(() => undefined),
    arrived: async (classId, files) =>
      JSON.parse(await askAs(person, `select public.files_arrived('${classId}', '{${files.join(',')}}')`)),
  }),
  pages: async (person, classId, ids) =>
    JSON.parse(await askAs(person, `select public.printed_pages('${classId}', '{${ids.join(',')}}')`)),
  /** How big the stored file is. */
  fileOf: async (room, id) =>
    Number(await ask(`select metadata->>'size' from storage.objects where name = '${room.id}/${id}'`)),
  classes: async person => JSON.parse(await askAs(person, 'select public.my_classes()')),
  async exchange(person, { device, classId, since, changes }) {
    const sent = `${quoted(JSON.stringify(changes))}::jsonb`;
    return JSON.parse(
      await askAs(person, `select public.exchange('${device}', '${classId}', ${since ?? 'null'}, ${sent})`),
    );
  },
};
