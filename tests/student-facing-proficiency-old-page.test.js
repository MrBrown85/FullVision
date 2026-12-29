/** Tests of the old computer app (teacher/), from tests/student-facing-proficiency.test.js. They go with it. */
import './setup.js';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { surfaces } from './helpers/report-surfaces.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const FILE = resolve(HERE, 'fixtures/student-facing-unchanged.json');
const fingerprint = s => createHash('sha256').update(s).digest('hex').slice(0, 20) + ' ' + s.length;

/* A level as a figure: "3.2", "3.2 / 4", "out of 4". Not a % ("82.5%"),
   not part of a longer number, a date or a time. */
const FIGURE = /\/ ?4\b|out of 4|(?<![\d.:])[0-4]\.\d(?![\d%])/;
const WORD = /Emerging|Developing|Proficient|Extending/;

/* ── 1. The guard ───────────────────────────────────────────────── */

const STUDENT_FACING = [
  'shared/grade-report.ts',
  'teacher/report-feedback.ts',
  'teacher/report-feedback-cards.ts',
  'teacher/rubric-print.ts',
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
  'shared/grade-report.ts levelFigure(': [
    2,
    'the Assessments list in a Letter class: a piece, and a piece’s mark on one competency (By Competency)',
  ],
  'shared/grade-report.ts formatLevelAs(': [2, "always 'percent': a piece's % on one competency, Letter or Both class"],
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
  const files = STUDENT_FACING.map(rel => ({ rel, src: readFileSync(join(ROOT, rel), 'utf-8') }));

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
  const out = surfaces(cid, ['progress', 'quick'], { students: DRAWN });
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

/* Every points and Complete/Incomplete score a student or family reads in
   a Proficiency class: the Assessments list's rows and score cards, the
   Assignment Grades rows, the student page's results, the printed score
   sheet. Each as it is shown. */
function pointsWork(cid, drawn) {
  const points = getAssessments(cid).filter(a => isPointsScored(a));
  const titles = points.map(a => a.title);
  const out = {};
  Object.keys(drawn).forEach(key => {
    const v = drawn[key];
    if (/ › quick › /.test(key)) {
      const q = JSON.parse(v);
      out[key + ' › rows'] = JSON.stringify(
        q.rows.filter(r => titles.indexOf(r.title) >= 0).map(r => [r.title, r.score, r.outOf, r.percent, r.note]),
      );
      out[key + ' › cards'] = JSON.stringify(q.cards.filter(c => /fb-score|fb-complete/.test(c)));
    } else if (/ › progress › grade-table/.test(key)) {
      const rows = v.match(/<div class="report-grades-row">[\s\S]*?<\/div>/g) || [];
      out[key] = JSON.stringify(rows.filter(r => titles.some(t => r.indexOf('>' + t + '<') >= 0)));
    } else if (/^student page › /.test(key)) {
      const view = JSON.parse(v);
      out[key] = JSON.stringify(
        ((view && view.work) || [])
          .filter(p => p.result && (p.result.kind === 'points' || p.result.kind === 'complete'))
          .map(p => [p.title, p.result]),
      );
    }
  });
  DRAWN.forEach(sid => {
    out['score sheets › ' + sid] = JSON.stringify(
      ReportScores.withReportScores('handout', () =>
        points.map(a => {
          const d = RubricPrint.sheetData(cid, a.id, sid);
          return d && d.overall;
        }),
      ),
    );
  });
  return out;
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
    const points = pointsWork(cid, drawn.proficiency);
    const now = {};
    Object.keys(drawn.letter).forEach(k => (now['letter › ' + k] = fingerprint(drawn.letter[k])));
    Object.keys(points).forEach(k => (now['points › ' + k] = fingerprint(points[k])));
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
    ['quick', 'progress › proficiency (row)'].forEach(part => {
      const key = Object.keys(d).find(k => k.indexOf('year › ' + part) === 0);
      expect(d[key], part).toMatch(WORD);
    });
    expect(d['student page › st1']).toMatch(WORD);
    // The page as drawn: My Learning's grade card and Your Work, and each piece's feedback, by the proficiency.
    expect(shownOf(d['student page drawn › st1'])).toMatch(WORD);
    expect(d['student page drawn › st1']).toContain('sp-ml-overall');
    expect(d['student page drawn › st1']).toContain('sp-fb-crits');
    // The Assessments list: a level's Score is its proficiency, Out Of empty.
    const q = JSON.parse(d['year › quick › st1']);
    const levels = q.rows.filter(r => WORD.test(r.score));
    expect(levels.length).toBeGreaterThan(5);
    levels.forEach(r => expect(r.outOf).toBe(''));
    expect(q.categories.every(c => WORD.test(c.grade))).toBe(true);
  });

  it('a Both class keeps its %: the proficiency and the percent', () => {
    const q = JSON.parse(drawn.both['year › quick › st1']);
    expect(q.rows.find(r => WORD.test(r.score)).percent).toMatch(/^\d+%$/);
    expect(q.categories[0].grade).toMatch(/^(Emerging|Developing|Proficient|Extending) · [A-F][+-]? [\d.]+%$/);
  });

  it('a Letter class gives exactly what it gave before', () => {
    const letter = Object.keys(unchanged.was).filter(k => k.indexOf('letter › ') === 0);
    expect(letter.length).toBeGreaterThan(100);
    expect(letter.filter(k => unchanged.now[k] !== unchanged.was[k])).toEqual([]);
  });

  it('a points or Complete/Incomplete score in a Proficiency class is shown exactly as before', () => {
    const points = Object.keys(unchanged.was).filter(k => k.indexOf('points › ') === 0);
    expect(points.length).toBeGreaterThan(40);
    expect(points.filter(k => unchanged.now[k] !== unchanged.was[k])).toEqual([]);
    // And there are such scores: a 7/10 still reads 7 out of 10, with nothing out of 4 beside it.
    const q = JSON.parse(drawn.proficiency['year › quick › st1']);
    const scored = q.rows.filter(r => /^\d+(\.\d+)?$/.test(r.score) && r.outOf !== '');
    expect(scored.length).toBeGreaterThan(3);
    scored.forEach(r => expect(r.outOf).not.toBe('4'));
    expect(q.rows.some(r => r.score === 'Complete')).toBe(true);
  });
});
