import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toLinkedTagId, toRubricId } from '../../../data-api/ids.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { copyRubricTo, readRubricChanges } from '../../../data-api/linkedRubrics.ts';
import { undoChange } from '../../../data-api/undo.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import { newRowId, readRowsScored } from '../../../data-api/wholeRubric.ts';
import { askGrades, askLevels, renamed, rubricSaved, updatedElsewhere } from '../model/saving.ts';
import { LAB, openMade, OTHER, rubricIn } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade(true);
});
const heavier = (rubric: WholeRubric): WholeRubric => ({
  ...rubric,
  rows: rubric.rows.map((row, at) => (at ? row : { ...row, weight: 2 })),
});

it('asks before a weight that moves grades, with how many students’, and undoes it (U4, Colin 2026-12-23)', () => {
  const was = rubricIn(classId);
  expect(askGrades(classId, was, { ...was, name: 'Lab' })).toBeNull();
  expect(askGrades(classId, was, heavier(was))?.message).toBe(
    '“Lab Report” has scores for 3 students on 2 assessments. This changes students’ grades. You can undo it.',
  );
  const told = rubricSaved(classId, heavier(was));
  expect(rubricIn(classId).rows[0]?.weight).toBe(2);
  if (told?.change) undoChange(told.change);
  expect(rubricIn(classId).rows[0]?.weight).toBe(1);
});

it('offers no Undo once a row took its scores with it, and asks before the levels change (U1 U2 U7)', () => {
  const was = rubricIn(classId);
  const shorter = { ...was, rows: was.rows.slice(1) };
  expect(askGrades(classId, was, shorter)?.message).not.toContain('undo');
  const levels = [1, 2, 3].map(k => ({ k, name: `Step ${k}`, level: k, mod: 0 }));
  expect(askLevels(classId, was, { ...was, levels })?.message).toMatch(/^3 students are scored on/);
  expect(readRowsScored(classId, LAB)['c1']).toBe(3);
});

it('carries a change to a linked copy, and leaves what that class changed for itself (P13 P14)', async () => {
  const there = (await copyRubricTo(classId, LAB, [OTHER]))[OTHER];
  if (!there) throw new Error('No copy was made.');
  const copy = rubricIn(OTHER, there);
  const own = { ...copy, rows: copy.rows.map((row, at) => (at ? { ...row, weight: 5 } : row)) };
  rubricSaved(OTHER, own);
  const was = rubricIn(classId);
  const now = { ...was, rows: was.rows.map(row => ({ ...row, weight: 3 })) };
  const [change] = await readRubricChanges(classId, was, now);
  expect(change).toMatchObject({ says: ['Weight of “Evidence” → 3'], keeps: ['the weight of “Safety”'], moved: 0 });
  if (change) updatedElsewhere(classId, [{ change, removed: [] }]);
  expect(rubricIn(OTHER, there).rows.map(({ weight }) => weight)).toEqual([3, 5]);
});

it('refuses an empty name, and one another rubric has (O20)', () => {
  const rubric = rubricIn(classId);
  expect([renamed(classId, rubric, ' '), renamed(classId, rubric, 'essay')]).toEqual([false, false]);
  expect(renamed(classId, rubric, 'Lab Write-Up')).toBe(true);
  expect(rubricIn(classId).name).toBe('Lab Write-Up');
});

it('a row renamed there is matched by its place, a new one goes over, and one scored there stays unless ticked (P15 P16 P18)', async () => {
  const [here, there] = [toRubricId('t'), toRubricId('u')];
  await lookInClass(OTHER);
  const now = rubricIn(classId, here);
  const [evidence, safety] = now.rows;
  if (!evidence || !safety) throw new Error('No rows.');
  const added = { ...safety, id: newRowId(), name: 'Method', tagIds: ['made-plan', 'ask'].map(toLinkedTagId) };
  const next = { ...now, rows: [{ ...safety, weight: 2 }, added] };
  const [change] = await readRubricChanges(classId, now, next);
  expect(change?.says).toEqual(['Weight of “Safety” → 2', 'Add criterion “Method” (no match for Ask)']);
  expect(change?.removals).toMatchObject([{ name: 'Evidence', students: 1 }]);
  if (!change) throw new Error('No change.');
  updatedElsewhere(classId, [{ change, removed: [] }]);
  expect(rubricIn(OTHER, there).rows.map(({ name }) => name)).toEqual(['Evidence', 'Safe Work', 'Method']);
  expect(rubricIn(OTHER, there).rows[1]?.weight).toBe(2);
  expect(rubricIn(OTHER, there).rows[2]?.tagIds).toEqual(['other-plan']);
  updatedElsewhere(classId, [{ change, removed: change.removals.map(({ rowId }) => rowId) }]);
  expect(rubricIn(OTHER, there).rows.map(({ name }) => name)).toEqual(['Safe Work', 'Method']);
});
