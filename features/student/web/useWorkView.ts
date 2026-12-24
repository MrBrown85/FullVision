import { useState } from 'react';
import type { WorkPicks } from '../model/work.ts';
import { ALL_WORK } from '../model/work.ts';

/** The Work tab's filters and order. */
export function useWorkView() {
  const [picks, setPicks] = useState(ALL_WORK);
  return { picks, pick: (more: Partial<WorkPicks>) => setPicks({ ...picks, ...more }) };
}

export type WorkView = ReturnType<typeof useWorkView>;
