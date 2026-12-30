import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const CID = 'dash-draw-work';

describe('getStudentQuickObs', () => {
  const realSort = Array.prototype.sort;
  let sorts = 0;
  beforeEach(() => {
    _cache.observations[CID] = {
      s1: [
        { id: 'a', created: '2026-10-01T10:00:00Z' },
        { id: 'b', created: '2026-10-03T10:00:00Z' },
        { id: 'c', created: '2026-10-02T10:00:00Z' },
        { id: 'd' },
      ],
    };
    sorts = 0;
    Array.prototype.sort = function () {
      sorts++;
      return realSort.apply(this, arguments);
    };
  });
  afterEach(() => {
    Array.prototype.sort = realSort;
    delete _cache.observations[CID];
  });

  it('sorts the list newest first once, then hands it back as it is', () => {
    const first = getStudentQuickObs(CID, 's1');
    expect(first.map(o => o.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(sorts).toBe(1);
    const again = getStudentQuickObs(CID, 's1');
    expect(again).toBe(first);
    expect(again.map(o => o.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(sorts).toBe(1);
  });

  it('sorts again when a newer observation is added', () => {
    getStudentQuickObs(CID, 's1');
    _cache.observations[CID].s1.push({ id: 'e', created: '2026-10-05T10:00:00Z' });
    expect(getStudentQuickObs(CID, 's1').map(o => o.id)).toEqual(['e', 'b', 'c', 'a', 'd']);
    expect(getStudentQuickObs(CID, 'nobody')).toEqual([]);
  });
});
