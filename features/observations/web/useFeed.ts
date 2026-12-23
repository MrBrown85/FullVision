import { useMemo, useState } from 'react';
import { readClassObservations, readObservationsState, readToday } from '../../../data-api/classObservations.ts';
import { readTerms } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readMap } from '../../../data-api/observations.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { feedOf, STEP } from '../model/feed.ts';

/** The class's notes, how many of them show, and whose private words do. Both start over when the page is left. */
export function useFeed(classId: ClassId) {
  const state = useDoor(() => readObservationsState(classId));
  const notes = useDoor(() => readClassObservations(classId));
  const students = useDoor(() => readStudents(classId, 'lastName'));
  const terms = useDoor(() => readTerms(classId));
  const map = useDoor(() => readMap(classId));
  const today = useDoor(() => readToday(classId));
  const [limit, setLimit] = useState(STEP);
  const [uncovered, setUncovered] = useState<ReadonlySet<string>>(new Set());
  const feed = useMemo(
    () => feedOf({ state, notes, students, terms, map, today }, { limit, uncovered }),
    [state, notes, students, terms, map, today, limit, uncovered],
  );
  /** Shows a card's private words, or hides them again. */
  const toggle = (key: string) => {
    const next = new Set(uncovered);
    if (!next.delete(key)) next.add(key);
    setUncovered(next);
  };
  return { feed, limit, showMore: () => setLimit(limit + STEP), toggle };
}
