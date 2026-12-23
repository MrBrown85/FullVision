import { useEffect, useMemo, useState } from 'react';
import {
  readClassObservations,
  readObservationsState,
  readMayHaveOlder,
  readToday,
} from '../../../data-api/classObservations.ts';
import { readTerms } from '../../../data-api/classes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readMap, readTags } from '../../../data-api/observations.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useUncovered } from '../../../data-api/useUncovered.ts';
import type { Noticed } from '../model/feed.ts';
import { feedOf, STEP } from '../model/feed.ts';
import type { Filters } from '../model/filters.ts';
import { chips, NO_FILTERS } from '../model/filters.ts';

/** How long after the last key the feed follows a search, in milliseconds. */
const SEARCH_WAIT = 120;

/** The class as it is now. */
function useNoticed(classId: ClassId): Noticed {
  const state = useDoor(() => readObservationsState(classId));
  const mayHaveOlder = useDoor(() => readMayHaveOlder(classId));
  const notes = useDoor(() => readClassObservations(classId));
  const students = useDoor(() => readStudents(classId, 'lastName'));
  const terms = useDoor(() => readTerms(classId));
  const map = useDoor(() => readMap(classId));
  // Never a kept read: This Week and "Today" are worked out from it each time the page draws.
  const today = useDoor(() => readToday(classId));
  return useMemo(
    () => ({ state, mayHaveOlder, notes, students, terms, map, today }),
    [state, mayHaveOlder, notes, students, terms, map, today],
  );
}

/** The class's notes, which of them the teacher asked for, how many show, and whose private words do. All of it starts
 * over when the page is left. `only`: the students picked in the class list, which keeps them. */
export function useFeed(
  classId: ClassId,
  only: readonly StudentId[],
  onOnly: (students: readonly StudentId[]) => void,
) {
  const noticed = useNoticed(classId);
  const tags = useDoor(() => readTags(classId));
  const [limit, setLimit] = useState(STEP);
  const [chosen, setChosen] = useState(NO_FILTERS);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState(only);
  // Other students, picked in the list, start again at the newest too.
  if (picked !== only) {
    setPicked(only);
    setLimit(STEP);
  }
  const { uncovered, toggle } = useUncovered();
  const sought = chosen.search;
  useEffect(() => {
    // Nothing new typed: Show More is left as it is.
    if (typed === sought) return undefined;
    const wait = setTimeout(() => {
      setChosen(now => ({ ...now, search: typed }));
      setLimit(STEP);
    }, SEARCH_WAIT);
    return () => clearTimeout(wait);
  }, [typed, sought]);
  const filters = useMemo(() => ({ ...chosen, students: only }), [chosen, only]);
  const feed = useMemo(() => feedOf(noticed, { limit, uncovered, filters }), [noticed, limit, uncovered, filters]);
  return {
    feed,
    limit,
    showMore: () => setLimit(limit + STEP),
    toggle,
    typed,
    setTyped,
    filters,
    /** A new filter starts again at the newest. */
    setFilters: (next: Filters) => {
      setChosen(next);
      setLimit(STEP);
      if (next.students !== only) onOnly(next.students);
    },
    chips: chips(filters, noticed.students),
    tags,
    hasTerms: noticed.terms.length > 0,
  };
}
