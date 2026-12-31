import { expect, it, vi } from 'vitest';
import { toChangeId } from '../../../data-api/ids.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { GroupOf } from '../../../data-api/groupRows.ts';
import { backQuestion, goesTo, groupOf, rejoined, separateFrom } from '../model/group.ts';
import { ana, ben, cell, cy, group, madeDoor, madeMark, ROW } from './made.ts';

const made = (...separate: readonly StudentId[]): GroupOf => ({
  name: 'Group 1',
  isPair: false,
  members: [ana.id, ben.id, cy.id],
  separate,
});
const at = (level: 1 | 3) => madeMark({ levels: { [ROW]: { level, plusMinus: 0 } } });

it('lists each student, who is graded separately, and what of theirs differs (P4, P8, P9)', () => {
  const door = madeDoor({
    readGroupOf: () => made(cy.id),
    readMark: ({ studentId }) => at(studentId === cy.id ? 1 : 3),
  });
  const shown = groupOf({ ...cell, studentId: ana.id }, group('Group 1', ana, ben), [ana, ben, cy], door);
  expect(shown).toMatchObject({ title: 'Students in This Group', changeOne: [ana.id, ben.id] });
  expect(shown?.members.map(({ name, same, changes }) => [name, same, changes])).toEqual([
    ['Ana Abe', 'Same as group', []],
    ['Ben Bo', 'Same as group', []],
    ['Cy Cole', '', ['Ideas: Emerging · changed for Cy']],
  ]);
  expect(separateFrom(made(cy.id), cy.id)).toBe('Graded Separately From Group 1');
  expect(separateFrom(made(cy.id), ana.id)).toBe('');
});

it('asks before Back to Group Grade, saying what stays theirs, and not where nothing is replaced (P11, P12)', () => {
  const door = {
    ...madeDoor({ readGroupOf: () => made(cy.id) }),
    backToGroup: vi.fn(() => true),
    gradeSeparately: () => true,
    readGroupSource: (): StudentId | null => ana.id,
    lastChange: vi.fn(() => toChangeId('change-9')).mockReturnValueOnce(toChangeId('change-8')),
  };
  const theirs = { ...cell, studentId: cy.id };
  expect(backQuestion(theirs, door)).toMatchObject({
    title: 'Back to Group Grade?',
    message: 'Cy’s own levels, comments and Overall Comment will be replaced by Group 1’s.',
  });
  const split = { ...door, readRowsApart: () => ({ isUnknown: false, each: [], apart: { [cy.id]: [ROW] } }) };
  expect(backQuestion(theirs, split)?.message).toBe(
    'Cy’s levels and comments on the group’s rows, and Overall Comment, will be replaced by Group 1’s. Ideas, where Cy is graded separately, stays Cy’s own.',
  );
  expect(backQuestion(theirs, { ...door, readGroupSource: () => null })).toBe(null);
  expect(rejoined(theirs, door)).toMatchObject({ words: 'Cy Cole Back to Group Grade', change: 'change-9' });
});

it('names at the top only those the grade goes to: not one graded separately, nor one Missing or Excused', () => {
  const isOut = { status: 'excused', locked: true } as const;
  const namesFor = (unit: ReturnType<typeof group>, excused?: StudentId, students = [ana, ben, cy]) =>
    goesTo(
      cell,
      unit,
      students,
      madeDoor({ readMark: ({ studentId }) => madeMark(studentId === excused ? isOut : {}) }),
    );
  expect(namesFor(group('Group 1', ana, ben, cy))).toEqual(['Ana', 'Ben', 'Cy']);
  // Cy is graded separately, and so is no part of the group's grade.
  expect(namesFor(group('Group 1', ana, ben))).toEqual(['Ana', 'Ben']);
  expect(namesFor(group('Group 1', ana, ben, cy), ben.id)).toEqual(['Ana', 'Cy']);
  expect(namesFor(group('', ben))).toEqual([]);
  // Another Ana in the class.
  const other = { ...cy, shortName: 'Ana', name: 'Ana Cole' };
  expect(namesFor(group('Group 1', ana, ben), undefined, [ana, ben, other])).toEqual(['Ana Abe', 'Ben']);
});
