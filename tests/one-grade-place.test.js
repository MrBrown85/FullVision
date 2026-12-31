/**
 * @vitest-environment node
 *
 * One place works out a grade: layer/grades/ (docs/decisions/2026-12-30-one-place-for-grade-math.md). What live files still
 * work out or take elsewhere is listed in one-grade-place.json, and the list only gets shorter. When this fails, use
 * layer/grades/. scripts/one-grade-place/ finds it, and sums.mjs says what it can't see.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { liveFiles } from '../scripts/one-grade-place/live.mjs';
import { grown, placeProblems, readList, whatIsLeft } from '../scripts/one-grade-place/place.mjs';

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

  // It stays for the Mac app and the tests that hold the new math to it. The old data layer, which is still live to send
  // what waited on a device, asks it nothing (data-api/layerGrades.ts).
  it('has none of shared/calc.ts in what is live, by any way in', () => {
    expect([...liveFiles().keys()]).not.toContain('shared/calc.ts');
    expect(Object.values(readList()).filter(({ calc }) => calc)).toEqual([]);
  });

  it.each([
    [
      'a new import of calc.ts',
      withImport('data-api/glance.ts', "import { getOverallProficiency } from '../shared/calc.ts';"),
      'data-api/glance.ts takes getOverallProficiency from shared/calc.ts',
    ],
    [
      'one more name in a file that is listed',
      withImport('data-api/ledger.ts', "import { formatLevel } from '../shared/calc.ts';"),
      'data-api/ledger.ts takes formatLevel from shared/calc.ts',
    ],
    [
      'one more name off the window',
      withLine('s/assignments.ts', 'export const word = () => window.getOverallProficiency("c", "s");'),
      's/assignments.ts takes getOverallProficiency from shared/calc.ts',
    ],
    [
      'a name passed on by another file',
      {
        ...withLine('data-api/categoryShare.ts', "export { formatShare } from '../shared/calc.ts';"),
        ...withImport(
          'features/dashboard/model/grid.ts',
          "import { formatShare } from '../../../data-api/categoryShare.ts';",
        ),
      },
      'features/dashboard/model/grid.ts takes formatShare from shared/calc.ts',
    ],
    [
      'a new file, once something live asks for it',
      {
        ...withImport('data-api/glance.ts', "import './ownMath.ts';"),
        'data-api/ownMath.ts': "import { formatLevel } from '../shared/calc.ts';\nexport const own = formatLevel;\n",
      },
      'data-api/ownMath.ts takes formatLevel from shared/calc.ts',
    ],
    [
      'a percent of its own in data-api/',
      withLine(
        'data-api/glance.ts',
        'export const percentOn = (earned: { points: number }, total: number) => Math.round((earned.points / total) * 100);',
      ),
      'data-api/glance.ts works out a grade itself: earned.points / total',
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
      withImport('data-api/glance.ts', "import { mean } from '../layer/grades/numbers.ts';"),
      'data-api/glance.ts takes mean out of the calculator',
    ],
    [
      "a rubric row's worth in place of the level given on it",
      withImport('data-api/glance.ts', "import { levelOnRow } from './studentRubrics.ts';"),
      'data-api/glance.ts takes levelOnRow out of the calculator',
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
    // The ways past it that its review found (Dec 30).
    ...["'../shared/calc'", "'../shared/calc.js'"].map(from => [
      `calc.ts asked for as ${from}`,
      withImport('data-api/glance.ts', `import { getOverallProficiency } from ${from};`),
      'data-api/glance.ts takes getOverallProficiency from shared/calc.ts',
    ]),
    [
      'calc.ts fetched by a path in backticks',
      withLine('data-api/glance.ts', 'export const later = () => import(`../shared/calc.ts`);'),
      'data-api/glance.ts takes (everything) from shared/calc.ts',
    ],
    [
      'an import by a path that is worked out',
      withLine('data-api/glance.ts', "const at = '../shared/calc.ts';\nexport const later = () => import(at);"),
      "data-api/glance.ts import(at): this import can't be followed",
    ],
    [
      'an import of a file that is not there',
      withImport('data-api/glance.ts', "import './noSuchFile.ts';"),
      "data-api/glance.ts ./noSuchFile.ts: this import can't be followed",
    ],
    [
      'a new file asked for without its ending',
      {
        ...withImport('data-api/glance.ts', "import '../sums/own';"),
        'sums/own.ts': 'export const own = (points: number, total: number) => points / total;',
      },
      'sums/own.ts works out a grade itself: points / total',
    ],
    ...['(window as any).getOverallProficiency("c", "s")', "window['getOverallProficiency']('c', 's')"].map(asked => [
      `the window asked as ${asked}`,
      withLine('teacher-mobile/level-sheet.ts', `export const own = () => ${asked};`),
      'teacher-mobile/level-sheet.ts takes getOverallProficiency from shared/calc.ts',
    ]),
    [
      'a name taken out of the window',
      withLine(
        'teacher-mobile/level-sheet.ts',
        'const { getOverallProficiency: own } = window as any;\nexport { own };',
      ),
      'teacher-mobile/level-sheet.ts takes getOverallProficiency from shared/calc.ts',
    ],
    ...[
      ['earned over possible', '(each: { earned: number; possible: number }) => each.earned / each.possible'],
      ['an overall over 4', '(grades: { overall: (of: string) => number }) => grades.overall("s") / 4'],
      ["a cell's level over 4", '(cell: { value: number }) => (cell.value / 4) * 100'],
      ['a percentage cut off', '(percentage: number) => percentage >= 86'],
      ['levels added in a loop', '(levels: number[], all: number) => all / levels.length'],
    ].map(([name, sum]) => [
      name,
      withLine('data-api/glance.ts', `export const own = ${sum};`),
      'data-api/glance.ts works out a grade itself',
    ]),
    [
      "a letter's cut-off in the database",
      withLine('database/functions/student-page.sql', "select case when pct >= 86 then 'A' end;"),
      'database/functions/student-page.sql works out a grade itself',
    ],
    [
      'an average in a table’s file',
      withLine('database/tables/110-mark-part.sql', 'create view fv.own as select avg(level) from fv.mark_part;'),
      'database/tables/110-mark-part.sql works out a grade itself',
    ],
    [
      "a letter's cut-off in an iPhone app",
      withLine('ios/StudentApp/Server/SessionStore.swift', 'let letter = percent >= 86 ? "A" : "B"'),
      'ios/StudentApp/Server/SessionStore.swift works out a grade itself',
    ],
    [
      'a second sum under one note',
      withLine(
        'data-api/glance.ts',
        '// Not a grade: how wide the bars are.\nexport const own = (points: number, level: number, all: number) => [points / all, level / 4];',
      ),
      'data-api/glance.ts works out a grade itself: level / 4',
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
    expect(said(withLine('data-api/glance.ts', line))).toBe('');
  });

  it.each([
    ['ios/StudentApp/Server/SessionStore.swift', 'let bar = level / loudest // Not a grade: how loud the sound is.'],
    ['database/functions/student-page.sql', '-- Not a grade: where a line goes.\nselect points / width from x;'],
  ])('a note clears a sum in %s', (file, line) => {
    expect(said(withLine(file, line))).toBe('');
    expect(said(withLine(file, line.replace(/(?:\/\/|--) Not a grade.*\.\n?/, '')))).toContain(
      'works out a grade itself',
    );
  });

  it('a line on the list that is no longer true fails', () => {
    const list = { ...readList(), 'data-api/gone.ts': { sums: ['points / total'] } };
    expect(placeProblems(whatIsLeft(), list).join('\n')).toContain('data-api/gone.ts (sums): points / total');
  });

  it('a "Not a grade" note with no sum beside it fails', () => {
    expect(said(withLine('data-api/glance.ts', '// Not a grade: nothing is worked out here.'))).toContain(
      'Take the note out',
    );
  });
});

/* What a pull request may do to the list: only take from it (ci.yml, against main). */
describe('the list only gets shorter', () => {
  const before = {
    'a.ts': { calc: ['formatLevel', 'levelCode'] },
    'b.ts': { calc: ['formatShare'], sums: ['points / total'] },
  };
  const isThere = () => true;
  it.each([
    ['one name out and another in', { ...before, 'a.ts': { calc: ['formatLevel', 'getOverallProficiency'] } }],
    [
      'one name out of a file and into another',
      { 'a.ts': before['a.ts'], 'b.ts': { sums: ['points / total'] }, 'c.ts': { calc: ['formatShare'] } },
    ],
    ['names out and a sum in', { 'b.ts': { sums: ['points / total', 'level / 4'] } }],
    ['a part of the calculator', { ...before, 'b.ts': { ...before['b.ts'], insides: ['mean'] } }],
  ])('%s fails', (_, now) => {
    expect(grown(before, now, isThere)).not.toEqual([]);
  });
  it('what went, a sum reworded, and a file that became another are fine', () => {
    expect(grown(before, { 'a.ts': { calc: ['levelCode'] } }, isThere)).toEqual([]);
    expect(grown(before, { ...before, 'b.ts': { calc: ['formatShare'], sums: ['score / total'] } }, isThere)).toEqual(
      [],
    );
    const moved = { 'a.ts': before['a.ts'], 'c.ts': before['b.ts'] };
    expect(grown(before, moved, file => file !== 'b.ts')).toEqual([]);
  });
});
