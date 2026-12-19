// The teacher app's grader, as plain data for its screens (ios/TeacherApp/Grade). It reads and saves through the web's
// own functions and works out no grade, level or count itself.
import * as card from './card.mjs';
import * as levels from './levels.mjs';
import * as list from './list.mjs';
import * as moves from './moves.mjs';
import * as teams from './teams.mjs';
import * as units from './units.mjs';
import * as work from './work.mjs';

globalThis.FVGrade = { ...list, ...teams, ...units, ...card, ...levels, ...moves, ...work };
