/** Tests of the old computer app (teacher/), from tests/grader-guard.test.js. They go with it. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';

const ROOT = join(new URL('.', import.meta.url).pathname, '..');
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

const CALL = new RegExp('(?<![\\w$])(?<!Grader\\.)(?:' + WRITERS.join('|') + ')\\(', 'g');

it('no file of the old computer app calls a score writer in data.js', () => {
  const files = readdirSync(join(ROOT, 'teacher')).filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'));
  expect(files).toEqual(expect.arrayContaining(['page-assignments.ts', 'page-gradebook.ts']));
  expect(files.filter(f => appSource(join(ROOT, 'teacher', f)).match(CALL))).toEqual([]);
});
