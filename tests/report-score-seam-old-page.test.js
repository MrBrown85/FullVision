/** Tests of the old computer app (teacher/), from tests/report-score-seam.test.js. They go with it. */
import './setup.js';
import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { codeOf } from '../scripts/source-code.mjs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { freshGenerate, surfaceOf, surfaces } from './helpers/report-surfaces.js';
import { MOVED_FROM_TEACHER } from './helpers/moved-from-teacher.js';
import { classWithDrafts } from './helpers/class-with-drafts.js';
import { aroundTheSeam, BLOCKS, doorsOf, loadSeam, SEAM, SEAM_SOURCE } from './helpers/report-seam.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// A .ts file's text with its types blanked, so acorn can read it and a text check sees the code.
const read = file => codeOf(file, readFileSync(resolve(ROOT, file), 'utf-8'));

/* ── 1. The source guard ─────────────────────────────────────── */

/* A report file: anything in teacher/ named for a report, a comment, a
   printout or the export, and the student page's report view. A new one is
   guarded as soon as it is added. */
const REPORT_FILE = /^(page-reports|report-.*|comment-.*|grade-report|grades-print|rubric-print|export-all)\.(js|ts)$/;
const REPORT_FILES = readdirSync(resolve(ROOT, 'teacher'))
  .filter(name => REPORT_FILE.test(name))
  .map(name => 'teacher/' + name)
  .concat(MOVED_FROM_TEACHER.filter(file => REPORT_FILE.test(file.slice('shared/'.length))))
  .concat('shared/all-my-data.ts')
  .sort();

/* The reads left outside the seam, each with its reason. Anything else
   fails. None is left: S2-F1 moved the last one (teacher/report-preview.ts,
   whether the class has any score at all, for "No report data yet") to
   ReportScores.getScores. */
const LEFT_OUTSIDE = {};

const DOORS = {
  'shared/report-blocks.ts': { surface: 'progress', names: BLOCKS },
  'shared/grade-report.ts': {
    surface: 'progress',
    names: [
      'rows',
      'categorySummary',
      'feedbackItems',
      'extraCards',
      'listPart',
      'printedRows',
      '_summaryHtml',
      '_termHtml',
      '_feedbackPages',
    ],
  },
  // One Report draws its parts with the blocks' and grade-report.js's own
  // code; these are the functions the Reports page calls it through.
  'shared/report-one.ts': { surface: 'progress', names: ['partHtml', 'rowsOf', 'layoutStudent'] },
  'teacher/report-feedback.ts': { surface: 'progress', names: ['forStudent'] },
  'teacher/page-reports.ts': {
    surface: 'progress',
    names: ['renderReportPreview', 'renderStudioPanels', '_classSummary', '_draftsInPrint'],
  },
  'shared/comment-today.ts': { surface: 'questionnaire', names: ['compsOf', 'markedCounts', 'read'] },
  'teacher/report-questionnaire.ts': {
    surface: 'questionnaire',
    names: ['headerGrade', 'notHandedIn', 'missingAndLate', '_basisHtml', '_requiredSource'],
  },
  'teacher/grades-print.ts': { surface: 'printGrades', names: ['buildModel', 'cellText', 'columnAverageText'] },
  'shared/all-my-data.ts': { surface: 'exportData', names: ['rows', 'classRows'] },
  /* The rubric handout's doors (S2-F1): what prints and its preview, who
     prints, the dialog's list and Already Printed box, who the question
     asks about, what a print records, and the Printed marks. Not the
     helpers that read one sheet: they read in their caller's set (a
     Feedback Page's, or the Rubric Bank's all-work Delete Rubric count). */
  'teacher/rubric-print.ts': {
    surface: 'handout',
    names: [
      'renderPages',
      'selectStudents',
      '_studentsGroupHtml',
      '_printedSummaryText',
      '_mayPrint',
      'markPrinted',
      '_markState',
    ],
  },
};

describe('report files read scores only through ReportScores', () => {
  it('covers the report files S2 names, and their neighbours', () => {
    [
      'teacher/page-reports.ts',
      'shared/report-blocks.ts',
      'teacher/report-questionnaire.ts',
      'shared/comment-bank-engine.ts',
      'shared/grade-report.ts',
      'teacher/report-feedback.ts',
      'teacher/rubric-print.ts',
      'teacher/grades-print.ts',
      'teacher/export-all.ts',
      'shared/all-my-data.ts',
      'teacher/report-preview.ts',
      'shared/report-sheets.ts',
      'shared/report-issues.ts',
      'teacher/report-feedback-cards.ts',
      'shared/comment-personal.ts',
    ].forEach(file => expect(REPORT_FILES, file).toContain(file));
    expect(REPORT_FILES).not.toContain(SEAM);
  });

  it.each(REPORT_FILES)('%s names no reader of scores, comments, notes, ticks or statuses', file => {
    expect(aroundTheSeam(read(file))).toEqual(LEFT_OUTSIDE[file] || {});
  });

  it('keeps Print Grades and Export on all work', () => {
    // Plan 1.3: Print Grades and Export use all work (the artboard). A PR
    // that changes either row changes this test, and says why.
    expect(ReportScores.reportScoreSet('exportData')).toBe('all');
    expect(ReportScores.reportScoreSet('printGrades')).toBe('all');
    expect(SEAM_SOURCE).toMatch(/\n\s*printGrades: 'all',/);
    expect(SEAM_SOURCE).toMatch(/\n\s*exportData: 'all',/);
  });

  it('the guard sees each way around the seam, and no way through a comment', () => {
    const caught = source => Object.keys(aroundTheSeam(source));
    expect(caught('var all = getScores(cid)[sid] || [];')).toEqual(['getScores']);
    expect(caught('var s = getAssignmentStatus(cid, sid, aid);')).toEqual(['getAssignmentStatus']);
    expect(caught('var s = typeof getScoreReportNote === "function" ? 1 : 0;')).toEqual(['getScoreReportNote']);
    expect(caught('var read = window.getScoreComment;')).toEqual(['getScoreComment']);
    expect(caught('var c = dataLayer.getScoreComment(cid, sid, aid);')).toEqual(['getScoreComment']);
    expect(caught('var c = ReportScores["getScoreComment"](cid, sid, aid);')).toEqual(['getScoreComment']);
    expect(caught('var readers = { note: getScoreReportNote };')).toEqual(['getScoreReportNote']);
    expect(caught('var { getTagComment } = window;')).toEqual(['getTagComment']);
    expect(caught('var read = window["getRubricCheckIds"];')).toEqual(['getRubricCheckIds']);
    expect(caught('var { getPointsScore: read } = window;')).toEqual(['getPointsScore']);
    expect(caught('var x = _cache.scores[cid];')).toEqual(['_cache']);
    expect(caught('var x = JSON.parse(localStorage.getItem("gb-scores-" + cid));')).toEqual([
      'stored scores (gb-scores-)',
    ]);
    expect(caught('var x = localStorage.getItem(`gb-rubric-checks-${cid}`);')).toEqual([
      'stored scores (gb-rubric-checks-)',
    ]);
    expect(caught('withReturnedOnly(function () { return draw(); });')).toEqual(['withReturnedOnly']);
    expect(caught('if (_scoreSet === "returned") draw();')).toEqual(['_scoreSet']);
    expect(caught('var list = sortStudents(getStudents(cid), "missing", cid);')).toEqual([
      'sortStudents (not by name)',
    ]);
    expect(caught('var list = sortStudents(getStudents(cid), mode, cid);')).toEqual(['sortStudents (not by name)']);
    expect(caught('var sort = sortStudents;')).toEqual(['sortStudents (not called)']);
    // What a report file may write.
    expect(caught('var list = sortStudents(getStudents(cid), "lastName");')).toEqual([]);
    expect(caught('var list = sortStudents(getStudents(cid), first ? "firstName" : "lastName");')).toEqual([]);
    expect(
      caught('var all = ReportScores.entries(cid, sid); var s = ReportScores.getAssignmentStatus(cid, sid, aid);'),
    ).toEqual([]);
    expect(caught('var c = ReportScores.getScoreComment(cid, sid, aid) || ReportScores.getScores(cid)[sid];')).toEqual(
      [],
    );
    expect(caught('var api = { getScores: scores, getScoreComment: comment };')).toEqual([]);
    expect(caught('/* getScores(cid) is read through ReportScores */ var x = 1; // getAssignmentStatus')).toEqual([]);
  });

  it('the seam is the only file that names the returned set or turns a report to returned grades', () => {
    const named = aroundTheSeam(SEAM_SOURCE);
    // Built on these, and nothing else of the data layer's.
    expect(Object.keys(named).sort()).toEqual(
      [
        '_scoreSet',
        'getAssignmentStatuses',
        'getCompletionMark',
        'getPointsScore',
        'getReturnedRubricCheckIds',
        'getReturnedScores',
        'getRubricCheckIds',
        'getRubricCriterionBeyond',
        'getRubricCriterionComment',
        'getScoreComment',
        'getScoreReportNote',
        'getScores',
        'getTagComment',
        'withReturnedOnly',
      ].sort(),
    );
    expect(named.withReturnedOnly).toBe(1);
    expect(named.getScores).toBe(1);
  });

  it.each(Object.keys(DOORS))('%s runs these functions inside withReportScores, from its first lines', file => {
    const doors = doorsOf(read(file));
    expect(doors.surface).toBe(DOORS[file].surface);
    expect(doors.names).toEqual(DOORS[file].names);
    expect(doors.late).toEqual([]);
  });

  it('sees a function wrapped too late to count', () => {
    const file = wrapping =>
      "window.X = (function () {\n  'use strict';\n" +
      wrapping +
      '\n  function draw() {}\n  return { draw: draw };\n})();';
    const first = "  draw = ReportScores.scoped('progress', draw);";
    expect(doorsOf(file(first))).toEqual({ surface: 'progress', names: ['draw'], late: [] });
    const helper =
      "  var _inReportScores = function (fn) {\n    return ReportScores.scoped('questionnaire', fn);\n  };\n";
    expect(doorsOf(file(helper + '  draw = _inReportScores(draw);'))).toEqual({
      surface: 'questionnaire',
      names: ['draw'],
      late: [],
    });
    // After something else has run, or inside a function, the function may already be kept unwrapped.
    expect(doorsOf(file('  var kept = draw;\n' + first)).late).toEqual(['draw']);
    expect(doorsOf(file('  function later() {\n  ' + first + '\n  }\n  later();')).late).toEqual(['draw']);
    expect(doorsOf(file('  if (window.fast) {\n  ' + first + '\n  }')).late).toEqual(['draw']);
  });

  it('no other report file has functions of its own to run there', () => {
    REPORT_FILES.filter(file => !DOORS[file]).forEach(file => {
      expect(doorsOf(read(file)).names, file).toEqual([]);
    });
  });

  it('every block renderer report-blocks.js gives out is one of them', () => {
    const given = Object.keys(ReportBlocks).filter(name => /^renderBlock|^renderReportBlock$|^focusArea$/.test(name));
    expect(given.length).toBeGreaterThan(20);
    expect(given.filter(name => BLOCKS.indexOf(name) < 0)).toEqual([]);
  });

  /* What a report keeps to draw faster holds the set of scores in its key,
     so a level or a page read from one set is never given to the other. */
  it.each([
    ['shared/report-blocks.ts', '_passCache', "key = ReportScores.setInUse() + '#' + key;"],
    [
      'teacher/report-questionnaire.ts',
      '_factsCache',
      "var key = pageState._activeCourse + '|' + student.id + '|' + getTermId() + '|' + _scoreSetKey();",
    ],
    [
      'teacher/report-questionnaire.ts',
      '_staleCache',
      "var key = cid + '|' + student.id + '|' + termId + '|' + _scoreSetKey();",
    ],
    [
      'teacher/report-questionnaire.ts',
      '_claimCache (read)',
      "var hit = pageState._claimCache[key + '|' + _scoreSetKey()];",
    ],
    [
      'teacher/report-questionnaire.ts',
      '_claimCache (kept)',
      "pageState._claimCache[key + '|' + _scoreSetKey()] = { sig: sig, v: v };",
    ],
    ['teacher/report-questionnaire.ts', '_shared', "var key = cid + '|' + termId + '|' + _scoreSetKey();"],
    [
      'teacher/report-questionnaire.ts',
      'the set in those keys',
      "return ReportScores.reportScoreSet('questionnaire');",
    ],
    [
      'teacher/page-reports.ts',
      '_classFit',
      "return [pageState.activeCourse, ctx.termId, pageState.reportPaper, form, _reportSet(), _day()].join('|');",
    ],
    [
      'teacher/page-reports.ts',
      '_lastSummary (kept)',
      'pageState._lastSummary = summary;\n    pageState._lastSummarySet = _reportSet();',
    ],
    [
      'teacher/page-reports.ts',
      '_lastSummary (read)',
      '= (pageState._lastSummarySet === _reportSet() && pageState._lastSummary) || {',
    ],
    ['teacher/page-reports.ts', 'the set in those keys', "return ReportScores.reportScoreSet('progress');"],
  ])('%s keys %s by the set of scores', (file, what, text) => {
    expect(read(file)).toContain(text);
  });
});

/* ── Loading the seam with a row changed, as S2-F1 will change it ── */

const REPORTS_ON_RETURNED = {
  progress: 'returned',
  handout: 'returned',
  questionnaire: 'returned',
};

/* ── 2. The seam itself ──────────────────────────────────────── */

/* ── 3 and 4. Behaviour, on the Demo class ───────────────────── */

/* The calc.js functions that read no score: they format a number they are
   given, read a setting or the report's term, or do arithmetic on what is
   passed in. A report file may call them anywhere. Every other function
   calc.js gives out is taken to read grades, and a report file calls it
   only inside withReportScores; a new one is watched until it is listed
   here. */
const NO_SCORE = new Set([
  // The class's grading style: Proficiency, Letter or Both (a setting).
  'courseGradeMode',
  // A level it is given, as the class shows it.
  'formatLevel',
  // A level it is given, as its proficiency word.
  'levelWord',
  // The report's term: which one is in view, and putting one in view (the Reports page).
  'getActiveTerm',
  'setActiveTerm',
  // A level, %, or points figure it is given, as calc.js prints and reads it.
  'printedLevel',
  'roundLevel',
  'wholePercent',
  'oneDecimal',
  'nearestScoreLevelName',
  // A level it is given, as a student reads it (calc.js; DECISIONS, "Student-facing levels are proficiencies").
  'studentLevelText',
  'studentMarkText',
  'studentLevelChange',
  'studentGroupGradeText',
  'studentLevelBarPercent',
  'studentLevelStep',
]);

// Each drawing of the class takes a few seconds; a slow runner gets a minute.
describe('report surfaces on the Demo class', { timeout: 60000 }, () => {
  const REPORTS = ['progress', 'quick', 'questionnaire'];
  const TEACHERS = ['printGrades', 'export'];
  let cid;
  let working; // the teacher's working copy, drafts and all
  let ticks;
  let wasDemo;

  // Lets a render's kept levels go (report-blocks.js keeps them until the task ends).
  const settle = () => new Promise(done => setTimeout(done, 0));

  // Every surface, drawn from a clean start.
  async function draw(only) {
    await settle();
    clearProfCache();
    freshGenerate();
    return surfaces(cid, only, { handout: false });
  }

  beforeAll(() => {
    wasDemo = window.isDemoMode;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    loadSeam();
    cid = loadDemoClass();
    setActiveTerm(cid, null);
    working = structuredClone(getScores(cid));
    ticks = structuredClone(getRubricChecks(cid));
  });

  const reset = () => {
    loadSeam();
    delete globalThis.getReturnedScores;
    delete globalThis.getReturnedRubricCheckIds;
    _cache.scores[cid] = structuredClone(working);
    _cache.rubricChecks[cid] = structuredClone(ticks);
    _scoreSet = 'all';
    clearProfCache();
  };
  afterEach(reset);

  afterAll(() => {
    loadSeam(null, true);
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  /* Runs `fn` and gives back every read of the class's scores, statuses or
     ticks made while no report surface was running: "reader at file:line". */
  function readsOutsideTheSeam(fn) {
    const names = ['getScores', 'getAssignmentStatuses', 'getRubricChecks'];
    const kept = {};
    const outside = new Set();
    let inside = 0;
    names.forEach(name => {
      kept[name] = globalThis[name];
      globalThis[name] = function () {
        if (ReportScores.running() === null) {
          const frames = (new Error().stack || '').match(/(?:teacher|shared)\/[a-z-]+\.(?:js|ts):\d+/g) || [];
          const reader = frames.find(at => at.startsWith('teacher/') || MOVED_FROM_TEACHER.includes(at.split(':')[0]));
          outside.add(name + ' at ' + (reader || 'unknown'));
        } else inside++;
        return kept[name].apply(this, arguments);
      };
    });
    try {
      fn();
    } finally {
      names.forEach(name => (globalThis[name] = kept[name]));
    }
    return { outside: Array.from(outside).sort(), inside };
  }

  /* calc.js keeps what it has worked out, so a grade asked for twice is read
     once: a read outside the seam can hide behind an earlier one. This
     watches the asking instead. Runs `fn` and gives back every call a
     report file made to calc.js for a grade while no report surface was
     running: "function from file:line". */
  function gradesAskedOutsideTheSeam(fn) {
    const names = Object.keys(Calc).filter(name => typeof globalThis[name] === 'function' && !NO_SCORE.has(name));
    const kept = {};
    const outside = new Set();
    let inside = 0;
    names.forEach(name => {
      kept[name] = globalThis[name];
      globalThis[name] = function () {
        if (ReportScores.running() !== null) inside++;
        else {
          // The line that called calc.js: the frame above this one.
          const caller = ((new Error().stack || '').split('\n')[2] || '').match(
            /(teacher|shared)\/[a-z-]+\.(?:js|ts):\d+/,
          );
          if (caller && REPORT_FILES.indexOf(caller[0].split(':')[0]) >= 0) outside.add(name + ' from ' + caller[0]);
        }
        return kept[name].apply(this, arguments);
      };
    });
    try {
      fn();
    } finally {
      names.forEach(name => (globalThis[name] = kept[name]));
    }
    return { outside: Array.from(outside).sort(), inside, watched: names.length };
  }

  it('the spy sees a read made outside the seam', () => {
    const student = getStudents(cid)[0];
    const bare = readsOutsideTheSeam(() => getOverallProficiency(cid, student.id));
    clearProfCache();
    const inSeam = readsOutsideTheSeam(() =>
      ReportScores.withReportScores('progress', () => getOverallProficiency(cid, student.id)),
    );
    expect(bare.outside.length).toBeGreaterThan(0);
    expect(inSeam.outside).toEqual([]);
    expect(inSeam.inside).toBeGreaterThan(0);
    // One rubric sheet asked for on its own is a helper: it reads where it is called (here, outside every surface).
    const lab = getAssessments(cid).find(a => a.rubricId);
    const sheet = readsOutsideTheSeam(() => RubricPrint.sheetData(cid, lab.id, student.id));
    expect(sheet.outside.join(' ')).toContain('teacher/rubric-print.ts');
    // The handout as Print Rubrics draws it is a report surface of its own (S2-F1): its reads are inside.
    const opts = Object.assign({}, RubricPrint.DEFAULT_OPTIONS, { mode: 'completed', students: 'all', layout: 'full' });
    const handout = readsOutsideTheSeam(() => RubricPrint.renderPages(cid, lab.id, opts));
    expect(handout.outside).toEqual([]);
    expect(handout.inside).toBeGreaterThan(0);
  });

  /* One drawing of every surface with all three spies on: the reads, the
     asks of calc.js, and the functions run inside withReportScores. */
  let spied = null;
  async function spiedDraw() {
    if (spied) return spied;
    await settle();
    // No cache is left to hide a read: and a grade calc.js already holds is still a grade asked for.
    clearProfCache();
    freshGenerate();
    const real = ReportScores.withReportScores;
    const later = [];
    let runs = 0;
    ReportScores.withReportScores = function (surface, fn) {
      const result = real.call(this, surface, fn);
      runs++;
      if (result && typeof result.then === 'function') later.push(surface);
      return result;
    };
    const found = {};
    try {
      found.reads = readsOutsideTheSeam(() => {
        found.asked = gradesAskedOutsideTheSeam(() => surfaces(cid, null, { handout: false }));
      });
    } finally {
      ReportScores.withReportScores = real;
    }
    found.later = later;
    found.runs = runs;
    spied = found;
    return spied;
  }

  it('every score, status and tick read while a surface is drawn is made inside withReportScores', async () => {
    const { reads } = await spiedDraw();
    expect(reads.outside).toEqual([]);
    // And there were reads to see: the reports were drawn from scores.
    expect(reads.inside).toBeGreaterThan(1000);
  });

  it('every grade a report file asks calc.js for while a surface is drawn is asked for inside withReportScores', async () => {
    const { asked } = await spiedDraw();
    expect(asked.outside).toEqual([]);
    expect(asked.inside).toBeGreaterThan(1000);
    expect(asked.watched).toBeGreaterThan(60);
    // It sees one: a single rubric sheet asked for outside every surface (a helper reads in its caller's set).
    const lab = getAssessments(cid).find(a => a.rubricId);
    const scored = getStudents(cid).find(s => getAssessmentOverallScore(cid, s.id, lab.id) > 0);
    const sheet = gradesAskedOutsideTheSeam(() => RubricPrint.sheetData(cid, lab.id, scored.id));
    expect(sheet.outside.join(' ')).toContain('getAssessmentOverallScore from teacher/rubric-print.ts');
    // The handout as Print Rubrics draws it asks inside its own surface (S2-F1).
    const opts = Object.assign({}, RubricPrint.DEFAULT_OPTIONS, { mode: 'completed', students: 'all', layout: 'full' });
    const handout = gradesAskedOutsideTheSeam(() => RubricPrint.renderPages(cid, lab.id, opts));
    expect(handout.outside).toEqual([]);
    expect(handout.inside).toBeGreaterThan(0);
  });

  it('no function run inside withReportScores leaves work for later (S2-F1 would refuse it)', async () => {
    const { later, runs } = await spiedDraw();
    expect(later).toEqual([]);
    expect(runs).toBeGreaterThan(1000);
  });

  /* The class with drafts, drawn once for the tests below: on all work, with
     the reports' rows on returned, and as a class whose working copy is the
     returned grades. */
  let drafts;
  let drawn;
  beforeAll(async () => {
    const c = classWithDrafts(cid, working, ticks);
    // All work, as every surface is today.
    _cache.scores[cid] = structuredClone(c.scores);
    _cache.rubricChecks[cid] = structuredClone(c.checks);
    const allWork = await draw();

    // The rows turned, as S2-F1 and S2-F2 will turn them; the class unchanged.
    loadSeam(REPORTS_ON_RETURNED);
    globalThis.getReturnedScores = () => c.returned;
    globalThis.getReturnedRubricCheckIds = (id, sid, aid) => (c.returnedTicks[sid + ':' + aid] || []).slice();
    const onReturned = await draw();

    // A class whose working copy is the returned grades, on all work.
    loadSeam();
    delete globalThis.getReturnedScores;
    delete globalThis.getReturnedRubricCheckIds;
    _cache.scores[cid] = structuredClone(c.returned);
    _cache.rubricChecks[cid] = structuredClone(c.returnedTicks);
    const returnedClass = await draw();
    drafts = c;
    drawn = { allWork, onReturned, returnedClass };
    reset();
  }, 120000);

  it('with the reports’ rows on returned, each report is the report of a class that has only the returned grades', () => {
    const { allWork, onReturned, returnedClass } = drawn;
    const keys = Object.keys(allWork);
    expect(Object.keys(onReturned)).toEqual(keys);
    expect(Object.keys(returnedClass)).toEqual(keys);
    const of = names => keys.filter(k => names.indexOf(surfaceOf(k)) >= 0);

    // Every report surface, part for part: nothing in it came from a draft.
    const leaked = of(REPORTS).filter(k => onReturned[k] !== returnedClass[k]);
    expect(leaked).toEqual([]);
    // The drafts matter in this class: all work prints something else.
    const moved = of(REPORTS).filter(k => onReturned[k] !== allWork[k]);
    REPORTS.forEach(surface => expect(moved.filter(k => surfaceOf(k) === surface).length, surface).toBeGreaterThan(0));

    // Print Grades and Export stay on all work: the same with the rows turned.
    expect(of(TEACHERS).filter(k => onReturned[k] !== allWork[k])).toEqual([]);
    expect(of(TEACHERS).filter(k => onReturned[k] !== returnedClass[k]).length).toBeGreaterThan(0);
  });

  it('a draft’s comment, note and tick are nowhere in a report on returned grades, and still in the teacher’s own', () => {
    const c = drafts;
    const holding = (drawn, names, needle) =>
      Object.keys(drawn).filter(k => names.indexOf(surfaceOf(k)) >= 0 && drawn[k].indexOf(needle) >= 0);

    // On all work the draft is on the reports: the test has something to find.
    const { allWork, onReturned } = drawn;
    expect(holding(allWork, ['quick'], 'ZZDRAFT overall comment.').length).toBeGreaterThan(0);
    expect(holding(allWork, ['quick'], 'ZZDRAFT criterion comment.').length).toBeGreaterThan(0);
    expect(holding(allWork, ['questionnaire'], 'ZZDRAFT note for the report').length).toBeGreaterThan(0);
    expect(holding(allWork, ['quick'], 'ZZDRAFT changed quiz comment.').length).toBeGreaterThan(0);
    expect(holding(allWork, ['quick'], 'ZZDRAFT changed check comment.').length).toBeGreaterThan(0);
    expect(holding(allWork, ['quick'], 'ZZDRAFT changed criterion comment.').length).toBeGreaterThan(0);
    // The ticks on a Feedback Page's card, as ids.
    const ticksOn = (drawn, sid, aid) =>
      JSON.parse(drawn['year › quick › ' + sid])
        .feedback.filter(item => item.id === aid)
        .flatMap(item => item.rubric.rows)
        .flatMap(row => Object.values(row.checks || {}).flat())
        .filter(x => x.ticked)
        .map(x => x.id)
        .sort();
    expect(ticksOn(allWork, c.student.id, c.lab.id)).toEqual([c.tick.id]);
    expect(ticksOn(allWork, c.other.id, c.lab2.id)).toEqual(c.checks[c.other.id + ':' + c.lab2.id].slice().sort());

    expect(holding(onReturned, REPORTS, 'ZZDRAFT')).toEqual([]);
    // The piece itself is not on the student's Feedback Pages: its grade was never returned.
    const feedback = JSON.parse(onReturned['year › quick › ' + c.student.id]).feedback;
    expect(feedback.find(item => item.id === c.lab.id)).toBeUndefined();
    // What was changed since it was returned prints as it was returned: the comments and the ticks.
    expect(holding(onReturned, ['quick'], 'Returned quiz comment.').length).toBeGreaterThan(0);
    expect(holding(onReturned, ['quick'], 'Returned check comment.').length).toBeGreaterThan(0);
    expect(holding(onReturned, ['quick'], 'Returned criterion comment.').length).toBeGreaterThan(0);
    expect(ticksOn(onReturned, c.other.id, c.lab2.id)).toEqual(
      c.returnedTicks[c.other.id + ':' + c.lab2.id].slice().sort(),
    );
    // The teacher's own record keeps it.
    expect(holding(onReturned, ['export'], 'ZZDRAFT overall comment.').length).toBe(1);
    expect(holding(onReturned, ['export'], 'ZZDRAFT note for the report').length).toBe(1);
    expect(holding(onReturned, ['export'], 'ZZDRAFT changed quiz comment.').length).toBe(1);
  });

  it('levels a render keeps are kept for one set: a block drawn on all work, then on returned grades in the same task', async () => {
    const c = drafts;
    _cache.scores[cid] = structuredClone(c.scores);
    /* One student's first-term work was never returned: on all work they
       have a level at the last report, on returned grades they have none,
       and the blocks print the change since then. */
    const [first, second] = getReportingTerms(cid);
    const since = new Set(
      getAssessments(cid)
        .filter(a => a.date > first.ends_on)
        .map(a => a.id),
    );
    const student = c.other;
    const returned = Object.assign({}, c.returned, {
      [student.id]: c.returned[student.id].filter(e => since.has(e.assessmentId)),
    });
    expect(returned[student.id].length).toBeGreaterThan(0);
    expect(returned[student.id].length).toBeLessThan(c.returned[student.id].length);
    globalThis.getReturnedScores = () => returned;
    const ctx = { termId: 'term-' + second.ordinal, termLabel: second.label };
    const autos = ReportBlocks.showDefaults(cid);
    // The blocks that read the start of the term and the last report's levels (report-blocks.js _pass).
    const blocks = () =>
      ['proficiency', 'progress', 'next-steps', 'academic-summary']
        .map(id => ReportBlocks.renderReportBlock(id, cid, student, ctx, ReportSheets.optionsFor({ block: id }, autos)))
        .join('\n');
    setActiveTerm(cid, second.ordinal);
    try {
      await settle();
      clearProfCache();
      const allWork = blocks();
      // No pause: what the all-work render kept is still held.
      const straightAfter = withReturnedOnly(blocks);
      await settle();
      clearProfCache();
      const fromClean = withReturnedOnly(blocks);
      expect(straightAfter).toBe(fromClean);
      expect(fromClean).not.toBe(allWork);
      // And the other way round.
      await settle();
      clearProfCache();
      withReturnedOnly(blocks);
      expect(blocks()).toBe(allWork);
    } finally {
      setActiveTerm(cid, null);
    }
  });
});
