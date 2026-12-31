/**
 * Students and families read proficiencies, not scores out of 4 (DECISIONS,
 * "Student-facing levels are proficiencies", 2026-11-12). Colin: "students
 * receive proficiencies. all student-facing scores need to be a
 * proficiency", and "they only see the proficiency, because teachers may
 * override it."
 *
 * 1. The guard. Every file that draws something a student or family reads
 *    (STUDENT_FACING) may build a level as a figure ("3.2", "3.2 / 4") only
 *    where a Letter class still prints one, and those places are counted
 *    here with why. A new `levelFigure(`, `' / 4'`, `out of 4`,
 *    `formatLevel(`, `formatLevelAs(`, `studentGradeSummary(`,
 *    `levelChange(`, `levelChangeAs(` or `levelBarPercent(` in one of these
 *    files fails, and says to use calc.js's student helpers
 *    (studentLevelText, studentMarkText, studentGradeText,
 *    studentGroupGradeText, studentLevelChange, studentLevelBarPercent)
 *    instead. Teacher files are not checked: they keep their figures. The
 *    caps only go down.
 * 2. The output. Demo Mode's Science 8 is drawn as a Proficiency, a Both and
 *    a Letter class, every student-facing surface (every Progress Reports
 *    block and the student page): no figure for a level in a Proficiency
 *    or Both class, the proficiency words there, and a Letter class's output
 *    and every points or Complete/Incomplete score exactly what main gave
 *    before this change (tests/fixtures/student-facing-unchanged.json,
 *    written by this file in a checkout of the commit before it:
 *    UPDATE_STUDENT_FACING=1 npx vitest run tests/student-facing-proficiency.test.js).
 * 3. Overrides. A student whose competency the teacher set by hand reads the
 *    teacher's level on a Progress Report and the student page, and nothing there shows the calculated figure.
 */
import './setup.js';
import { createHash } from 'crypto';
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { surfaces } from './helpers/report-surfaces.js';
import { keptSource } from './helpers/kept-source.js';
import { seedClass, clearClass } from './helpers/pin-save-paths.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const FILE = resolve(HERE, 'fixtures/student-facing-unchanged.json');
const UPDATE = process.env.UPDATE_STUDENT_FACING === '1';
const fingerprint = s => createHash('sha256').update(s).digest('hex').slice(0, 20) + ' ' + s.length;

/* A level as a figure: "3.2", "3.2 / 4", "out of 4". Not a % ("82.5%"),
   not part of a longer number, a date or a time. */
const FIGURE = /\/ ?4\b|out of 4|(?<![\d.:])[0-4]\.\d(?![\d%])/;
const WORD = /Emerging|Developing|Proficient|Extending/;

/* ── 1. The guard ───────────────────────────────────────────────── */

const STUDENT_FACING = [
  'shared/report-blocks.ts',
  'shared/report-legend.ts',
  'shared/report-student-page.ts',
  'shared/grade-report.ts',
  'shared/student-view.ts',
  'shared/student-view-today.ts',
  // The new app's report cards, their feedback, and the rubric handout.
  ...readdirSync(join(ROOT, 'data-api'))
    .filter(f => /^(report.*|rubricSheets)\.ts$/.test(f))
    .map(f => 'data-api/' + f),
  ...['report', 'print-reports', 'rubric-print']
    .flatMap(name => readdirSync(join(ROOT, 'features', name), { recursive: true }).map(f => `features/${name}/${f}`))
    .filter(f => /\.tsx?$/.test(f) && !f.includes('/tests/')),
  ...readdirSync(join(ROOT, 's'))
    .filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'))
    .map(f => 's/' + f),
];

const FIGURE_CALLS = [
  "' / 4'",
  'out of 4',
  'levelFigure(',
  'formatLevel(',
  'formatLevelAs(',
  'studentGradeSummary(',
  'levelChange(',
  'levelChangeAs(',
  'levelBarPercent(',
];

/* 'file needle' → how many there are today, and why each is not a level a
   student in a Proficiency or Both class reads as a figure. */
const ALLOWED = {
  "shared/report-blocks.ts ' / 4'": [2, 'Assignment Grades in a Letter class (_rowMarks), as before'],
  'shared/report-blocks.ts levelFigure(': [2, 'the same two Letter-class marks'],
  'shared/report-blocks.ts formatLevel(': [
    4,
    'a Letter class only (_levelHtml, the override note, the Proficiency block), or the % of a Both class (_levelHtml)',
  ],
  'shared/report-legend.ts formatLevel(': [1, 'the legend in a Letter class only: the % each level counts as'],
  'shared/report-blocks.ts formatLevelAs(': [4, "always 'percent': a piece's % in a Letter or Both class"],
  'shared/student-view-today.ts formatLevel(': [2, 'My Learning in a Letter class: the %'],
  'shared/student-view-today.ts studentGradeSummary(': [1, 'the level and whether there is any grade, not its text'],
  'data-api/reportCard.ts levelFigure(': [1, 'a piece’s mark in a Letter class only (markOf)'],
  'data-api/reportStandings.ts levelFigure(': [1, 'a piece’s mark on one competency in a Letter class only'],
  'data-api/reportStandings.ts formatLevelAs(': [1, "always 'percent', in a Letter or Both class"],
};

/* Comments blanked, so a comment can name what it must not call. */
function code(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"\\])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
}

function figureCalls(files) {
  const out = {};
  files.forEach(({ rel, src }) => {
    FIGURE_CALLS.forEach(needle => {
      const n = code(src).split(needle).length - 1;
      if (n) out[rel + ' ' + needle] = n;
    });
  });
  return out;
}

describe('the guard: student-facing files build no level as a figure', () => {
  const files = STUDENT_FACING.map(rel => ({ rel, src: keptSource(readFileSync(join(ROOT, rel), 'utf-8')) }));

  it('has no more figure calls than the Letter-class ones listed', () => {
    const found = figureCalls(files);
    const over = Object.keys(found)
      .filter(key => found[key] > (ALLOWED[key] ? ALLOWED[key][0] : 0))
      .map(
        key =>
          key +
          ': ' +
          found[key] +
          ' (a student reads a proficiency: use studentLevelText, studentMarkText, studentGradeText, studentGroupGradeText, studentLevelChange or studentLevelBarPercent from shared/calc.ts)',
      );
    expect(over).toEqual([]);
  });

  it('lists only what is still there (the caps only go down)', () => {
    const found = figureCalls(files);
    const stale = Object.keys(ALLOWED).filter(key => (found[key] || 0) < ALLOWED[key][0]);
    expect(stale).toEqual([]);
  });

  it('catches a figure built the old way', () => {
    const slips = [
      { rel: 'x.js', src: "return levelFigure(v) + ' / 4';" },
      { rel: 'x.js', src: "var t = 'BC Proficiency Scale, out of 4';" },
      { rel: 'x.js', src: 'row.score = formatLevel(cid, cv.value);' },
      { rel: 'x.js', src: 'var g = studentGradeSummary(cid, sid).text;' },
    ];
    expect(Object.keys(figureCalls(slips))).toHaveLength(5);
    const fine = [
      { rel: 'x.js', src: '/* never levelFigure(v) here */ var t = studentLevelText(cid, v); // not formatLevel(' },
    ];
    expect(figureCalls(fine)).toEqual({});
  });
});

/* ── 2. The output, in Demo Mode's class ─────────────────────────── */

/* What a page shows of some HTML: its text, and what is read out
   (aria-label, title, alt). */
function shownOf(html) {
  const said = [];
  String(html).replace(/(?:aria-label|title|alt)="([^"]*)"/g, (m, v) => said.push(v));
  return (
    String(html)
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&') +
    ' ' +
    said.join(' ')
  );
}

/* Every string in a value (the JSON a surface gives), as shown. Numbers are
   data, not text: they are left out. */
function stringsOf(value, out) {
  out = out || [];
  if (typeof value === 'string') out.push(shownOf(value));
  else if (Array.isArray(value)) value.forEach(v => stringsOf(v, out));
  else if (value && typeof value === 'object') Object.keys(value).forEach(k => stringsOf(value[k], out));
  return out;
}

const DRAWN = ['st1', 'st2', 'st3', 'st4', 'st5', 'st6'];

/* The view in the shape it had when the fixture was written: the student
   page's redesign (Colin, 2026-11-14) added the class's `today` and took
   out `reports` (phone reports left the student page), neither of them a
   grade. Put back as they were, the fingerprints still compare every word
   and figure a student reads. What the Levels Mean came off the student page
   (2026-12-04) and its four level names with it, also not a grade: put back
   as they were too. The course's empty teacherName (Bulletins, 2026-12-05) is left out the same way. */
function asBefore(view) {
  if (!view) return null;
  const out = {};
  Object.keys(view).forEach(k => {
    if (k === 'today') return;
    // The teacher's name for Bulletins (Dec 5 2026): a name, not a grade; Preview sends none.
    if (k === 'course' && view.course.teacherName === '') {
      out.course = Object.assign({}, view.course);
      delete out.course.teacherName;
      return;
    }
    if (k === 'questionnaires' && !('levels' in view))
      out.levels = [1, 2, 3, 4].map(l => ({ level: l, name: scoreLevelText(l, 0) }));
    out[k] = view[k];
    if (k === 'questionnaires') out.reports = [];
  });
  // A piece's `pages` (Nov 18), how many pages See Your Work can show: a count of pages, not a grade. Its
  // `feedbackOnly` (Dec 3, docs/decisions/2026-12-03-comment-only-feedback.md) when false: nothing changed for it.
  return JSON.parse(
    JSON.stringify(out, (key, v) => {
      if (!v || typeof v !== 'object' || Array.isArray(v) || !('marks' in v) || typeof v.pages !== 'number') return v;
      const piece = Object.assign({}, v);
      delete piece.pages;
      if (piece.feedbackOnly === false) delete piece.feedbackOnly;
      return piece;
    }),
  );
}

/* The student-facing surfaces of the class as it is graded now. */
function draw(cid) {
  clearProfCache();
  const out = surfaces(cid, ['progress'], { students: DRAWN });
  DRAWN.forEach(sid => {
    const v = StudentView.fromCache(cid, sid, { learning: true });
    out['student page › ' + sid] = JSON.stringify(asBefore(v.view));
    out['student page drawn › ' + sid] = pageScreens(v.view);
  });
  return out;
}

/* The student page as the student sees it (s/page-view.ts): Assignments'
   two segments, My Learning with its grade and Your Work, and Your
   Feedback and The Whole Rubric on every returned piece. */
function pageScreens(view) {
  if (!view) return '';
  const uis = [
    { tab: 'assignments', segment: 'outstanding' },
    { tab: 'assignments', segment: 'upcoming' },
    { tab: 'learning' },
  ];
  view.work.forEach(p => {
    if (p.kind !== 'back') return;
    uis.push({ tab: 'learning', feedback: p.id });
    if (p.rubric) uis.push({ tab: 'learning', feedback: p.id, whole: true });
  });
  return uis.map(ui => StudentPageView.html(view, ui)).join('\n');
}

/* Every points and Complete/Incomplete score a student reads on their page
   in a Proficiency class, as it is shown. */
function pointsWork(drawn) {
  const pages = Object.keys(drawn).filter(key => /^student page › /.test(key));
  return Object.fromEntries(
    pages.map(key => {
      const { work = [] } = JSON.parse(drawn[key]) || {};
      const scored = work.filter(p => p.result && (p.result.kind === 'points' || p.result.kind === 'complete'));
      return [key, JSON.stringify(scored.map(p => [p.title, p.result]))];
    }),
  );
}

describe('every student-facing surface of the Demo class', { timeout: 120000 }, () => {
  const drawn = {};
  let unchanged;
  let wasDemo;
  let cid;

  beforeAll(async () => {
    wasDemo = window.isDemoMode;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    cid = loadDemoClass();
    setStudentPageSwitch(cid, true);
    for (const system of ['proficiency', 'both', 'letter']) {
      // report-blocks.js keeps the last report's levels until the task ends; a class changes style between tasks.
      await new Promise(r => setTimeout(r, 0));
      COURSES[cid].gradingSystem = system;
      drawn[system] = draw(cid);
    }
    COURSES[cid].gradingSystem = 'proficiency';
    const points = pointsWork(drawn.proficiency);
    const now = {};
    Object.keys(drawn.letter).forEach(k => (now['letter › ' + k] = fingerprint(drawn.letter[k])));
    Object.keys(points).forEach(k => (now['points › ' + k] = fingerprint(points[k])));
    if (UPDATE) writeFileSync(FILE, JSON.stringify({ frozenAt: FROZEN_AT, parts: now }, null, 2) + '\n');
    unchanged = { now, was: JSON.parse(readFileSync(FILE, 'utf-8')).parts };
  }, 120000);

  afterAll(() => {
    vi.useRealTimers();
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });

  it.each(['proficiency', 'both'])('a %s class shows no level as a figure, anywhere', system => {
    const hits = [];
    Object.keys(drawn[system]).forEach(key => {
      const v = drawn[system][key];
      const texts = /^[[{]/.test(v) ? stringsOf(JSON.parse(v)) : [shownOf(v)];
      texts.forEach(t => {
        const m = t.match(FIGURE);
        if (m) hits.push(key + ': …' + t.slice(Math.max(0, m.index - 40), m.index + 12).replace(/\s+/g, ' '));
      });
    });
    expect(hits.slice(0, 10)).toEqual([]);
  });

  it.each(['proficiency', 'both'])('a %s class names the proficiency on every surface', system => {
    const d = drawn[system];
    expect(d['year › progress › proficiency (row)']).toMatch(WORD);
    expect(d['student page › st1']).toMatch(WORD);
    // The page as drawn: My Learning's grade card and Your Work, and each piece's feedback, by the proficiency.
    expect(shownOf(d['student page drawn › st1'])).toMatch(WORD);
    expect(d['student page drawn › st1']).toContain('sp-ml-overall');
    expect(d['student page drawn › st1']).toContain('sp-fb-crits');
  });

  it('a Letter class gives exactly what it gave before', () => {
    const letter = Object.keys(unchanged.was).filter(k => k.indexOf('letter › ') === 0 && !/ › quick › /.test(k));
    expect(letter.length).toBeGreaterThan(100);
    expect(letter.filter(k => unchanged.now[k] !== unchanged.was[k])).toEqual([]);
  });

  it('a points or Complete/Incomplete score in a Proficiency class is shown exactly as before', () => {
    const points = Object.keys(unchanged.was).filter(k => k.indexOf('points › student page › ') === 0);
    expect(points).toHaveLength(DRAWN.length);
    expect(points.filter(k => unchanged.now[k] !== unchanged.was[k])).toEqual([]);
    // And there are such scores: a 7/10 still reads as points, never out of 4.
    const results = JSON.parse(drawn.proficiency['student page › st1']).work.flatMap(p => p.result ?? []);
    expect(results.filter(r => r.kind === 'points').length).toBeGreaterThan(3);
    expect(results.some(r => r.kind === 'complete')).toBe(true);
  });
});

/* ── 3. A level the teacher set by hand ──────────────────────────── */

describe('a competency the teacher set by hand', () => {
  const CID = 'sf-override';
  const ME = 'sf-priya';
  const piece = (id, date) => ({
    id,
    title: 'Piece ' + id,
    date,
    dueDate: date,
    type: 'summative',
    weight: 1,
    tagIds: ['t-ev'],
  });

  /* One student, one competency at 2 on three pieces (Developing), set by
     hand to Extending. */
  function seed(system) {
    localStorage.clear();
    clearClass(CID);
    const assessments = ['p0', 'p1', 'p2'].map((id, i) => piece(id, '2026-10-1' + i));
    const cells = { [ME]: {} };
    assessments.forEach(a => {
      cells[ME][a.id] = {
        score: { value: null, modifier: 0, comment: null, status: null },
        tag_scores: [{ tag_id: 't-ev', value: 2, modifier: 0, comment: null }],
        rubric_scores: [],
      };
    });
    seedClass(CID, {
      students: [{ id: ME, firstName: 'Priya', lastName: 'Shah' }],
      assessments,
      scores: _gradebookCellsToScoreCache(CID, assessments, cells).scores,
      learningMaps: {
        subjects: [{ id: 'subj', name: 'Course' }],
        competencyGroups: [],
        sections: [{ id: 'ev', name: 'Evidence', subject: 'subj', tags: [{ id: 't-ev', label: 'Evidence' }] }],
      },
      categories: [],
      courseConfigs: { student_page_enabled: true, show_my_learning: true },
    });
    COURSES[CID] = { id: CID, name: 'Course', block: 'A', gradingSystem: system, gradeLevel: '8' };
    saveOverrides(CID, { [ME]: { ev: { level: 4, reason: 'Seen in class', date: '2026-10-01', calculated: 2 } } });
    clearProfCache();
  }

  afterAll(() => {
    clearClass(CID);
    delete COURSES[CID];
    localStorage.clear();
  });

  it.each(['proficiency', 'both'])('reads the teacher’s level everywhere a student looks, in a %s class', system => {
    seed(system);
    const st = getStudents(CID)[0];
    const ctx = { termId: 'term-1', termLabel: 'Report 1' };
    expect(getSectionProficiencyRaw(CID, ME, 'ev')).toBe(2);
    expect(getSectionProficiency(CID, ME, 'ev')).toBe(4);
    // The Course Grade line, a Progress Report and the student page.
    // The Course Grade line and the Assignment Grades block print this (calc.js studentGradeText).
    const course = studentGradeText(CID, ME, 'term-1').text;
    expect(course).toMatch(/^Extending/);
    const prog = ['proficiency', 'section-outcomes', 'section-chart', 'progress', 'grade-table', 'competency-table']
      .map(id => shownOf(ReportBlocks.renderReportBlock(id, CID, st, ctx, { rows: 'each' })))
      .join(' ');
    const view = StudentView.fromCache(CID, ME, { learning: true }).view;
    const skill = view.learning.groups[0].skills[0];
    expect(skill.text).toBe('Extending');
    expect(view.learning.overall.word).toBe('Extending');
    expect(prog).toMatch(/Evidence\s+Extending/);
    // Nothing shows the calculated level beside it: no figure, no "calculated", no Developing for Evidence.
    const all = [prog, JSON.stringify(view.learning), course].join(' ');
    expect(all).not.toMatch(FIGURE);
    expect(all).not.toContain('calculated');
    expect(shownOf(ReportBlocks.renderReportBlock('section-outcomes', CID, st, ctx, {}))).not.toContain('Developing');
    expect(shownOf(ReportBlocks.renderReportBlock('section-chart', CID, st, ctx, {}))).not.toContain('Developing');
  });
});
