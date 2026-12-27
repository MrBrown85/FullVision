// What the tests ask of the database themselves, by the names today's functions have, done on the new layer as another
// device of the teacher's. And what the page saves, told by those names too, so one test stands between either and its
// database.
import { randomUUID } from 'node:crypto';
import { ask, quoted } from '../local-database.js';
import { teacherId } from './database.js';
import { deviceOn } from './device.js';

const classOf = (id, table = 'assessment') => ask(`select class_id from fv.${table} where id = ${quoted(id)}`);
async function on(classId, act) {
  const device = await deviceOn(await teacherId(), classId);
  await device.send();
  const said = act(device);
  await device.send();
  return said;
}

/** One part of one student's mark. */
const give = async ({ p_enrollment_id: student, p_assessment_id: work }, part, put) => {
  const id = await classOf(work);
  await on(id, ({ marks }) => marks.give(id, [{ student, work, part, put }]));
};
/** The teacher's comments on what a student sent, in place of any there. */
const comment = async (handin, puts) => {
  const id = await classOf(handin, 'handin');
  const marks = puts.map(put => ({ id: randomUUID(), put }));
  await on(id, ({ markups }) => markups.save(id, { handin }, marks));
};

const FUNCTIONS = {
  create_course: async ({ p_name: name, p_grade_level: grade }) => {
    const id = randomUUID();
    const { things, send } = await deviceOn(await teacherId(), id);
    things.make(id, [{ thing: 'class', id, fields: { name, grade } }]);
    await send();
    return id;
  },
  create_assessment: ({ p_course_id: id, p_title, p_score_mode = 'levels', p_max_points, ...more }) => {
    const { p_date_assigned: assigned, p_category_id: category, p_rubric_id: rubric } = more;
    const about = { title: p_title, scoring: p_score_mode, outOf: p_max_points, assigned, category, rubric };
    return on(id, ({ work }) => work.make(id, about).id);
  },
  upsert_rubric: ({ p_course_id: id, p_name: name, p_style: style, p_criteria }) => {
    const rubric = randomUUID();
    const whole = { id: rubric, name, style, levels: null, competencies: [], comments: [], copyGroup: null };
    return on(id, ({ rubrics }) => {
      const rows = p_criteria.map(({ name: called, checks = [] }) => {
        const boxes = checks.map(({ level, label }) => ({ ...rubrics.newBox(level), label }));
        return { ...rubrics.newRow(), name: called, boxes };
      });
      rubrics.save(id, { ...whole, rows });
      return rubric;
    });
  },
  upsert_rubric_score: async ({
    p_enrollment_id: student,
    p_assessment_id: work,
    p_criterion_id: criterion,
    p_value,
  }) => {
    const id = await classOf(work);
    const put = { level: p_value, sign: 0 };
    await on(id, ({ marks }) => marks.give(id, [{ student, work, part: 'level', criterion, put }]));
  },
  set_rubric_check: async ({ p_enrollment_id: student, p_assessment_id: work, p_check_id: checkbox, p_on: put }) => {
    const id = await classOf(work);
    await on(id, ({ marks }) => marks.give(id, [{ student, work, part: 'tick', checkbox, put }]));
  },
  delete_assessment: async ({ p_id }) => {
    const id = await classOf(p_id);
    await on(id, ({ work }) => work.remove(id, [p_id]));
  },
  // The new database deletes no work for good yet: a test's own stays in Recently Deleted.
  delete_assessment_forever: () => null,
  create_student_and_enroll: ({ p_course_id: id, p_first_name: firstName, p_last_name: lastName, ...more }) => {
    const { p_student_number: schoolNumber, p_preferred_name: preferred, p_date_of_birth: born } = more;
    const who = { firstName, lastName, schoolNumber, preferred, born, person: more.p_existing_student_id };
    return on(id, ({ students, things }) => {
      const [enrollment_id] = students.add(id, [who]).ids;
      return { enrollment_id, student_id: things.read(id, 'student', enrollment_id).person };
    });
  },
  // One written about two students is one for each here: what they share is what it says (observation_student).
  create_observation: async ({ p_course_id: id, p_body: words, p_enrollment_ids: about }) => {
    await on(id, ({ observations }) => observations.add(id, about, { words }));
    return ask(`select observation_id from observation_student where enrollment_id = ${quoted(about[0])}`);
  },
  set_course_send_work: ({ p_course_id: id, p_patch }) =>
    on(id, ({ things }) => things.set(id, 'class', id, { sendWork: p_patch.send_work })),
  upsert_score: ({ p_value: points, ...cell }) => give(cell, 'score', points === null ? null : { points, outOf: null }),
  save_score_comment: ({ p_comment, ...cell }) => give(cell, 'comment', p_comment),
  save_writing_comments: ({ p_submission_id, p_comments }) =>
    comment(
      p_submission_id,
      p_comments.map(({ start, end, text }) => ({ start, end, text })),
    ),
  save_recording_comments: ({ p_submission_id, p_comments }) =>
    comment(
      p_submission_id,
      p_comments.map(({ at, text, crit }) => ({ at, text, ...(crit && { criterion: crit }) })),
    ),
  list_deleted_assessments: ({ p_course_id: id }) => on(id, ({ work }) => work.deleted(id)),
  restore_assessment: async ({ p_id }) => {
    const id = await classOf(p_id);
    await on(id, ({ work }) => work.putBack(id, p_id));
  },
};

/** @param {string} name @param {Record<string, unknown>} args */
export function call(name, args) {
  const run = FUNCTIONS[name];
  if (!run) throw new Error(`Nothing on the new layer stands for ${name} yet (e2e-saves/new/as-today.js)`);
  return run(args);
}

/** One edit's save as today's app sends it. */
function saveOf({ student: p_enrollment_id, work: p_assessment_id, part, put, ...about }) {
  const cell = { p_enrollment_id, p_assessment_id };
  switch (part) {
    case 'score':
      return { name: 'upsert_score', body: { ...cell, p_value: put?.points ?? null } };
    case 'comment':
      return { name: 'save_score_comment', body: { ...cell, p_comment: put } };
    case 'level':
      return {
        name: 'upsert_rubric_score',
        body: { ...cell, p_criterion_id: about.criterion, p_value: put?.level ?? null },
      };
    case 'here':
      // A new student is a person first; someone in another class already is given their place first.
      if (put && ['person', 'student'].includes(about.thing))
        return { name: 'create_student_and_enroll', body: { id: about.id } };
      return { name: `${about.thing} here`, body: { ...about, put } };
    case 'return':
      return { name: put ? 'return_grades' : 'take_back_grades', body: { p_assessment_id } };
    default:
      return { name: about.thing ? `${about.thing} ${part}` : part, body: { ...cell, ...about, put } };
  }
}

/** What one request saves, oldest first. The page sends every change that waits in one. */
export function savesIn({ name, body }) {
  if (name === 'files_arrived') return [{ name: 'finish_work_upload', body }];
  const edits = name === 'exchange' ? body.p_changes.flatMap(each => each.edits) : [];
  return edits.length ? edits.map(saveOf) : [{ name, body }];
}
