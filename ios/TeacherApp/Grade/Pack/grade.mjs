// The teacher app's grader, as plain data for its screens (ios/TeacherApp/Grade). It reads and saves through the web's
// own functions and works out no grade, level or count itself.
import * as card from './card.mjs';
import * as levels from './levels.mjs';
import * as list from './list.mjs';
import * as media from './media.mjs';
import * as moves from './moves.mjs';
import * as teams from './teams.mjs';
import { undoClear, undoKept, undoable, undoMark } from './undo.mjs';
import * as units from './units.mjs';
import * as wall from './wall.mjs';
import * as work from './work.mjs';

const all = { ...list, ...teams, ...units, ...card, ...levels, ...media, ...moves, ...wall, ...work };

// The changes the screens make. One that throws shows on the sync dot (getSaveProblem, the only place a save problem
// shows) until a change saves again; the screen keeps what the teacher entered.
const CHANGES = [
  'pickFilter', 'clearFilters', 'returnAll', 'answerGroup', 'okAllGroups', 'moveToGroup',
  'setLevel', 'setMod', 'setTick', 'setCriterionComment', 'setOwnLine', 'setComment',
  'setPoints', 'stepPoints', 'setCompletion', 'setStatus', 'returnCard', 'takeBack', 'returnForRevision',
  'cancelRevision', 'gradeSeparately', 'rejoin', 'apartOnRow', 'backOnRow', 'undoBackOnRow',
  'savePageMarks', 'saveWritingComment', 'saveMoment', 'unsubmit', 'setFromPaper', 'undoFromPaper', 'undoMark',
];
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
Object.assign(all, { undoClear, undoKept, undoMark });
for (const name of ['setLevel', 'setMod', 'setPoints', 'stepPoints', 'setCompletion']) all[name] = undoable(all[name]);
for (const name of CHANGES) all[name] = kept(all[name]);

globalThis.FVGrade = all;
