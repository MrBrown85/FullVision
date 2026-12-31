/**
 * Grades are worked out and worded only in layer/grades/ (CLAUDE.md rule 3). This
 * guard fails when new code works a grade out on its own:
 * - a list of the proficiency words outside PROF_LABELS;
 * - more `.toFixed(1)` (a level rounded by hand) or `PROF_LABELS[` (a level named by hand; use levelText
 *   for a student's or competency's level, scoreLevelText for one score)
 *   than a file has today.
 * The caps only go down: when a change removes uses, lower its number here.
 * PROF_LABELS[ is still right for a label that names a level, such as a
 * legend, a rubric column or a level button.
 *
 * A level reads as it is printed (DECISIONS, 2026-11-11): 2.47 prints 2.5
 * and is Proficient. So outside layer/grades/ nothing rounds or compares a level
 * or a % itself; it asks layer/grades/words.ts. The second half of this file fails on:
 * - a Math.round, Math.floor or Math.ceil of anything that looks like a
 *   level or a % (its argument names a level, prof, avg, score, pct, …)
 *   that is not on the list below, each with why it is not a grade;
 * - a level compared with 1.5, 2.5 or 3.5 (or x.45) by hand;
 * - more `.toFixed(` than a file has today.
 */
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

const FOLDERS = ['shared', 'teacher-mobile', 's'];
// No figure is made, and no level compared, by hand there either.
const NEW_APP = ['data-api', 'features'];
// s/ loads without constants.js, so s/student.ts keeps its own copy of the words.
const OWN_WORDS = new Set(['s/student.ts']);

const TO_FIXED_1 = {};

const PROF_LABELS_USES = {
  'teacher-mobile/student-detail.ts': 7,
  'teacher-mobile/tab-grade.ts': 4, // the checklist's level names; the level buttons' words are scoreLevelText's (MComponents.levelButtonsHTML)
  'shared/comment-bank-engine.ts': 1,
  'shared/comment-personal.ts': 1,
  // The level word as a line's label ("Developing: …").
  'shared/competency-wording.ts': 1,
  'shared/report-qn-browse-cases.ts': 1,
};

/* The Math.round / floor / ceil calls outside layer/grades/ whose argument looks
   like a level or a % and is not one: 'file kind argument' → why. */
const NOT_A_GRADE = {
  'shared/backup-restore.ts floor v': 'a whole-number check on a restored setting',
  'shared/student-view.ts floor r.page_count': 'how many pages a handout has',
  'shared/constants.ts round n * 100': 'a points score as saved, to two decimals',
  'shared/student-view.ts floor v': 'a count or an index',
  'shared/comment-bank-engine.ts round (nx.min - Number(g.pct)) * 10':
    'the gap to the next letter from the shown course %',
  'shared/comment-personal.ts floor Number(v[k])': 'a count',
  'teacher-mobile/grade-list-rows.ts round (gradedCount / total) * 100': 'a share graded',
  's/page-view.ts round Number(level)': 'a level the student view gives, already whole (layer/grades/)',
  's/work-marks.ts round v * 10000': 'a share',
  's/rubric-whole.ts round Number(level)': 'a level the student view gives, already whole (layer/grades/)',
  's/fb-rubric.ts round Number(level)': 'a level the student view gives, already whole (layer/grades/)',
  's/student-data.ts floor v': 'a whole-number check',
};

/* `.toFixed(` per file today, none of them a level or a %. */
const TO_FIXED = {};

describe('grades are formatted only in layer/grades/', () => {
  const files = sources(FOLDERS);

  it('has no list of the proficiency words outside PROF_LABELS', () => {
    const hits = files
      .filter(f => !OWN_WORDS.has(f.rel))
      .filter(f => WORD_LIST.test(f.src))
      .map(f => f.rel);
    expect(hits).toEqual([]);
  });

  it('rounds no more levels by hand than before (.toFixed(1))', () => {
    expect(overCaps([...files, ...sources(NEW_APP)], '.toFixed(1)', TO_FIXED_1)).toEqual([]);
  });

  it('names no more levels by hand than before (PROF_LABELS[)', () => {
    expect(overCaps(files, 'PROF_LABELS[', PROF_LABELS_USES)).toEqual([]);
  });
});

describe('a level or % is read only in layer/grades/', () => {
  const files = codeSources(FOLDERS);
  const every = [...files, ...codeSources(NEW_APP)];

  it('rounds no level or % by hand (Math.round, floor, ceil)', () => {
    expect(roundings(files).filter(key => !NOT_A_GRADE[key])).toEqual([]);
  });

  it('lists only roundings that are still there', () => {
    const found = new Set(roundings(files));
    expect(Object.keys(NOT_A_GRADE).filter(key => !found.has(key))).toEqual([]);
  });

  it('compares no level with a line by hand (1.5, 2.5, 3.5)', () => {
    expect(comparisons(every)).toEqual([]);
  });

  it('rounds no more figures by hand than before (.toFixed)', () => {
    expect(overCaps(every, '.toFixed(', TO_FIXED)).toEqual([]);
  });

  it('prints a one-decimal figure only in layer/grades/ (oneDecimal(…).toFixed(1))', () => {
    expect(figuresByHand(every)).toEqual([]);
  });

  it('catches the old ways of reading a level', () => {
    const fake = [
      { rel: 'x.js', src: 'var r = Math.round(sp);' },
      { rel: 'x.js', src: 'var w = PROF_LABELS[Math.max(1, Math.min(4, Math.round(avg)))];' },
      { rel: 'x.js', src: "return Math.round(stats.pct) + '%';" },
      { rel: 'x.js', src: 'var t = Math.round(levelToPercent(cid, overall) * 10) / 10;' },
      { rel: 'x.js', src: 'if (!(Math.round(c.level) >= 3)) return;' },
    ];
    expect(roundings(fake)).toHaveLength(5);
    const fine = 'var r = roundLevel(sp); var t = Math.round(printedLevel(v) * 10); var x = Math.round(left);';
    expect(roundings([{ rel: 'x.js', src: fine }])).toEqual([]);
  });
});
