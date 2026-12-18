/**
 * What a teacher is told when a typed number can't be a score (shared/points-typed.ts). 155 typed for 15.5 on a
 * 20-point quiz used to be saved as 40, so the student showed 200%.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refusedPointsText, tellRefusedPoints } from '../shared/points-typed.ts';

describe('refusedPointsText', () => {
  it('names the student, the number and the limit', () => {
    expect(refusedPointsText('155', 20, null, 'Ava')).toBe(
      'Ava: 155 was not saved. This is out of 20, and extra credit stops at 40.',
    );
    expect(refusedPointsText('-3', 20, 15, 'Ava')).toBe('Ava: -3 was not saved. A score can’t be below 0.');
    expect(refusedPointsText('25,5', 12.5, 10, '')).toBe(
      '25.5 was not saved. This is out of 12.5, and extra credit stops at 25.',
    );
  });

  it.each(['0', '15.5', '20', '40', '', '  ', 'abc'])('says nothing about %j', text => {
    expect(refusedPointsText(text, 20, 7, 'Ava')).toBe('');
  });

  it('says nothing about the score already there, when the total was lowered after it', () => {
    expect(refusedPointsText('30', 10, 30, 'Ava')).toBe('');
  });
});

describe('tellRefusedPoints', () => {
  const CID = 'cA';
  let toast, saved;
  beforeEach(() => {
    _cache.students[CID] = [{ id: 's1', firstName: 'Ava', lastName: 'Test' }];
    toast = vi.fn();
    saved = globalThis.showSyncToast;
    globalThis.showSyncToast = toast;
  });
  afterEach(() => {
    globalThis.showSyncToast = saved;
    delete _cache.students[CID];
  });

  it('shows it for six seconds and answers true', () => {
    expect(tellRefusedPoints(CID, 's1', '155', 20, 7)).toBe(true);
    expect(toast).toHaveBeenCalledWith(
      'Ava: 155 was not saved. This is out of 20, and extra credit stops at 40.',
      'info',
      6000,
    );
  });

  it('shows nothing and answers false for a score that can be saved', () => {
    expect(tellRefusedPoints(CID, 's1', '15.5', 20, 7)).toBe(false);
    expect(toast).not.toHaveBeenCalled();
  });
});
