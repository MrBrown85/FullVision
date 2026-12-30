/**
 * @vitest-environment node
 *
 * One place works out a grade: layer/grades/ (docs/decisions/2026-12-30-one-place-for-grade-math.md). What live files still
 * work out or take elsewhere is listed in one-grade-place.json, and the list only gets shorter. When this fails, use
 * layer/grades/. scripts/one-grade-place/ finds it, and sums.mjs says what it can't see.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { placeProblems, readList, updated, whatIsLeft } from '../scripts/one-grade-place/place.mjs';

const said = edits => placeProblems(whatIsLeft(undefined, edits), readList()).join('\n');
/** A live file with a line more at its end. */
const withLine = (file, line) => ({ [file]: `${readFileSync(file, 'utf8')}\n${line}\n` });
/** …and one at its start, for an import. */
const withImport = (file, line) => ({ [file]: `${line}\n${readFileSync(file, 'utf8')}` });

describe('grade math is in one place', () => {
  // Every live file is read and parsed once, about 2,400: three seconds on a quiet Mac, many times that on a busy one.
  beforeAll(() => void whatIsLeft(), 120_000);

  it('nothing outside layer/grades/ works out a grade but what is listed, and all that is listed is still there', () => {
    expect(said({})).toBe('');
  });

  it.each([
    [
      'a new import of calc.ts',
      withImport('door/glance.ts', "import { getOverallProficiency } from '../shared/calc.ts';"),
      'door/glance.ts takes getOverallProficiency from shared/calc.ts',
    ],
    [
      'one more name in a file that is listed',
      withImport('door/categoryShare.ts', "import { formatLevel } from '../shared/calc.ts';"),
      'door/categoryShare.ts takes formatLevel from shared/calc.ts',
    ],
    [
      'one more name off the window',
      withLine('s/assignments.ts', 'export const word = () => window.getOverallProficiency("c", "s");'),
      's/assignments.ts takes getOverallProficiency from shared/calc.ts',
    ],
    [
      'a name passed on by another file',
      {
        ...withLine('door/categoryShare.ts', 'export { formatShare };'),
        ...withImport(
          'features/dashboard/model/grid.ts',
          "import { formatShare } from '../../../door/categoryShare.ts';",
        ),
      },
      'features/dashboard/model/grid.ts takes formatShare from shared/calc.ts',
    ],
    [
      'a new file, once something live asks for it',
      {
        ...withImport('door/glance.ts', "import './ownMath.ts';"),
        'door/ownMath.ts': "import { formatLevel } from '../shared/calc.ts';\nexport const own = formatLevel;\n",
      },
      'door/ownMath.ts takes formatLevel from shared/calc.ts',
    ],
    [
      'a percent of its own in door/',
      withLine(
        'door/glance.ts',
        'export const percentOn = (earned: { points: number }, total: number) => Math.round((earned.points / total) * 100);',
      ),
      'door/glance.ts works out a grade itself: earned.points / total',
    ],
    [
      'a mean of levels in features/',
      withLine(
        'features/dashboard/model/grid.ts',
        'export const classLevel = (levels: number[]) => levels.reduce((all, one) => all + one, 0) / levels.length;',
      ),
      'features/dashboard/model/grid.ts works out a grade itself: levels.reduce',
    ],
    [
      'a mean by way of the calculator',
      withImport('door/glance.ts', "import { mean } from '../layer/grades/numbers.ts';"),
      'door/glance.ts takes mean out of the calculator',
    ],
    [
      "a rubric row's worth in place of the level given on it",
      withImport('door/glance.ts', "import { levelOnRow } from './studentRubrics.ts';"),
      'door/glance.ts takes levelOnRow out of the calculator',
    ],
    [
      "a letter's cut-off on the student page",
      withLine('s/assignments.ts', "export const letter = (n: number) => { if (n >= 86) return 'A'; return 'B'; };"),
      's/assignments.ts works out a grade itself: n >= 86',
    ],
    [
      'a table of cut-offs in the edge function',
      withLine(
        'supabase/functions/student-submit/results.ts',
        "export const letters = { A: 86, B: 73, 'C+': 67, C: 60, 'C-': 50 };",
      ),
      'supabase/functions/student-submit/results.ts works out a grade itself: { A: 86',
    ],
    [
      'a level rounded',
      withLine(
        'teacher-mobile/level-sheet.ts',
        'export const shown = (row: { level: number }) => row.level.toFixed(1);',
      ),
      'teacher-mobile/level-sheet.ts works out a grade itself: row.level.toFixed(1)',
    ],
    [
      'an average in the database',
      withLine('database/functions/student-page.sql', 'select avg(level) from fv.marks;'),
      'database/functions/student-page.sql works out a grade itself: select avg(level)',
    ],
    [
      'a percent in an iPhone app',
      withLine('ios/StudentApp/Server/SessionStore.swift', 'let percent = (result.points / result.total) * 100'),
      'ios/StudentApp/Server/SessionStore.swift works out a grade itself: let percent',
    ],
  ])('catches %s', (_, edits, words) => {
    expect(said(edits)).toContain(words);
  });

  it.each([
    ['how many are graded', 'export const done = (count: number, total: number) => Math.round((count / total) * 100);'],
    ['points to two decimals', 'export const tidy = (points: number) => Math.round(points * 100) / 100;'],
    ['a place in a photo', 'export const at = (point: { x: number }, width: number) => point.x / width;'],
    [
      'how loud a sound is',
      'export const middle = (waves: number[]) => waves.reduce((all, one) => all + one, 0) / waves.length;',
    ],
    ['whether a step is on the scale', 'export const isStep = (level: number) => level >= 1 && level <= 4;'],
    [
      'a sum that says it is not one',
      '// Not a grade: how far down the page.\nexport const down = (score: number, all: number) => score / all;',
    ],
  ])('lets %s through', (_, line) => {
    expect(said(withLine('door/glance.ts', line))).toBe('');
  });

  it('a line on the list that is no longer true fails, and the list is written again only when it is no longer', () => {
    const { left } = whatIsLeft();
    const list = { ...readList(), 'door/gone.ts': { sums: ['points / total'] } };
    expect(placeProblems({ left, idle: [] }, list).join('\n')).toContain('door/gone.ts (sums): points / total');
    expect(updated(list, left)).toEqual(left);
    expect(updated(left, list)).toBeNull();
  });

  it('a "Not a grade" note with no sum beside it fails', () => {
    expect(said(withLine('door/glance.ts', '// Not a grade: nothing is worked out here.'))).toContain(
      'Take the note out',
    );
  });
});
