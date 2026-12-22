import { describe, expect, it } from 'vitest';
import { blanksWords, returnName, returnTitle, takeBackQuestion, titleMenu } from '../model/titleMenu.ts';

const names = (about: Partial<Parameters<typeof titleMenu>[0]>) =>
  titleMenu({ toReturn: 0, returned: 0, hasMarkedBlanks: false, ...about }).map(group => group.map(({ name }) => name));

describe('the menu on a title', () => {
  it('offers Return, Undo and Take Back only when there is something to act on (G3 G5 G9 G10)', () => {
    const blanks = ['Mark Blank Cells Missing', 'Mark Blank Cells Excused'];
    const work = ['View Class Results', 'Edit Assessment Details'];
    expect(names({})).toEqual([work, blanks]);
    expect(names({ toReturn: 3 })).toEqual([['Return 3 Graded'], work, blanks]);
    expect(names({ hasMarkedBlanks: true, returned: 2 }).at(-1)).toEqual([
      ...blanks,
      'Undo Marking Blank Cells',
      'Take Back Returned Work…',
    ]);
  });

  it('counts in the right words', () => {
    expect([returnName(1), returnTitle(1), returnTitle(2)]).toEqual([
      'Return 1 Graded',
      'Return 1 Grade Now?',
      'Return 2 Grades Now?',
    ]);
    expect(blanksWords(1, 'missing')).toBe('1 blank cell marked Missing');
    expect(blanksWords(4, 'excused')).toBe('4 blank cells marked Excused');
    expect(takeBackQuestion(['Ana'])).toMatchObject({ title: 'Take Back 1 Grade?', yes: 'Take Back 1' });
    expect(takeBackQuestion(['Ana', 'Ben']).message).toMatch(/^Ana, Ben\. They won’t see/);
  });
});
