/** How tests/report-score-seam.test.js reads a report file: each way it goes around ReportScores (shared/report-scores.ts)
    to a score, and the functions it runs inside withReportScores. And the seam loaded with rows of its table changed. */
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { parse } from 'acorn';
import { expect } from 'vitest';
import { sourceTypeOf } from '../../scripts/source-type.mjs';
import { codeOf } from '../../scripts/source-code.mjs';
import { appSource } from './app-source.js';
import { keptSource } from './kept-source.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** A file's text, less the old computer app's own parts, with a .ts file's types blanked, so acorn can read it. */
export const readKept = file => codeOf(file, keptSource(readFileSync(resolve(ROOT, file), 'utf-8')));
export const SEAM = 'shared/report-scores.ts';
// A module: its text without import and export words (appSource), run in a block so its const can be declared again.
export const SEAM_SOURCE = appSource(resolve(ROOT, SEAM));

/* The data layer's readers of a score, a status, a comment, a note, a tick
   or a DIBELS number (the list tests/calc-score-reader.test.js holds
   calc.js to), and the returned set's builders. */
const DATA_READERS = [
  'getScores',
  'getAssignmentStatuses',
  'getAssignmentStatus',
  'getPointsScore',
  'getCompletionMark',
  'getScoreComment',
  'getScoreReportNote',
  'getTagComment',
  'getRubricCriterionComment',
  'getRubricCriterionBeyond',
  'getDibelsScores',
  'getDibelsScore',
  'getRubricChecks',
  'getRubricCheckIds',
  'isRubricCheckOn',
  'hasScoreOrFeedback',
  'canSetAssignmentStatus',
  'isScoreLocked',
  'isGroupWithheld',
  'backToGroupGradeSource',
  '_rubricCriterionNoteFor',
  '_rubricCriterionCommentFor',
  '_getRubricCriterionNote',
  '_groupGradeHolder',
  '_holdsGroupCopy',
  'getReturnedScores',
  'getReturnedRubricCheckIds',
];
// calc.js's own switch and reader: only the seam turns a report to returned grades.
const SET_SWITCHES = ['withReturnedOnly', '_scoreSet', '_scoreRead'];
const FORBIDDEN = new Set(DATA_READERS.concat(SET_SWITCHES, ['_cache']));
// Where the data layer keeps scores, statuses and ticks on the device.
const STORED = /gb-(scores|statuses|rubric-checks)-/;
// Sorting the roster by name reads no score; by Missing or by grade it does.
const NAME_SORTS = ['lastName', 'firstName'];

function eachNode(node, visit, parent, grandparent) {
  if (!node || typeof node.type !== 'string') return;
  visit(node, parent, grandparent);
  Object.keys(node).forEach(key => {
    const value = node[key];
    if (Array.isArray(value)) value.forEach(child => eachNode(child, visit, node, parent));
    else if (value && typeof value.type === 'string') eachNode(value, visit, node, parent);
  });
}

/* ReportScores' readers have the data layer's names, so that
   `ReportScores.getScoreComment(…)` is how a report file reads a comment.
   A name written that way is the seam's reader, not the data layer's. */
const isSeamReader = (node, parent) =>
  !!parent &&
  parent.type === 'MemberExpression' &&
  !parent.computed &&
  parent.property === node &&
  parent.object.type === 'Identifier' &&
  parent.object.name === 'ReportScores';

// A key in an object being made ({ getScores: … }) names nothing that is read.
const isKeyBeingMade = (node, parent, grandparent) =>
  !!parent &&
  parent.type === 'Property' &&
  !parent.computed &&
  parent.key === node &&
  parent.value !== node &&
  !!grandparent &&
  grandparent.type === 'ObjectExpression';

const isNameSort = arg =>
  !!arg &&
  ((arg.type === 'Literal' && NAME_SORTS.indexOf(arg.value) >= 0) ||
    (arg.type === 'ConditionalExpression' && isNameSort(arg.consequent) && isNameSort(arg.alternate)));

/* Every way a piece of source goes around the seam, counted by name:
   a forbidden name as an identifier, a property of anything but
   ReportScores, or a string (comments are not code and do not count), a
   stored-scores key, and a roster sort that is not by name. */
export function aroundTheSeam(source) {
  const found = {};
  const add = what => (found[what] = (found[what] || 0) + 1);
  const sortCalls = new Set();
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: sourceTypeOf(source) });
  eachNode(ast, node => {
    if (node.type === 'CallExpression') {
      const callee = node.callee;
      const name =
        callee.type === 'Identifier' ? callee.name : callee.type === 'MemberExpression' ? callee.property.name : '';
      if (name === 'sortStudents') {
        sortCalls.add(callee.type === 'Identifier' ? callee : callee.property);
        if (!isNameSort(node.arguments[1])) add('sortStudents (not by name)');
      }
    }
  });
  eachNode(ast, (node, parent, grandparent) => {
    if (node.type === 'Identifier') {
      if (FORBIDDEN.has(node.name) && !isSeamReader(node, parent) && !isKeyBeingMade(node, parent, grandparent))
        add(node.name);
      // sortStudents kept under another name, or handed on, could sort by anything.
      if (node.name === 'sortStudents' && !sortCalls.has(node)) add('sortStudents (not called)');
    }
    if (node.type === 'Literal' && typeof node.value === 'string') {
      if (FORBIDDEN.has(node.value)) add(node.value);
      if (STORED.test(node.value)) add('stored scores (' + node.value + ')');
    }
    if (node.type === 'TemplateElement' && STORED.test(node.value.raw)) add('stored scores (' + node.value.raw + ')');
  });
  return found;
}

/* The functions each file runs inside withReportScores, by surface: the
   lines `name = _inReportScores(name)` or `name = ReportScores.scoped(…)`
   at the top of the file, before anything can call or keep the function.
   `late` names any that is wrapped anywhere else: further down, or inside a
   function that might not have run yet. */
export function doorsOf(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: sourceTypeOf(source) });
  const out = { surface: null, names: [], late: [] };
  let surfaceOfHelper = null;
  // The file's module: the first function called where it is written.
  let moduleBody = null;
  eachNode(ast, (node, parent) => {
    const called = parent && parent.type === 'CallExpression' && parent.callee === node;
    if (!moduleBody && called && /Function/.test(node.type)) moduleBody = node.body.body;
  });
  // Its first lines: 'use strict', the helper, and the wrapped functions, up to anything else.
  const firstLines = new Set();
  for (const statement of moduleBody || []) {
    const helper =
      statement.type === 'VariableDeclaration' && statement.declarations.every(d => d.id.name === '_inReportScores');
    const wraps = statement.type === 'ExpressionStatement' && statement.expression.type === 'AssignmentExpression';
    // A function the type check will not let a file reassign is declared as NameBare and wrapped as var Name = wrap(NameBare).
    const wrapsVar =
      statement.type === 'VariableDeclaration' &&
      statement.declarations.every(d => d.init && d.init.type === 'CallExpression');
    // The one line that gathers a file's changing variables (`var state = {};`) runs nothing.
    const gathered =
      statement.type === 'VariableDeclaration' &&
      statement.declarations.every(
        d =>
          /^(state|pageState)$/.test(d.id.name) &&
          d.init &&
          d.init.type === 'ObjectExpression' &&
          d.init.properties.length === 0,
      );
    if (!statement.directive && !helper && !wraps && !wrapsVar && !gathered) break;
    firstLines.add(statement);
  }
  const scopedSurface = call =>
    call &&
    call.type === 'CallExpression' &&
    call.callee.type === 'MemberExpression' &&
    call.callee.object.name === 'ReportScores' &&
    call.callee.property.name === 'scoped'
      ? call.arguments[0].value
      : null;
  eachNode(ast, node => {
    // The file's own helper: fn => ReportScores.scoped('surface', fn).
    if (node.type === 'VariableDeclarator' && node.id.name === '_inReportScores') {
      eachNode(node.init, inner => {
        if (scopedSurface(inner)) surfaceOfHelper = scopedSurface(inner);
      });
    }
  });
  eachNode(ast, (node, parent) => {
    const declared = node.type === 'VariableDeclarator' && node.id.type === 'Identifier';
    if (!declared && (node.type !== 'AssignmentExpression' || node.left.type !== 'Identifier')) return;
    const name = declared ? node.id.name : node.left.name;
    const call = declared ? node.init : node.right;
    if (!call || call.type !== 'CallExpression') return;
    const viaHelper = call.callee.type === 'Identifier' && call.callee.name === '_inReportScores';
    const surface = viaHelper ? surfaceOfHelper : scopedSurface(call);
    if (!surface) return;
    const arg = call.arguments[viaHelper ? 0 : 1];
    expect(arg && arg.name, 'a door wraps the function it is named for').toBe(declared ? name + 'Bare' : name);
    expect(out.surface === null || out.surface === surface, 'one surface for each file').toBe(true);
    out.surface = surface;
    out.names.push(name);
    if (!firstLines.has(parent)) out.late.push(name);
  });
  return out;
}

/** Every block renderer shared/report-blocks.ts gives out. */
export const BLOCKS = [
  'renderReportBlock',
  'focusArea',
  'renderBlockHeader',
  'renderBlockAcademicSummary',
  'renderBlockLearnerDimensions',
  'renderBlockTeacherNarrative',
  'renderBlockCompetencyTable',
  'renderBlockObservations',
  'renderBlockSectionOutcomes',
  'renderBlockNextSteps',
  'renderBlockProgress',
  'renderBlockProficiency',
  'renderBlockLegend',
  'renderBlockParentResponse',
  'renderBlockStudentReflectionLearning',
  'renderBlockStudentReflectionHabits',
  'renderBlockSectionChart',
  'renderBlockScoreDistribution',
  'renderBlockCoreCompetencies',
  'renderBlockTermGlance',
  'renderBlockGrowth',
  'renderBlockAttendance',
  'renderBlockSelfAssessment',
];
/* The report rows the tests below start from: every one on all work, so
   they test the mechanism, not the table (which is pinned on its own). */
const REPORT_ROWS = ['progress', 'handout', 'questionnaire'];
const ALL_WORK = Object.fromEntries(REPORT_ROWS.map(surface => [surface, 'all']));

/* The seam's source with every report row on all work and then these
   surfaces' rows set ({ progress: 'returned' }), run in place of the one
   loaded. With no rows, every row on all work. loadSeam(null, true) runs
   the seam as it is written. */
export function loadSeam(rows, asWritten) {
  let source = SEAM_SOURCE;
  Object.keys(Object.assign({}, asWritten ? {} : ALL_WORK, rows || {})).forEach(surface => {
    const row = new RegExp('(\\n\\s*' + surface + ": )'(all|returned)',");
    expect(row.test(source), surface + ' has a row in the table').toBe(true);
    source = source.replace(row, "$1'" + Object.assign({}, asWritten ? {} : ALL_WORK, rows)[surface] + "',");
  });
  runInThisContext('{' + source + '\n}', { filename: SEAM });
}
