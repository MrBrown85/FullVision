/**
 * The Work Habits switches (Colin, Nov 27): the teacher chooses which habits
 * the comment names. habitPlan follows the choice ({ on, off }, kept as
 * draft_meta.habit_choice): a habit switched on is named (in a sentence at
 * its rating that has room, else one of its own), a habit switched off is
 * not, and a plan with no choice is what it was.
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

const CB = CommentBank;

describe('habitPlan with the teacher’s choice', () => {
  const ratings = { completes: 4, ready: 4, others: 4, part: 4, feedback: 3, devices: 3 };

  it('adds and removes habits in the grid’s order, in at most three per sentence', () => {
    const r = { completes: 4, ready: 4, others: 4, part: 4 };
    const two = [{ slot: 'habitsStrong', keys: ['completes', 'others'] }];
    const added = CB.habitChoice.add(two, r, '', 'ready');
    expect(added[0].keys).toEqual(['completes', 'ready', 'others']);
    expect(CB.habitChoice.add(added, r, '', 'part').map(p => [p.slot, p.keys])).toEqual([
      ['habitsStrong', ['completes', 'ready', 'others']],
      ['habitsStrongMore', ['part']],
    ]);
    expect(CB.habitChoice.add(two, r, '', 'part', ['habitsStrongMore'])[0].keys).toEqual([
      'completes',
      'others',
      'part',
    ]);
    expect(CB.habitChoice.remove(added, 'ready')[0].keys).toEqual(['completes', 'others']);
    expect(CB.habitChoice.remove([{ slot: 'habitsStrong', keys: ['completes'] }], 'completes')).toEqual([]);
  });
});
