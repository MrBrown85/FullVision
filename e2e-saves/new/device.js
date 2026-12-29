// Another device of the teacher's, on the new layer, with nothing kept on it: it made the class before the run, and does
// what a test asks of the database itself (as-today.js).
import { randomUUID } from 'node:crypto';
import { askAs, quoted } from './database.js';
import { openAssessments } from '../../layer/assessments.ts';
import { openChanges } from '../../layer/changes.ts';
import { openFiles } from '../../layer/files.ts';
import { openHandins } from '../../layer/handins.ts';
import { openMarks } from '../../layer/marks.ts';
import { openMarkups } from '../../layer/markups.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { openObservations } from '../../layer/observations.ts';
import { openReports } from '../../layer/reports.ts';
import { openReturns } from '../../layer/returns.ts';
import { openRubrics } from '../../layer/rubrics.ts';
import { openStudents } from '../../layer/students.ts';
import { openTeams } from '../../layer/teams.ts';
import { openThings } from '../../layer/things.ts';

const newId = randomUUID;
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Vancouver' });
/** The class's day, so many days ago. */
export const daysAgo = days => day.format(Date.now() - days * 86_400_000);

/** Throws when the database turns a change down: a test's own setup must land whole. */
function landed(answer) {
  const refused = answer.outcomes.filter(each => each.is === 'refused' || each.passedOver.length);
  if (refused.length) throw new Error(`The new database refused a test's own change: ${JSON.stringify(refused)}`);
  return answer;
}

const serverFor = teacher => ({
  classes: async () => JSON.parse(await askAs(teacher, 'select public.my_classes()')),
  exchange: async ({ device, classId, since, changes }) => {
    const sent = `${quoted(JSON.stringify(changes))}::jsonb`;
    const run = `select public.exchange('${device}', '${classId}', ${since ?? 'null'}, ${sent})`;
    return landed(JSON.parse(await askAs(teacher, run)));
  },
});

/** Open on a class. A new one is made by what is done in it. */
export async function deviceOn(teacher, classId) {
  // Finer than a millisecond: what it does in one is still in order.
  const now = () => performance.timeOrigin + performance.now();
  const store = memoryStore(newId());
  const changes = openChanges({ server: serverFor(teacher), store, now, newId });
  await changes.open(classId);
  const things = openThings(changes);
  const rubrics = openRubrics({ changes, things, newId });
  const teams = openTeams({ changes, things });
  const work = openAssessments({ changes, things, rubrics, teams, newId, today: () => daysAgo(0) });
  const files = openFiles({ changes, store, door: null });
  const handins = openHandins({ changes, things, files, teams, newId });
  const markups = openMarkups({ changes, things });
  return {
    things,
    rubrics,
    work,
    students: openStudents({ changes, things, newId }),
    marks: openMarks({ changes, workOf: work.workOf, isOnRoster: () => true }),
    markups,
    reports: openReports({ changes, things, now: () => new Date() }),
    observations: openObservations({ changes, things, newId }),
    returns: openReturns({ changes, handins, markups, hasToAssess: () => false }),
    send: () => changes.send(),
  };
}
