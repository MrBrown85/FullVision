import { expect, it } from 'vitest';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import type { RollStudent } from '../../../data-api/rollCall.ts';
import { coverFor, pickedFrom, rollName } from '../model/rollCall.ts';

const said = (more: Partial<RollStudent>) => {
  const student: RollStudent = {
    id: toStudentId('ana'),
    stands: 'toGrade',
    isIn: true,
    isOnPaper: false,
    isLate: false,
    mates: [],
    ...more,
  };
  const { mark, spoken } = rollName(student, id => (id === 'ana' ? 'Ana Ruiz' : 'Ben Lee'));
  return [mark, spoken];
};

it('marks each student, and says it in words (L6 L7)', () => {
  expect(said({ isOnPaper: true, isLate: true, mates: [toStudentId('ben')] })).toEqual([
    'toGrade',
    'Ana Ruiz: To Grade, On Paper, Late, with Ben Lee',
  ]);
  expect(said({ stands: 'returned' })).toEqual(['returned', 'Ana Ruiz: Assessed, returned']);
  expect(said({ stands: 'begun' })).toEqual(['plain', 'Ana Ruiz: Assessed']);
  expect(said({ stands: 'missing', isIn: false })).toEqual(['notIn', 'Ana Ruiz: Missing']);
  expect(said({ stands: 'notIn', isIn: false })).toEqual(['notIn', 'Ana Ruiz: Not In Yet']);
  expect(said({ stands: 'excused' })).toEqual(['plain', 'Ana Ruiz: Excused']);
});

it('starts on the one last picked, else the newest with work to grade, else the newest (L2)', () => {
  const list = [0, 2, 1].map((toGrade, i) => ({ id: toAssessmentId(`a${i}`), title: '', toGrade }));
  expect(pickedFrom(list, 'a2')?.id).toBe('a2');
  expect(pickedFrom(list, 'gone')?.id).toBe('a1');
  expect(pickedFrom(list.slice(0, 1), '')?.id).toBe('a0');
  expect(pickedFrom([], '')).toBe(null);
});

it('says files have nowhere to go only when nothing takes work (N5 N6)', () => {
  const [lab, quiz] = ['lab', 'quiz'].map(id => ({
    id: toAssessmentId(id),
    assessmentId: toAssessmentId(id),
    title: id,
  }));
  if (!lab || !quiz) throw new Error('Two assessments.');
  expect(coverFor(lab, [quiz, lab]).title).toBe('Drop to Add to lab');
  expect(coverFor(lab, []).title).toBe('No assessment is taking work, so these files have nowhere to go.');
  // Only the one shown takes none.
  expect(coverFor(lab, [quiz]).title).toBe('This assessment isn’t taking work. Pick one that is.');
});
