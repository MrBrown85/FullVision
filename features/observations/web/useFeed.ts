import { useEffect, useMemo, useRef, useState } from 'react';
import { dataVersion } from '../../../data-api/changes.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { askForOlder, readToday } from '../../../data-api/classObservations.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useUncovered } from '../../../data-api/useUncovered.ts';
import type { FeedAsked } from '../model/feed.ts';
import { showMore, STEP } from '../model/feed.ts';
import type { NoteFilters } from '../model/filters.ts';
import { NO_FILTERS } from '../model/filters.ts';
import { readObservations } from '../model/page.ts';

/** How long after the last key the feed follows a search, in milliseconds. */
const SEARCH_WAIT = 120;

/** How far down the feed goes, and the cards that stay whatever the filters say. */
const TOP: Pick<FeedAsked, 'limit' | 'staying'> = { limit: STEP, staying: [] };

/** The page as it is now, read again after each change to the data. */
function usePage(
  classId: ClassId,
  limit: number,
  uncovered: ReadonlySet<string>,
  filters: NoteFilters,
  staying: readonly string[],
) {
  // React's compiler would leave these two out, because nothing below reads them, and never read the class again.
  'use no memo';
  const version = useDoor(dataVersion);
  const today = useDoor(() => readToday(classId)); // This Week and "Today" move on with it, though nothing changed
  return useMemo(
    () => readObservations(classId, { limit, uncovered: [...uncovered], filters, staying }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `version` and `today` say when to read again
    [version, today, classId, limit, uncovered, filters, staying],
  );
}

/** Asks for the class's older notes, if any may be owed: once each time the page opens on a class, when it is here. */
function useOlder(classId: ClassId) {
  const isHere = useDoor(() => readClassState(classId)) === 'here';
  const asked = useRef<ClassId>(null);
  useEffect(() => {
    if (!isHere || asked.current === classId) return;
    asked.current = classId;
    askForOlder(classId);
  }, [classId, isHere]);
}

/** The class's notes, which of them the teacher asked for, how many show, and whose private words do. All of it starts
 * over when the page is left. `only`: the students picked in the class list, which keeps them. */
export function useFeed(
  classId: ClassId,
  only: readonly StudentId[],
  onOnly: (students: readonly StudentId[]) => void,
) {
  const [{ limit, staying }, setPlace] = useState(TOP);
  const [chosen, setChosen] = useState(NO_FILTERS);
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState(only);
  // Other students, picked in the list, start again at the newest too.
  if (picked !== only) {
    setPicked(only);
    setPlace(TOP);
  }
  const { uncovered, toggle } = useUncovered();
  const sought = chosen.search;
  useEffect(() => {
    // Nothing new typed: Show More is left as it is.
    if (typed === sought) return undefined;
    const wait = setTimeout(() => {
      setChosen(now => ({ ...now, search: typed }));
      setPlace(TOP);
    }, SEARCH_WAIT);
    return () => clearTimeout(wait);
  }, [typed, sought]);
  const filters = useMemo(() => ({ ...chosen, students: only }), [chosen, only]);
  useOlder(classId);
  const page = usePage(classId, limit, uncovered, filters, staying);
  return {
    ...page,
    classId,
    limit,
    showMore: () => setPlace(showMore({ limit, uncovered: [...uncovered], filters, staying })),
    isShown: (key: string) => uncovered.has(key),
    /** A concern just resolved stays on screen until the feed is next filtered. */
    stay: (key: string) => setPlace({ limit, staying: [...staying, key] }),
    toggle,
    typed,
    setTyped,
    filters,
    /** A new filter starts again at the newest. */
    setFilters: (next: NoteFilters) => {
      setChosen(next);
      setPlace(TOP);
      if (next.students !== only) onOnly(next.students);
    },
  };
}
