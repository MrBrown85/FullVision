import { beforeAll, expect, it } from 'vitest';
import { readBlocks } from '../../../data-api/blocks.ts';
import { fieldsOf, listOf } from '../../../data-api/check.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toCheckId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { boxTicked, competencyCleared, competencyPicked, competencySigned, levelPicked } from '../model/act.ts';
import { extraRowsOf, rowsOf } from '../model/lines.ts';
import { madePieceOfWork, openMade } from './made.ts';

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
  classId = await openMade(undefined, {
    work: [
      madePieceOfWork('both', 'Both', {
        rubricId: 'r1',
        tagIds: ['Plan', 'Ask'],
        collaboration: 'pair',
        pairs: [['s1', 's2']],
      }),
    ],
    competencies: ['Plan', 'Ask'],
  });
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

// What today's card does with them (teacher/assign-rubric-grading.ts, "Competencies Not in the Rubric"): each takes a
// level of its own, a group's goes to every member, and the rubric's own scores are left alone.
it('a competency its rubric doesn’t score takes a level of its own, kept for everyone in the group (G41)', () => {
  const both = toAssessmentId('both');
  const [block] = readBlocks(classId, both);
  if (!block) throw new Error('No block.');
  const cell = { classId, assessmentId: both, studentId: block.studentId };
  /** As a reload would find it. */
  const kept = (student: string) => {
    // oxlint-disable-next-line no-restricted-globals -- what is stored, and not what the door says
    const stored = fieldsOf(JSON.parse(localStorage.getItem('gb-scores-made') ?? '{}'));
    return listOf(stored[student])
      .map(fieldsOf)
      .filter(row => row['assessmentId'] === 'both' && row['score'])
      .map(row => [row['tagId'], row['score'], row['mod'] ?? 0]);
  };
  expect(extraRowsOf(classId, both, block).map(({ name }) => name)).toEqual(['Plan', 'Ask']);
  levelPicked(cell, toRowId('c1'), 2);
  competencyPicked(cell, toRowId('Plan'), 3);
  competencySigned(cell, toRowId('Plan'), 1);
  const both3 = [
    ['c1', 2, 0],
    ['Plan', 3, 1],
  ];
  expect([kept('s1'), kept('s2'), kept('s3')]).toEqual([both3, both3, []]);
  expect(chosenIn(extraRowsOf(classId, both, block)[0]?.line ?? null)).toBe('Proficient');
  competencyCleared(cell, toRowId('Plan'));
  expect([kept('s1'), kept('s2')]).toEqual([[['c1', 2, 0]], [['c1', 2, 0]]]);
});
