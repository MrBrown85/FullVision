// One device open on a class, with its work, rubrics and marks as the screens have them, for the tests.
import { randomUUID } from 'node:crypto';
import { openAssessments } from '../../layer/assessments.ts';
import { marksForMath } from '../../layer/for-math.ts';
import { openMarks } from '../../layer/marks.ts';
import { openRubrics } from '../../layer/rubrics.ts';
import { openThings } from '../../layer/things.ts';
import { appFor } from './app.mjs';

export const TODAY = '2026-12-01';

export async function workApp(room) {
  const app = await appFor(room);
  await app.send();
  const things = openThings(app);
  const rubrics = openRubrics({ changes: app, things, newId: randomUUID });
  const work = openAssessments({ changes: app, things, rubrics, newId: randomUUID, today: () => TODAY });
  const marks = openMarks({ changes: app, workOf: work.workOf, isOnRoster: () => true });
  return {
    app,
    things,
    rubrics,
    work,
    marks,
    lab: () => rubrics.read(room.id, room.rubric),
    level: (student, criterion, level) =>
      marks.give(room.id, [{ student, work: room.lab, part: 'level', criterion, put: { level, sign: 0 } }]),
    /** What the grade math is given of one student, on every piece of work or on one. */
    entries(student, id) {
      const all = Object.fromEntries(app.keys(room.id).map(key => [key, app.read(room.id, key)]));
      const { scores } = marksForMath(work.forMath(room.id), all, 'all', TODAY);
      return (scores[student] ?? []).filter(({ assessmentId }) => !id || assessmentId === id);
    },
  };
}
