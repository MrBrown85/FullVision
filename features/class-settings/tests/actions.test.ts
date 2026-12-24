import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import type { NewClassProblem } from '../../../data-api/makeClass.ts';
import { classMenu, newClassSays } from '../model/actions.ts';

it('offers Archive for a class in use, and Unarchive and Delete once it is archived (P2, P3)', () => {
  const drawn = (isArchived: boolean) => {
    const { actions, note } = classMenu(isArchived);
    return [
      ...actions.map(({ name, startsGroup, isDanger }) => `${startsGroup ? '| ' : ''}${name}${isDanger ? ' !' : ''}`),
      note,
    ];
  };
  expect(drawn(false)).toEqual([
    'Duplicate Class',
    'Download Class Backup',
    '| Archive Class !',
    'Delete Class appears here once a class is archived.',
  ]);
  expect(drawn(true)).toEqual(['Duplicate Class', 'Download Class Backup', '| Unarchive Class', 'Delete Class !', '']);
});

it('says what became of a new class, each way it can go', () => {
  const says = (why: NewClassProblem | null) => newClassSays({ classId: toClassId('c1'), why });
  expect(says(null)).toBe('');
  expect(says('needs connection')).toBe('A new class needs a connection. Connect, then try again.');
  const all = (['not allowed', 'not loaded', 'not made', 'competencies not saved'] as const).map(says);
  expect(new Set(all).size).toBe(4);
});
