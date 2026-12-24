import { useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { WorkPicks } from '../model/work.ts';
import { ALL_WORK } from '../model/work.ts';

/** The Work tab's filters and order, which start over with another student. */
export function useWorkView(studentId: StudentId) {
  const [kept, setKept] = useState<{ readonly of: StudentId; readonly picks: WorkPicks }>();
  const picks = kept?.of === studentId ? kept.picks : ALL_WORK;
  return { picks, pick: (more: Partial<WorkPicks>) => setKept({ of: studentId, picks: { ...picks, ...more } }) };
}

export type WorkView = ReturnType<typeof useWorkView>;
