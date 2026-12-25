import { createContext, useMemo, useState } from 'react';
import type { CompetencyId } from '../../../data-api/ids.ts';
import type { GoalList, GoalsShown } from '../model/goals.ts';
import { listsOf } from '../model/goals.ts';

interface Writing {
  readonly start: (id: CompetencyId, at: GoalList) => void;
  readonly end: (id: CompetencyId) => void;
}

/** Told when a box about a competency opens, with the list it is in, and when it closes. */
export const WritingContext = createContext<Writing>({ start: () => {}, end: () => {} });

/** The two lists of goals, where nothing being written about changes list. */
export function useLists(goals: GoalsShown) {
  /** One for each box open: a competency can have two. */
  const [open, setOpen] = useState<readonly (readonly [CompetencyId, GoalList])[]>([]);
  const writing = useMemo<Writing>(
    () => ({
      start: (id, at) => setOpen(was => [...was, [id, at]]),
      end: id =>
        setOpen(was => {
          const first = was.findIndex(([each]) => each === id);
          return was.filter((_, place) => place !== first);
        }),
    }),
    [],
  );
  return { ...listsOf(goals, new Map(open)), writing };
}
