import { describe, expect, it } from 'vitest';
import { cellMenu } from '../model/cellMenu.ts';

const names = (...asked: Parameters<typeof cellMenu>) => cellMenu(...asked).map(group => group.map(({ name }) => name));

describe('the menu on a score', () => {
  it('offers to take off the status the work has', () => {
    expect(names(null, true)).toEqual([
      ['Edit Score', 'Clear Score'],
      ['Mark Missing', 'Excuse', 'Mark Late'],
    ]);
    expect(names('missing', true)[1]).toEqual(['Undo Missing', 'Excuse', 'Mark Late']);
    expect(names('excused', true)[1]).toEqual(['Mark Missing', 'Undo Excuse', 'Mark Late']);
    expect(names('late', true)[1]).toEqual(['Mark Missing', 'Excuse', 'Undo Late']);
  });

  it('says why there is nothing to clear', () => {
    const off = (hasScore: boolean) => cellMenu(null, hasScore)[0]?.find(({ id }) => id === 'clear')?.off;
    expect(off(false)).toBe('There is no score to clear.');
    expect(off(true)).toBeUndefined();
  });
});
