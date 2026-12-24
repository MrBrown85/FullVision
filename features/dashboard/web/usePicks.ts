import { useState } from 'react';
import type { Sort } from '../model/order.ts';
import { FIRST_SORT } from '../model/order.ts';

/** Who the students' part shows, and in what order. It holds as the class changes, and starts afresh on each visit. */
interface Picks {
  readonly search: string;
  readonly show: 'all' | 'flagged';
  readonly sort: Sort;
}

export interface PicksKept {
  readonly picks: Picks;
  readonly pick: (change: Partial<Picks>) => void;
}

/** For whatever stays on screen while the class changes. */
export function usePicks(): PicksKept {
  const [picks, setPicks] = useState<Picks>({ search: '', show: 'all', sort: FIRST_SORT });
  return { picks, pick: change => setPicks(now => ({ ...now, ...change })) };
}
