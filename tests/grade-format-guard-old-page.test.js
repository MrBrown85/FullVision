/** Tests of the old computer app (teacher/), from tests/grade.test.js. They go with it. */
import { describe, expect, it } from 'vitest';
import {
  codeSources,
  comparisons,
  figuresByHand,
  overCaps,
  roundings,
  sources,
  WORD_LIST,
} from './helpers/grade-format.js';

const TO_FIXED_1 = {
  // A points score's % in a cell's title, through calc.js oneDecimal.
  'teacher/page-gradebook.ts': 1,
};

const PROF_LABELS_USES = {
  'teacher/work-rubric-card.ts': 1, // the rubric card's level column heads (a rubric column)
  'teacher/cm-std-help.ts': 1, // the sample level's scale name (moved from dash-class-manager.js)
  'teacher/cm-pts-model.ts': 1, // the scale's own legend: each band and handle names its proficiency (moved from cm-grading.js)
  'teacher/dash-insights.ts': 7,
  'teacher/dash-observations.ts': 1,
  'teacher/assign-blank-rubric.ts': 4, // the compact rubric editor's column heads (moved from page-assignments.js, which keeps 23 of its 27)
  'teacher/assign-copy-class-view.ts': 1, // Edit My Wording's level labels (moved from page-assignments.js, which keeps 22 of its 23)
  'teacher/assign-card-list.ts': 3, // the card's level names (moved from page-assignments.js, which keeps 19 of its 22)
  'teacher/assign-cards.ts': 1, // the single-point card's level word (moved from page-assignments.js, which keeps 18 of its 19)
  'teacher/assign-dibels.ts': 2, // the benchmark card's level names (moved from page-assignments.js, which keeps 16 of its 18)
  'teacher/assign-levels.ts': 2, // the six-point rubric's level names (moved from page-assignments.js, which keeps 14 of its 16)
  'teacher/assign-rubric-grading.ts': 3, // the rubric rows' level names (moved from page-assignments.js, which keeps 11 of its 14)
  'teacher/assign-grader-queue.ts': 2, // the Work to grade rows' level names (moved from page-assignments.js, which keeps 9 of its 11)
  'teacher/held-score.ts': 1, // the grader's grade words (moved from assign-grader-notes.js, which had it from page-assignments.js)
  'teacher/page-assignments.ts': 8, // + Edit My Wording's level labels (rubric rows), Nov 2; + the compact rubric editor's column heads, cell hints and points labels (rubric starts PR 5)
  'teacher/page-gradebook.ts': 1,
  'teacher/page-student.ts': 2,
  'teacher/report-feedback-cards.ts': 2,
  'teacher/rubric-bank.ts': 2,
  'teacher/student-overrides.ts': 2,
  'teacher/ui.ts': 2,
};

/* The Math.round / floor / ceil calls outside calc.js whose argument looks
   like a level or a % and is not one: 'file kind argument' → why. */
const NOT_A_GRADE = {
  'teacher/class-results.ts round (n / total) * 100': 'a share of students',
  'teacher/grader-audio-group-model.ts round (t.ms / most) * 100': 'the width of a talk-time bar',
  'teacher/cm-questionnaires.ts round (answered / students.length) * 100': 'a share answered',
  'teacher/cm-grading.ts round dw * 100': 'a Decaying Average weight, a setting',
  'teacher/cm-pts-pointer.ts round ((e.clientX - d.rect.left) / d.rect.width) * 100 * (1 / snap)':
    'a Counts As % dragged on its slider',
  'teacher/grading-setup-copy.ts round calc.decayWeight * 100': 'a Decaying Average weight, a setting',
  'teacher/rubric-print.ts round (f - 0.05) * 100': 'a print scale',
  'teacher/rubric-print.ts round out.scale * 100': 'a print scale',
  'teacher/class-results.ts round pct': 'a bar’s width',
  'teacher/class-results.ts round (38 - ((p.pct - lo) / (hi - lo)) * 32) * 10': 'a chart point’s y',
  'teacher/class-results.ts round v.value * 10': 'stacks dots that share a points value',
  'teacher/cm-grading-bars.ts round Number(v) * 10': 'a Counts As % in a preset’s sentence, as the ruler shows it',
  'teacher/cm-grading-bars.ts round Number(v)': 'a category weight being set by a drag, a whole percent',
  'teacher/cm-students.ts round up ? Math.max(8, r.top - 4 - menu.offsetHeight) : r.bottom + 4': 'a menu’s position',
  'teacher/cm-pts-model.ts round v * 10': 'a Counts As % being set, to one decimal',
  'teacher/cm-pts-model.ts round Math.max(0, Math.min(100, v)) * 10': 'a Counts As % being set',
  "teacher/cm-pts-edit.ts round (valueOf(cid, p) + (e.key === 'ArrowRight' ? by : -by)) * 10":
    'a Points to Proficiency start being set',
  'teacher/factor-field.ts round Number(v) * 10': 'an assessment’s Factor',
  'teacher/print-box-bind.ts round Math.max(8, r.right - menu.offsetWidth)': 'a menu’s position',
  'teacher/assign-competency-picker.ts round r.left + r.width / 2 - boxRect.left - 8': 'a pointer’s position',
  'teacher/assign-revisions.ts round (parseLocalDate(r.revise_by) - day) / 86400000': 'days',
  'teacher/page-student.ts round levelBarPercent(cid, r.v)': 'a bar’s width',
  'teacher/report-questionnaire.ts round ((x - r.left - inset) / span) * (HS_STOPS - 1)': 'a slider stop',
  'teacher/report-one-zoom.ts round _st(_view).z * 100': 'the preview’s zoom as a percent',
  'teacher/report-questionnaire.ts round (nx.min - Number(g.pct)) * 10':
    'the gap to the next letter from the shown course %',
};

/* `.toFixed(` per file today, none of them a level or a %. */
const TO_FIXED = {
  'teacher/gradebook-csv.ts': 3, // the CSV's stored levels to two decimals
  'teacher/page-gradebook.ts': 1, // a title through oneDecimal
  'teacher/page-student.ts': 12, // chart coordinates
  'teacher/rubric-bank.ts': 2, // gradient stops
  'teacher/student-evidence.ts': 1, // positions
};

describe('grades are formatted only in calc.ts: the old computer app', () => {
  const files = sources(['teacher']);

  it('has no list of the proficiency words outside PROF_LABELS', () => {
    const hits = files.filter(f => WORD_LIST.test(f.src)).map(f => f.rel);
    expect(hits).toEqual([]);
  });

  it('rounds no more levels by hand than before (.toFixed(1))', () => {
    expect(overCaps(files, '.toFixed(1)', TO_FIXED_1)).toEqual([]);
  });

  it('names no more levels by hand than before (PROF_LABELS[)', () => {
    expect(overCaps(files, 'PROF_LABELS[', PROF_LABELS_USES)).toEqual([]);
  });
});

describe('a level or % is read only through calc.ts: the old computer app', () => {
  const files = codeSources(['teacher']);

  it('rounds no level or % by hand (Math.round, floor, ceil)', () => {
    expect(roundings(files).filter(key => !NOT_A_GRADE[key])).toEqual([]);
  });

  it('lists only roundings that are still there', () => {
    const found = new Set(roundings(files));
    expect(Object.keys(NOT_A_GRADE).filter(key => !found.has(key))).toEqual([]);
  });

  it('compares no level with a line by hand (1.5, 2.5, 3.5)', () => {
    expect(comparisons(files)).toEqual([]);
  });

  it('rounds no more figures by hand than before (.toFixed)', () => {
    expect(overCaps(files, '.toFixed(', TO_FIXED)).toEqual([]);
  });

  it('prints a one-decimal figure only from calc.ts (oneDecimal(…).toFixed(1))', () => {
    expect(figuresByHand(files)).toEqual([]);
  });
});
