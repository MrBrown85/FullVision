import { beforeAll, expect, it } from 'vitest';
import { readBlocks } from '../../../data-api/blocks.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toCheckId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { boxTicked, competencyPicked, levelPicked } from '../model/act.ts';
import { rowsOf } from '../model/lines.ts';
import { openMade } from './made.ts';

const lab = toAssessmentId('lab');
let classId: ClassId;
const linesOf = (byCompetency = false) => {
  const [block] = readBlocks(classId, lab);
  const rows = block ? rowsOf(classId, lab, block, byCompetency) : [];
  return rows === 'waiting' ? [] : rows.map(({ line }) => line);
};
const chosenIn = (line: ReturnType<typeof linesOf>[number] | undefined) =>
  line?.levels.find(({ isChosen }) => isChosen)?.name;
beforeAll(async () => {
  classId = await openMade();
});

it('ticked boxes suggest and give a level, and one picked by hand stays, and says so (G6)', () => {
  const [cell, row] = [{ classId, assessmentId: lab, studentId: toStudentId('s1') }, toRowId('c1')];
  expect(linesOf()[0]?.advice).toMatchObject({ level: 0, words: 'No Level Suggested Yet' });
  boxTicked(cell, row, toCheckId('k1'), true);
  expect(chosenIn(linesOf()[0])).toBe('Proficient');
  expect(linesOf()[0]?.advice).toEqual({ level: 3, words: 'Suggested: Proficient', hint: '' });
  levelPicked(cell, row, 4);
  expect(linesOf()[0]?.advice?.hint).toBe('You picked Extending. Ticks keep your choice until you clear the level.');
});

it('shows the same levels when graded by competencies (E10)', () => {
  const cell = { classId, assessmentId: lab, studentId: toStudentId('s1') };
  competencyPicked(cell, toRowId('c2'), 1);
  expect(linesOf(true).map(chosenIn)).toEqual(linesOf().map(chosenIn));
  expect(chosenIn(linesOf()[1])).toBe('Emerging');
});
