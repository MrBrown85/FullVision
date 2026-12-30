/**
 * Reports read grades through one entry, shared/report-scores.ts
 * (student page build plan 1.3, S2 and section 5, "A draft leaks to a
 * family"; S2-T1).
 *
 * 1. The source guard. No shared report file names one of the data layer's
 *    readers of scores, comments, notes, ticks or statuses, reaches into
 *    its cache, or switches the set of scores itself. Each reads through
 *    ReportScores. The functions each file runs inside withReportScores
 *    are pinned by name.
 * 2. The seam itself: the table, withReportScores, scoped, the readers.
 *    The tests start from every report row on 'all' and turn the rows
 *    themselves (loadSeam), so they test the mechanism whatever the table
 *    says. What the table says is pinned on its own.
 * 3. The readers on Demo Mode's Science 8, with drafts in it.
 *
 * What the new app's reports give on returned grades: tests/reports-hold-drafts.test.js.
 */
import './setup.js';
import { readdirSync, readFileSync } from 'fs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { classWithDrafts } from './helpers/class-with-drafts.js';
import { aroundTheSeam, BLOCKS, doorsOf, loadSeam, readKept, SEAM, SEAM_SOURCE } from './helpers/report-seam.js';

/* ── 1. The source guard ─────────────────────────────────────── */

/* A report file of shared/: named for a report, a comment or the export. A
   new one is guarded as soon as it is added. */
const REPORT_FILES = readdirSync('shared')
  .filter(name => /^(report-.*|comment-.*|grade-report|all-my-data)\.ts$/.test(name))
  .map(name => 'shared/' + name)
  .filter(file => file !== SEAM);

const DOORS = {
  'shared/report-blocks.ts': { surface: 'progress', names: BLOCKS },
  'shared/comment-today.ts': { surface: 'questionnaire', names: ['compsOf', 'markedCounts', 'read'] },
  'shared/all-my-data.ts': { surface: 'exportData', names: ['rows', 'classRows'] },
};

/** The surfaces the new app names: withReportScores('progress', …). */
const surfacesNamedIn = folder =>
  readdirSync(folder)
    .filter(name => name.endsWith('.ts'))
    .flatMap(name => [...readFileSync(`${folder}/${name}`, 'utf-8').matchAll(/withReportScores\('(\w+)'/g)])
    .map(([, surface]) => surface);

describe('report files read scores only through ReportScores', () => {
  it('covers the report files S2 names, and their neighbours', () => {
    [
      'shared/report-blocks.ts',
      'shared/comment-bank-engine.ts',
      'shared/grade-report.ts',
      'shared/all-my-data.ts',
      'shared/report-sheets.ts',
      'shared/report-issues.ts',
      'shared/comment-personal.ts',
    ].forEach(file => expect(REPORT_FILES, file).toContain(file));
  });

  it.each(REPORT_FILES)('%s names no reader of scores, comments, notes, ticks or statuses', file => {
    expect(aroundTheSeam(readKept(file))).toEqual({});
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
    const doors = doorsOf(readKept(file));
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
      expect(doorsOf(readKept(file)).names, file).toEqual([]);
    });
  });

  it('every block renderer report-blocks.js gives out is one of them', () => {
    const given = Object.keys(ReportBlocks).filter(name => /^renderBlock|^renderReportBlock$|^focusArea$/.test(name));
    expect(given.length).toBeGreaterThan(20);
    expect(given.filter(name => BLOCKS.indexOf(name) < 0)).toEqual([]);
  });

  /* What a report keeps to draw faster holds the set of scores in its key,
     so a level read from one set is never given to the other. */
  it('shared/report-blocks.ts keys _passCache by the set of scores', () => {
    expect(readKept('shared/report-blocks.ts')).toContain("key = ReportScores.setInUse() + '#' + key;");
  });

  it('every surface a file names is in the one table', () => {
    const named = Object.values(DOORS).map(({ surface }) => surface);
    // Print Grades reads all work itself in the new app (data-api/printGrades.ts), so it names no surface.
    const all = new Set([...named, ...surfacesNamedIn('data-api'), 'printGrades']);
    expect(ReportScores.surfaces().slice().sort()).toEqual([...all].sort());
    // The Note for the Report's preview (S2-F2).
    expect(surfacesNamedIn('data-api')).toContain('grader');
  });
});

/* ── 2. The seam itself ──────────────────────────────────────── */

describe('ReportScores', () => {
  beforeAll(() => loadSeam());
  afterAll(() => loadSeam(null, true));
  afterEach(() => {
    loadSeam();
    delete globalThis.getReturnedScores;
    delete globalThis.getReturnedRubricCheckIds;
    _scoreSet = 'all';
  });

  it('puts every surface on all work when every report row is on all work', () => {
    expect(ReportScores.surfaces()).toEqual([
      'progress',
      'handout',
      'questionnaire',
      'grader',
      'printGrades',
      'exportData',
    ]);
    ReportScores.surfaces().forEach(surface => expect(ReportScores.reportScoreSet(surface), surface).toBe('all'));
  });

  it('the table as written: what a family or a student reads on returned grades (S2-F1, S2-F2), the teacher’s own on all work', () => {
    loadSeam(null, true);
    expect(
      Object.fromEntries(ReportScores.surfaces().map(surface => [surface, ReportScores.reportScoreSet(surface)])),
    ).toEqual({
      progress: 'returned',
      handout: 'returned',
      questionnaire: 'returned',
      grader: 'all',
      printGrades: 'all',
      exportData: 'all',
    });
  });

  it('refuses a surface that is not in the table, when it is named and when it is run', () => {
    expect(() => ReportScores.reportScoreSet('gradebook')).toThrow(/not a report surface/);
    expect(() => ReportScores.withReportScores('gradebook', () => 1)).toThrow(/not a report surface/);
    expect(() => ReportScores.scoped('gradebook', () => 1)).toThrow(/not a report surface/);
  });

  it('withReportScores runs the function, gives back what it returns, and says which surface is running', () => {
    expect(ReportScores.running()).toBe(null);
    const got = ReportScores.withReportScores('progress', () => ({ running: ReportScores.running(), set: _scoreSet }));
    expect(got).toEqual({ running: 'progress', set: 'all' });
    expect(ReportScores.running()).toBe(null);
  });

  it('lets go of the surface when the function throws', () => {
    expect(() =>
      ReportScores.withReportScores('progress', () => {
        throw new Error('a block failed');
      }),
    ).toThrow('a block failed');
    expect(ReportScores.running()).toBe(null);
  });

  it('the outermost surface decides: a report drawn inside another takes its set', () => {
    const seen = ReportScores.withReportScores('questionnaire', () =>
      ReportScores.withReportScores('progress', () => ReportScores.running()),
    );
    expect(seen).toBe('questionnaire');
  });

  it('scoped keeps the arguments, `this` and the result', () => {
    const owner = {
      base: 10,
      add: ReportScores.scoped('questionnaire', function (a, b) {
        return { sum: this.base + a + b, running: ReportScores.running(), count: arguments.length };
      }),
    };
    expect(owner.add(1, 2)).toEqual({ sum: 13, running: 'questionnaire', count: 2 });
    expect(ReportScores.running()).toBe(null);
  });

  it('follows the set calc.js is using: inside withReturnedOnly everything here is returned grades', () => {
    globalThis.getReturnedScores = () => ({ s1: [{ assessmentId: 'a1', tagId: 't', score: 4, note: 'Returned.' }] });
    expect(ReportScores.setInUse()).toBe('all');
    const inside = withReturnedOnly(() => ({
      set: ReportScores.setInUse(),
      // A surface on all work is never given all work inside returned grades.
      surface: ReportScores.reportScoreSet('printGrades'),
      nested: ReportScores.withReportScores('printGrades', () => _scoreSet),
      entries: ReportScores.entries('c', 's1'),
      comment: ReportScores.getScoreComment('c', 's1', 'a1'),
    }));
    expect(inside.set).toBe('returned');
    expect(inside.surface).toBe('returned');
    expect(inside.nested).toBe('returned');
    expect(inside.entries).toHaveLength(1);
    expect(inside.comment).toBe('Returned.');
    expect(ReportScores.setInUse()).toBe('all');
  });

  describe('with a surface’s row set to returned', () => {
    it('runs that surface’s reports in returned grades and leaves the others on all work', () => {
      loadSeam({ progress: 'returned' });
      globalThis.getReturnedScores = () => ({});
      expect(ReportScores.reportScoreSet('progress')).toBe('returned');
      expect(ReportScores.reportScoreSet('questionnaire')).toBe('all');
      expect(ReportScores.withReportScores('progress', () => [_scoreSet, ReportScores.setInUse()])).toEqual([
        'returned',
        'returned',
      ]);
      expect(ReportScores.withReportScores('questionnaire', () => _scoreSet)).toBe('all');
      expect(_scoreSet).toBe('all');
      // A function wrapped before the row changed follows the row as it is now.
      const scopedBefore = ReportScores.scoped('progress', () => _scoreSet);
      loadSeam();
      expect(scopedBefore()).toBe('all');
      loadSeam({ progress: 'returned' });
      expect(scopedBefore()).toBe('returned');
    });

    it('a report drawn inside an all-work surface stays on all work, and inside a returned one on returned', () => {
      loadSeam({ progress: 'returned' });
      globalThis.getReturnedScores = () => ({});
      // Print Grades calling a block: the class sheet stays the teacher's.
      expect(
        ReportScores.withReportScores('printGrades', () =>
          ReportScores.withReportScores('progress', () => [_scoreSet, ReportScores.reportScoreSet('progress')]),
        ),
      ).toEqual(['all', 'all']);
      // The questionnaire (all work here) drawn inside a Progress Report takes the report's set.
      expect(
        ReportScores.withReportScores('progress', () =>
          ReportScores.withReportScores('questionnaire', () => _scoreSet),
        ),
      ).toBe('returned');
    });

    it('refuses a report that leaves work for later, as calc.js does', () => {
      loadSeam({ progress: 'returned' });
      expect(() => ReportScores.withReportScores('progress', async () => 1)).toThrow(/does not finish at once/);
      expect(ReportScores.running()).toBe(null);
      expect(_scoreSet).toBe('all');
    });

    it('fails closed: with nothing to give the returned set, a read stops with an error', () => {
      loadSeam({ progress: 'returned' });
      const draw = () => ReportScores.withReportScores('progress', () => ReportScores.entries('c', 's1'));
      expect(draw).toThrow(/nothing loaded here can give them/);
      globalThis.getReturnedScores = () => null;
      expect(draw).toThrow(/not a set of scores/);
      globalThis.getReturnedScores = () => [];
      expect(draw).toThrow(/not a set of scores/);
      globalThis.getReturnedScores = () => ({ s1: 'x' });
      expect(draw).toThrow(/not a set of scores/);
      globalThis.getReturnedScores = () => Promise.resolve({});
      expect(draw).toThrow(/not a set of scores/);
      globalThis.getReturnedScores = () => ({});
      // A student who is not in the set has no returned grade.
      expect(draw()).toEqual([]);
      expect(ReportScores.running()).toBe(null);
    });

    it('checklist ticks have no returned reader yet: on returned grades they stop with an error, never the draft ticks', () => {
      loadSeam({ progress: 'returned' });
      globalThis.getReturnedScores = () => ({});
      const ticks = () =>
        ReportScores.withReportScores('progress', () => ReportScores.getRubricCheckIds('c', 's1', 'a1'));
      expect(ticks).toThrow(/returned checklist ticks/);
      globalThis.getReturnedRubricCheckIds = (cid, sid, aid) => [cid, sid, aid];
      expect(ticks()).toEqual(['c', 's1', 'a1']);
    });
  });
});

/* ── 3. The readers, on the Demo class ───────────────────────── */

describe('the readers on the Demo class', { timeout: 60000 }, () => {
  let cid;
  let working; // the teacher's working copy, drafts and all
  let ticks;
  let wasDemo;
  let drafts;

  beforeAll(() => {
    wasDemo = window.isDemoMode;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    loadSeam();
    cid = loadDemoClass();
    setActiveTerm(cid, null);
    working = structuredClone(getScores(cid));
    ticks = structuredClone(getRubricChecks(cid));
    drafts = classWithDrafts(cid, working, ticks);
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

  it('a Note for the Report prints only once that piece’s grade has been returned (ruling 11)', () => {
    const c = drafts;
    _cache.scores[cid] = structuredClone(c.scores);
    // A second note, on a piece of the same student's that was returned.
    const returnedPiece = c.returned[c.student.id].find(e => e.score > 0);
    _cache.scores[cid][c.student.id].forEach(e => {
      if (e.assessmentId === returnedPiece.assessmentId) e.reportNote = 'Linked the poster to the Act';
    });
    globalThis.getReturnedScores = () => c.returned;
    const notes = () => [
      ReportScores.getScoreReportNote(cid, c.student.id, c.lab.id),
      ReportScores.getScoreReportNote(cid, c.student.id, returnedPiece.assessmentId),
    ];
    expect(notes()).toEqual(['ZZDRAFT note for the report', 'Linked the poster to the Act']);
    expect(withReturnedOnly(notes)).toEqual(['', 'Linked the poster to the Act']);
  });

  it('on a class with nothing in draft, every reader gives on returned grades what the data layer gives', () => {
    const c = drafts;
    _cache.scores[cid] = structuredClone(c.scores);
    _cache.rubricChecks[cid] = structuredClone(c.checks);
    globalThis.getReturnedScores = id => getScores(id);
    globalThis.getReturnedRubricCheckIds = (id, sid, aid) => getRubricCheckIds(id, sid, aid);
    const readAll = via => {
      const out = [];
      getStudents(cid).forEach(s => {
        out.push(via.entries(cid, s.id));
        getAssessments(cid).forEach(a => {
          const rubric = a.rubricId ? getRubricById(cid, a.rubricId) : null;
          out.push([
            via.getPointsScore(cid, s.id, a.id),
            via.getCompletionMark(cid, s.id, a.id),
            via.getScoreComment(cid, s.id, a.id),
            via.getScoreReportNote(cid, s.id, a.id),
            via.getRubricCheckIds(cid, s.id, a.id),
            via.getAssignmentStatus(cid, s.id, a.id),
            (a.tagIds || []).map(t => via.getTagComment(cid, s.id, a.id, t)),
            ((rubric && rubric.criteria) || []).map(crit => [
              via.getRubricCriterionComment(cid, s.id, a.id, crit),
              via.getRubricCriterionBeyond(cid, s.id, a.id, crit),
            ]),
          ]);
        });
      });
      return JSON.stringify(out);
    };
    const dataLayer = readAll({
      entries: (id, sid) => getScores(id)[sid] || [],
      getPointsScore,
      getCompletionMark,
      getScoreComment,
      getScoreReportNote,
      getRubricCheckIds,
      getAssignmentStatus,
      getTagComment,
      getRubricCriterionComment,
      getRubricCriterionBeyond,
    });
    expect(ReportScores.getScores(cid)).toBe(getScores(cid));
    expect(withReturnedOnly(() => ReportScores.getScores(cid))).toBe(getScores(cid));
    // On all work the readers are the data layer's own.
    expect(readAll(ReportScores)).toBe(dataLayer);
    // On returned grades they work it out from the returned set: the same, with nothing in draft.
    expect(withReturnedOnly(() => readAll(ReportScores))).toBe(dataLayer);
    expect(dataLayer).toContain('ZZDRAFT criterion comment.');
    expect(ReportScores.getAssignmentStatuses(cid)).toBe(getAssignmentStatuses(cid));
  });
});
