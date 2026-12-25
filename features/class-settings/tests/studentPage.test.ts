import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { OwnGrade, PageStudent } from '../../../data-api/pageStudents.ts';
import { releasesDrafts } from '../../../data-api/pageSwitches.ts';
import { askReturn, backFrom, changedBy, changeSaid, exceptionsSaid, gradeSaid } from '../model/studentPage.ts';

const student = (firstName: string, grade: OwnGrade, isPaused = false): PageStudent => ({
  id: toStudentId(firstName),
  firstName,
  lastName: 'Osei',
  name: `${firstName} Osei`,
  grade,
  seesGrade: grade === 'show',
  isPaused,
  sent: 0,
  late: 0,
  questions: [],
  reflections: null,
});
const [ana, ben, cy] = [student('Ana', 'hide'), student('Ben', 'class'), student('Cy', 'show', true)];

it('says how many drafts would be returned, and nothing with none (H7, H8)', () => {
  expect(askReturn(0)).toBeNull();
  expect(askReturn(4)?.title).toBe('Return 4 Grades Now?');
  // Each way of no longer holding grades gives every draft to its student.
  const changes = [{ isOn: false }, { isOn: true }, { returns: 'on_save' }, { returns: 'on_return' }] as const;
  expect(changes.map(releasesDrafts)).toEqual([true, false, true, false]);
});

it('puts a student’s own setting over the class’s, and a paused page over both (H19, J4, J11)', () => {
  expect([ana, ben, cy].map(each => gradeSaid(each, true))).toEqual(['Hidden', 'Shown · Class', 'Page Paused']);
  expect(exceptionsSaid([ana, ben, cy], true)).toBe('Hidden for Ana');
  expect(exceptionsSaid([ana, ben, cy], false)).toBe('Shown for Cy');
});

it('changes only those it changes, and puts each back as they were (J10)', () => {
  const changed = changedBy([ana, ben, cy], { grade: 'hide' });
  expect(changeSaid(changed, { grade: 'hide' })).toBe('Overall grade hidden for 2 students.');
  expect(backFrom(changed, { grade: 'hide' })).toEqual([
    { ids: ['Ben'], change: { grade: 'class' } },
    { ids: ['Cy'], change: { grade: 'show' } },
  ]);
});
