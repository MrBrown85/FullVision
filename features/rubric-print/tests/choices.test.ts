import { expect, it } from 'vitest';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import type { PrintedStudent, PrintStands } from '../../../data-api/rubricPrints.ts';
import { chosenStudents, firstChoices, mayBePrinted, pickStudent } from '../model/choices.ts';

const student = (id: string, stands: PrintStands): PrintedStudent => {
  const day = stands === 'printed' || stands === 'changed' ? 'Oct 30' : '';
  return { id: toStudentId(id), name: id, isScored: stands !== 'unscored', stands, day, printedAt: day };
};
const roster = [student('a', 'printed'), student('b', 'changed'), student('c', 'unprinted'), student('d', 'unscored')];
const asked = {
  assessmentId: toAssessmentId('lab'),
  rubricId: null,
  studentId: null,
  isBlank: false,
  onlyBlank: false,
};
const kept = { size: 'quarter', name: 'preferred', include: {} } as const;
const ids = (students: readonly PrintedStudent[]) => students.map(({ id }) => id);

it('starts on the student showing, else on those not printed yet, else on everyone (V6)', () => {
  const start = (who: string | null, students = roster) =>
    firstChoices({ ...asked, studentId: who === null ? null : toStudentId(who) }, kept, [], () => students);
  expect(start('b')).toMatchObject({ who: 'pick', picked: ['b'], size: 'full', ownSize: 'quarter' });
  expect(ids(chosenStudents(start(null), roster))).toEqual(['c']);
  expect(start(null, [student('c', 'unprinted')]).who).toBe('all');
});

it('asks about the drafts of everyone the print could hold once they were returned (V29)', () => {
  const choices = firstChoices(asked, kept, [], () => roster);
  expect(mayBePrinted(choices, roster)).toEqual(['c', 'd']);
  expect(mayBePrinted({ ...choices, who: 'scored' }, roster)).toEqual(['a', 'b', 'c', 'd']);
  expect(mayBePrinted(pickStudent({ ...choices, who: 'pick' }, toStudentId('a'), true), roster)).toEqual(['a']);
});
