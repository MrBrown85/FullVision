import { describe, expect, it } from 'vitest';
import { cellMenu, takingBackWords } from '../model/cellMenu.ts';

type About = Parameters<typeof cellMenu>[0];
const about = (more: Partial<About>): About => ({
  status: null,
  hasScore: true,
  isReturned: false,
  isLeftOut: false,
  ...more,
});
const names = (more: Partial<About>) => cellMenu(about(more)).map(group => group.map(({ name }) => name));

describe('the menu on a score', () => {
  it('offers to take off the status the work has', () => {
    expect(names({})).toEqual([
      ['Edit Score', 'Clear Score'],
      ['Mark Missing', 'Excuse', 'Mark Late'],
      ['Add Observation'],
    ]);
    expect(names({ status: 'missing' })[1]).toEqual(['Undo Missing', 'Excuse', 'Mark Late']);
    expect(names({ status: 'excused' })[1]).toEqual(['Mark Missing', 'Undo Excuse', 'Mark Late']);
    expect(names({ status: 'late' })[1]).toEqual(['Mark Missing', 'Excuse', 'Undo Late']);
  });

  it('says why there is nothing to clear', () => {
    const off = (hasScore: boolean) => cellMenu(about({ hasScore }))[0]?.find(({ id }) => id === 'clear')?.off;
    expect(off(false)).toBe('There is no score to clear.');
    expect(off(true)).toBe('');
  });

  it('won’t mark a student Missing on work they were not given, but takes a Missing off', () => {
    const off = (more: Partial<About>) => cellMenu(about(more))[1]?.map(line => line.off);
    expect(off({ isLeftOut: true })).toEqual(['This student wasn’t given this work.', '', '']);
    expect(off({ isLeftOut: true, status: 'missing' })).toEqual(['', '', '']);
  });

  it('offers Take Back only on a grade the student has been given (F5)', () => {
    expect(names({ isReturned: true })[2]).toEqual(['Add Observation', 'Take Back']);
    expect(takingBackWords('Cece')).toBe('Taking back from Cece');
  });
});
