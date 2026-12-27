// What the tests ask of the database themselves, by the names today's functions have, done on the new layer as another
// device of the teacher's. And what the page saves, told by those names too, so one test stands between either and its
// database.
import { ask, quoted } from '../local-database.js';
import { teacherId } from './database.js';
import { deviceOn } from './device.js';

const classOf = work => ask(`select class_id from fv.assessment where id = ${quoted(work)}`);
async function on(classId, act) {
  const device = await deviceOn(await teacherId(), classId);
  await device.send();
  const said = act(device);
  await device.send();
  return said;
}

const FUNCTIONS = {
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
    case 'return':
      return { name: put ? 'return_grades' : 'take_back_grades', body: { p_assessment_id } };
    default:
      return { name: about.thing ? `${about.thing} ${part}` : part, body: { ...cell, ...about, put } };
  }
}

/** What one request saves, oldest first. The page sends every change that waits in one. */
export function savesIn({ name, body }) {
  const edits = name === 'exchange' ? body.p_changes.flatMap(each => each.edits) : [];
  return edits.length ? edits.map(saveOf) : [{ name, body }];
}
