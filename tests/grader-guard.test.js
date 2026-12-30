/**
 * A screen writes a grade only through shared/grader.ts
 * (docs/plans/student-page-build-plan.md, 1.4). This guard fails when any
 * other file calls one of the score writers in shared/data.ts: in shared/, the
 * phone page and the student page, and in the new app (data-api/, features/).
 *
 * A call is counted wherever its name is followed by "(" in the file's
 * text, a comment included. The new app has functions of its own with a
 * writer's name (data-api/returns.ts returnGrades, which asks Grader): a call of
 * one it makes or imports from its own folders is not the writer's.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';

const ROOT = join(new URL('.', import.meta.url).pathname, '..');
const DIRS = ['shared', 'teacher-mobile', 's'];
const NEW_APP = ['data-api', 'features'];

/* Every function in shared/data.ts that writes a grade. Not here: a class
   restored from a backup (import_json_restore), which has its own rule
   (plan 1.2); setRubricPrints, which records a printout, not a grade; and
   the writers' own helpers (names starting with _), which only data.js
   calls. */
const WRITERS = [
  // One cell
  'upsertScore', // a level, with its + or −: a competency, a rubric criterion or the whole piece
  'setPointsScore', // points
  'setCompletionMark', // Complete or Incomplete
  'setRubricCheck', // a checklist tick
  'saveRubricCriterionComment', // a criterion's comment
  'saveRubricCriterionBeyond', // a single-point rubric's Went Beyond
  'saveRubricCriterionOwn', // on group work, a line for one student under a criterion
  'saveTagComment', // a competency's comment
  'saveScoreComment', // the Overall Comment
  'saveScoreReportNote', // the Note for the Report
  'setAssignmentStatus', // Missing, Excused or Late, the status alone
  'applyAssignmentStatus', // the same, and Missing zeroes the levels
  'saveDibelsScore', // a DIBELS window's numbers
  'setGradedSeparately', // Grade Separately; Back to Group Grade replaces a grade
  'setRowForEachStudent', // a row back to The Group gives blank members the group's mark
  'setApartOnRow', // putting a member back with the group on a row gives them its mark
  // Many cells
  'saveScores', // the class's whole score list: fills, Clear Score, undo
  'persistScoreDiffToCanonical', // sends what changed between two score lists
  'clearScoreEntries', // Clear Score: takes a cell's entries off a score list
  'restoreScoreCells', // Undo for a fill or a cleared level
  'saveAssignmentStatuses', // the class's whole status list
  'saveRubricChecks', // the class's whole tick list
  'moveRubricScores', // scores follow an assessment to another rubric
  'returnGrades', // Return: the students are given their grade (S0-F2)
  'returnWork', // the same, with the marks on their pages (S9-F1)
  'returnForRevision', // Return for Revision: returns the work, and Hide makes the grade a draft (S11)
  'cancelRevision', // Take Back: gives a hidden grade back (S11)
];

// data.js holds the writers; grader.js is the one caller; seed-data.js
// builds the Demo class by saving whole lists, before any screen is open.
const EXEMPT = new Set([
  'shared/data.ts',
  'shared/data-local-to-server.ts', // a class made on this device moves to the server, its saved lists with it
  'shared/data-resources.ts',
  'shared/data-map-helpers.ts',
  'shared/data-dibels.ts',
  'shared/data-write-scores.ts',
  'shared/data-server-rows.ts',
  'shared/data-draft-returned.ts',
  'shared/data-shape-upgrades.ts',
  'shared/data-scoring.ts',
  'shared/data-report-notes.ts',
  'shared/data-learning-map.ts',
  'shared/data-categories.ts',
  'shared/withdrawn-never-sent.ts', // the data layer: sends a withdrawn student's own statuses with them, no grader action
  'shared/data-rubrics.ts',
  'shared/data-assessments.ts',
  'shared/data-group-rows.ts',
  'shared/data-group-rows-set.ts',
  'shared/data-config-settings.ts',
  'shared/data-student-work.ts',
  'shared/data-feedback-live.ts',
  'shared/data-markup.ts',
  'shared/data-reflect.ts',
  'shared/data-revisions.ts',
  'shared/data-roster.ts',
  'shared/data-withdrawn.ts',
  'shared/data-overrides.ts',
  'shared/data-profile-summaries.ts',
  'shared/data-courses-terms.ts',
  'shared/grader.ts',
  'shared/seed-data.js',
]);

function sources() {
  const out = [];
  DIRS.forEach(dir => {
    readdirSync(join(ROOT, dir))
      .filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'))
      .forEach(f => {
        const rel = dir + '/' + f;
        if (!EXEMPT.has(rel)) out.push({ rel, src: appSource(join(ROOT, rel)) });
      });
  });
  return out;
}

// Grader.returnGrades is the grader's own action, named as the writer it calls.
const CALL = new RegExp('(?<![\\w$])(?<!Grader\\.)(?:' + WRITERS.join('|') + ')\\(', 'g');

function count(src) {
  return (src.match(CALL) || []).length;
}

const newAppFiles = () =>
  NEW_APP.flatMap(dir =>
    readdirSync(join(ROOT, dir), { recursive: true })
      .map(f => dir + '/' + f)
      .filter(f => /\.tsx?$/.test(f) && !f.endsWith('.d.ts') && !f.includes('/tests/')),
  );

/** The names a file of the new app makes itself, or imports from anywhere but shared/. */
function ownNames(src) {
  const made = [...src.matchAll(/\bfunction (\w+)\(/g)].map(([, name]) => name);
  const imported = [...src.matchAll(/\bimport (?:type )?\{([^}]*)\} from '([^']+)'/g)]
    .filter(([, , from]) => !/(^|\/)shared\//.test(from))
    .flatMap(([, names]) => names.split(',').map(name => name.trim().split(' as ').at(-1)));
  return new Set([...made, ...imported]);
}

/** The writers a file of the new app calls. `door` is its own data layer, handed to it. */
function newAppCalls(src) {
  const own = ownNames(src);
  return (src.replace(/\bdoor\.\w+\(/g, '').match(CALL) || []).filter(call => !own.has(call.slice(0, -1)));
}

describe('grades are written only through shared/grader.ts', () => {
  it('every writer in the list is a function in shared/data.ts', () => {
    const data = [
      'shared/data.ts',
      'shared/data-resources.ts',
      'shared/data-map-helpers.ts',
      'shared/data-dibels.ts',
      'shared/data-write-scores.ts',
      'shared/data-server-rows.ts',
      'shared/data-draft-returned.ts',
      'shared/data-shape-upgrades.ts',
      'shared/data-scoring.ts',
      'shared/data-report-notes.ts',
      'shared/data-learning-map.ts',
      'shared/data-categories.ts',
      'shared/data-rubrics.ts',
      'shared/data-assessments.ts',
      'shared/data-group-rows-set.ts',
      'shared/data-config-settings.ts',
      'shared/data-student-work.ts',
      'shared/data-feedback-live.ts',
      'shared/data-markup.ts',
      'shared/data-reflect.ts',
      'shared/data-revisions.ts',
    ]
      .map(f => appSource(join(ROOT, f)))
      .join('\n');
    const missing = WRITERS.filter(name => !new RegExp('^function ' + name + '\\(', 'm').test(data));
    expect(missing).toEqual([]);
  });

  it('no file but shared/grader.ts calls a score writer in data.js', () => {
    const files = sources();
    // The screens are among the files read.
    expect(files.some(f => f.rel === 'teacher-mobile/tab-grade.ts')).toBe(true);
    const calls = files
      .map(f => [f.rel, count(f.src)])
      .filter(([, n]) => n > 0)
      .map(([rel, n]) => rel + ': ' + n + ' (write through shared/grader.ts)');
    expect(calls).toEqual([]);
  });

  it('no file of the new app calls one either', () => {
    const files = newAppFiles();
    expect(files).toEqual(expect.arrayContaining(['data-api/typed.ts', 'features/gradebook/model/menuActs.ts']));
    const calls = files.flatMap(f => newAppCalls(readFileSync(join(ROOT, f), 'utf-8')).map(call => f + ': ' + call));
    expect(calls).toEqual([]);
    // It sees one from shared/, and one nobody imported.
    const from = path => `import { returnGrades } from '${path}';\nreturnGrades(classId);`;
    expect(newAppCalls(from('../shared/data-draft-returned.ts'))).toEqual(['returnGrades(']);
    expect(newAppCalls(from('../../../data-api/returns.ts'))).toEqual([]);
    expect(newAppCalls('window.saveScores(classId, all);')).toEqual(['saveScores(']);
  });

  it('counts a writer’s call, and not a grader action or a longer name', () => {
    expect(count('upsertScore(cid);\n  saveScores(cid, scores);\n// setPointsScore(')).toBe(3);
    expect(count('Grader.returnGrades(cid, aid, ids); _upsertScoreOne(cid); mySaveScores(cid); upsertScore;')).toBe(0);
  });
});
