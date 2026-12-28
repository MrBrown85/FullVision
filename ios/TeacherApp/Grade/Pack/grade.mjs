// The work on the teacher app's grader and its Work Wall, as plain data (ios/TeacherApp/Grade/Work). It reads and saves
// through the web's own functions. The marks are the shared rules' (features/assignments/model/phoneGrader.ts).
import * as media from './media.mjs';
import * as wall from './wall.mjs';
import * as work from './work.mjs';

const all = { ...media, ...wall, ...work };

// The changes the screens make. One that throws shows on the sync dot (getSaveProblem, the only place a save problem
// shows) until a change saves again; the screen keeps what the teacher entered.
const CHANGES = ['savePageMarks', 'saveWritingComment', 'saveMoment'];
let failed = false;
const before = window.getSaveProblem;
window.getSaveProblem = () => before() || (failed ? "A change couldn't be saved on this iPhone. Try it again." : null);

function kept(change) {
  const done = answer => ((failed = false), answer);
  const fail = error => {
    failed = true;
    throw error;
  };
  return (...args) => {
    try {
      const answer = change(...args);
      return answer instanceof Promise ? answer.then(done, fail) : done(answer);
    } catch (error) {
      return fail(error);
    }
  };
}
for (const name of CHANGES) all[name] = kept(all[name]);

globalThis.FVGrade = all;
