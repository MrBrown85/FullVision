/**
 * The Quick Report's columns (DECISIONS, "Student-facing levels are
 * proficiencies", the Quick Report's columns, 2026-11-12). Colin: "now that
 * students only see the proficincey, the columns don't make a lot of sense."
 * One Report prints them in its Assessments part (GradeReport.listPart),
 * its Category Summary (summaryHtml) and its Course Grade (termHtml).
 *
 * - A Proficiency class: Date, Assessment, Category, Result. Result holds
 *   what the piece was marked in: the proficiency, points as "8 / 10",
 *   Complete or Incomplete, Missing, Excused. The summary is Category,
 *   Assessments, Proficiency; the last line Overall Proficiency.
 * - A Both class: Result and Percent; the summary keeps its Weight.
 * - Every class: a piece with no mark yet has a blank Result (Score in a
 *   Letter class), no dash.
 */
import './setup.js';
import './helpers/page-names.js';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { afterEach, describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));

const G = GradeReport;
const CID = 'cqr';
const ST = { id: 's1', firstName: 'Ada', lastName: 'Lovelace' };

const keep = {};
const stub = (name, fn) => {
  if (!(name in keep)) keep[name] = globalThis[name];
  globalThis[name] = fn;
};
const unstub = () =>
  Object.keys(keep).forEach(k => {
    globalThis[k] = keep[k];
    delete keep[k];
  });

/* One piece of every kind: a level, a late level, points, a late points
   score, Complete, Incomplete, Missing, Excused, and no mark yet. */
function seedEvery(mode) {
  const work = [
    { id: 'a1', title: 'Plate Tectonics', date: '2026-09-10', categoryId: 'c1' },
    { id: 'a2', title: 'Rock Cycle Poster', date: '2026-09-12', categoryId: 'c1' },
    { id: 'a3', title: 'Energy Quiz', date: '2026-09-15', categoryId: 'c2', scoreMode: 'points', maxPoints: 10 },
    { id: 'a4', title: 'Formulas Quiz', date: '2026-09-18', categoryId: 'c2', scoreMode: 'points', maxPoints: 15 },
    { id: 'a5', title: 'Reading Log', date: '2026-09-20', categoryId: 'c1', scoreMode: 'complete' },
    { id: 'a6', title: 'Safety Contract', date: '2026-09-21', categoryId: 'c1', scoreMode: 'complete' },
    { id: 'a7', title: 'Density Lab', date: '2026-09-25', categoryId: 'c1' },
    { id: 'a8', title: 'Field Trip Form', date: '2026-09-28', categoryId: 'c1' },
    { id: 'a9', title: 'Cells Sketch', date: '2026-10-02', categoryId: 'c1' },
  ];
  const cells = {
    a1: { kind: 'level', value: 3.33, level: 3, percentText: '83%', late: false },
    a2: { kind: 'level', value: 2, level: 2, percentText: '63%', late: true },
    a3: { kind: 'points', value: 8, level: 3, late: false },
    a4: { kind: 'points', value: 12, level: 3, late: true },
    a5: { kind: 'complete', mark: 'complete', value: 1, late: false },
    a6: { kind: 'complete', mark: 'incomplete', value: 0, late: false },
    a7: { kind: 'status', status: 'NS', value: 0, level: 0, late: false },
    a8: { kind: 'status', status: 'EXC', late: false },
    a9: { kind: 'none', late: false },
  };
  stub('getAssessments', () => work);
  stub('assessmentInYearToDate', () => true);
  stub('assessmentCellValue', (cid, sid, a) => cells[a.id]);
  stub('getCategories', () => [
    { id: 'c1', name: 'Labs', weight: 40 },
    { id: 'c2', name: 'Quizzes', weight: 60 },
  ]);
  stub('courseGradeMode', () => mode);
  stub('courseToday', () => '2026-10-29');
  stub('ReportBlocks', {
    renderBlockHeader: () => '<div class="gr-letterhead">Letterhead</div>',
    renderContinuedLine: () => '<div class="sheet-name-line">Ada Lovelace (continued)</div>',
    reportContext: () => ({}),
  });
  const word = mode === 'letter' ? null : 'Proficient';
  stub('studentGradeText', () => ({
    text: mode === 'letter' ? 'B 80%' : mode === 'both' ? 'Proficient · B 80%' : 'Proficient',
  }));
  stub('assessmentGroupGrade', () => ({ text: '80%' }));
  stub('studentGroupGradeText', () => (word ? (mode === 'both' ? word + ' · 80%' : word) : 'B 80%'));
  stub('categoryCalcMode', () => 'average');
  stub('fullName', s => s.firstName + ' ' + s.lastName);
}

/* A stage with no DOM: every block 50px tall, every text 7px a character. */
const stubStage = () => ({
  innerHTML: '',
  firstChild: { offsetHeight: 50 },
  querySelectorAll() {
    return [...this.innerHTML.matchAll(/class="gr-measure"[^>]*>([^<]*)</g)].map(m => ({
      offsetWidth: m[1].replace(/&#39;|&amp;/g, 'x').length * 7,
    }));
  },
});

/* What One Report prints from these pieces: the Assessments part, then
   the Category Summary and the Course Grade. */
const sheet = (cid, st, grade, stage) => {
  const o = G.options(grade || {});
  const at = stage || stubStage();
  return G.listPart(cid, st, o, at).html + G.summaryHtml(cid, st, o, at) + G.termHtml(cid, st, {});
};

describe('the Quick Report’s columns', () => {
  afterEach(unstub);

  /* A stage measuring the fixed columns' texts (.gr-fit, in the page's
     font and the print font) at pxPerChar a character, every other text at
     7px a character as stubStage does. */
  const fitStage = pxPerChar => ({
    innerHTML: '',
    firstChild: { offsetHeight: 50 },
    querySelectorAll(sel) {
      const cls = sel === '.gr-fit' ? 'gr-fit' : 'gr-measure';
      const per = cls === 'gr-fit' ? pxPerChar : 7;
      return [...this.innerHTML.matchAll(new RegExp('class="' + cls + '"[^>]*>([^<]*)<', 'g'))].map(m => ({
        offsetWidth: m[1].replace(/&#39;|&amp;/g, 'x').length * per,
      }));
    },
  });
  const templates = (mode, pxPerChar = 7) => {
    seedEvery(mode);
    const html = sheet(CID, ST, {}, fitStage(pxPerChar));
    unstub();
    return [...html.matchAll(/--gr-cols:([^;"]*)/g)].map(m => m[1]).filter((t, i, a) => a.indexOf(t) === i);
  };

  it('measures the print font the sheet prints in (styles.css, @media print)', () => {
    const read = f => readFileSync(resolve(HERE, '..', f), 'utf8');
    const print = read('shared/styles.css').match(/@media print\s*{\s*:root\s*{[^}]*?--font-base:\s*([^;]+);/);
    const fit = read('shared/reports.css').match(/\.gr-print-font\s*{\s*font-family:\s*([^;]+);/);
    expect(print && fit).toBeTruthy();
    expect(fit[1]).toBe(print[1]);
  });
});
