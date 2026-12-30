// One device open on a class, with its work, rubrics and marks as the screens have them, for the tests.
import { randomUUID } from 'node:crypto';
import { openAssessments } from '../../layer/assessments.ts';
import { openEachStudent } from '../../layer/each-student.ts';
import { openFiles } from '../../layer/files.ts';
import { gradesOf } from '../../layer/grades/for-class.ts';
import { keysOf } from '../../layer/grades/graded-class.ts';
import { openHandins } from '../../layer/handins.ts';
import { openMarks } from '../../layer/marks.ts';
import { openMarkups } from '../../layer/markups.ts';
import { openProgress } from '../../layer/progress.ts';
import { openReturns } from '../../layer/returns.ts';
import { openRubrics } from '../../layer/rubrics.ts';
import { openTeams } from '../../layer/teams.ts';
import { openThings } from '../../layer/things.ts';
import { openTries } from '../../layer/tries.ts';
import { appFor } from './app.mjs';
import { server } from './server.mjs';

export const TODAY = '2026-12-01';

/** A photo of a page, unlike any other. */
export const picture = () => {
  const data = new Blob([randomUUID()], { type: 'image/jpeg' });
  return { data, small: new Blob(['small']), type: 'image/jpeg', sha256: 'a'.repeat(64), width: 800, height: 1000 };
};

/** Storage as one person reaches it. `next` makes one request fail: 'put offline', 'put lost' or 'arrived lost'. */
function doorFor(person) {
  const real = server.door(person);
  const line = { next: null };
  const asked =
    name =>
    async (...sent) => {
      const fault = line.next?.startsWith(name) ? line.next : null;
      if (fault) line.next = null;
      if (fault?.endsWith('offline')) throw new Error('no internet');
      const answer = await real[name](...sent);
      if (fault) throw new Error('the answer was lost');
      return answer;
    };
  return Object.assign(line, { put: asked('put'), arrived: asked('arrived') });
}

export async function workApp(room) {
  const app = await appFor(room);
  await app.send();
  return workOn(room, app);
}

function workOn(room, app) {
  const things = openThings(app);
  const rubrics = openRubrics({ changes: app, things, newId: randomUUID });
  const teams = openTeams({ changes: app, things });
  const work = openAssessments({ changes: app, things, rubrics, teams, newId: randomUUID, today: () => TODAY });
  const marks = openMarks({ changes: app, workOf: work.workOf, isOnRoster: () => true, holdsGrades: () => false });
  const door = doorFor(room.owner);
  const files = openFiles({ changes: app, store: app.store, door });
  const handins = openHandins({ changes: app, things, files, teams, newId: randomUUID });
  const markups = openMarkups({ changes: app, things });
  const progress = openProgress({ changes: app, things, now: () => new Date() });
  const grades = view => gradesOf({ changes: app, things, rubrics, work, progress, today: () => TODAY }, room.id, view);
  // A copy's row says its own id, and its marks are kept under the first's.
  const rowIds = piece => {
    const rubric = work.read(room.id, piece.id).rubric;
    return Object.fromEntries((rubric ? rubrics.read(room.id, rubric).rows : []).map(row => [row.origin, row.id]));
  };
  const entriesOn = ({ score, levels, day: date }, piece) => {
    if (score !== null) return [{ score, date }];
    const scored = keysOf(piece).filter(key => levels.has(key));
    return scored.map(key => ({ tagId: rowIds(piece)[key] ?? key, score: levels.get(key).level, date }));
  };
  // Which quizzes have an answer still to assess is worked out by the app's own marking.
  const toAssess = new Set();
  const hasToAssess = (_classId, { student }) => toAssess.has(student);
  return {
    app,
    things,
    rubrics,
    work,
    teams,
    eachStudent: openEachStudent({ changes: app, things, work }),
    marks,
    door,
    files,
    handins,
    markups,
    toAssess,
    tries: openTries({ changes: app, things, newId: randomUUID }),
    returns: openReturns({ changes: app, handins, markups, hasToAssess }),
    /** Closed, and opened again on what the device kept. */
    reopen: async () => workOn(room, await app.reopen()),
    lab: () => rubrics.read(room.id, room.rubric),
    level: (student, criterion, level) =>
      marks.give(room.id, [{ student, work: room.lab, part: 'level', criterion, put: { level, sign: 0 } }]),
    progress,
    grades,
    /** What counts of one student, on every piece of work or on one. */
    entries(student, id) {
      const pieces = grades().work.filter(piece => !id || piece.id === id);
      return pieces.flatMap(piece => entriesOn(grades().mark(student, piece), piece));
    },
  };
}

/** One page a student hands in, and where it is. */
export async function handIn(device, room, sent) {
  const [handin, file] = [randomUUID(), randomUUID()];
  await server.addHandin(room, { id: handin, file, ...sent });
  await device.app.send();
  return { handin, file };
}
