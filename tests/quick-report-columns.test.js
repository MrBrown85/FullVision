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

const keep = {};
const unstub = () =>
  Object.keys(keep).forEach(k => {
    globalThis[k] = keep[k];
    delete keep[k];
  });

describe('the Quick Report’s columns', () => {
  afterEach(unstub);

  it('measures the print font the sheet prints in (styles.css, @media print)', () => {
    const read = f => readFileSync(resolve(HERE, '..', f), 'utf8');
    const print = read('shared/styles.css').match(/@media print\s*{\s*:root\s*{[^}]*?--font-base:\s*([^;]+);/);
    const fit = read('shared/reports.css').match(/\.gr-print-font\s*{\s*font-family:\s*([^;]+);/);
    expect(print && fit).toBeTruthy();
    expect(fit[1]).toBe(print[1]);
  });
});
