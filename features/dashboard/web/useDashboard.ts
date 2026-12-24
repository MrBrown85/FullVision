import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { readTermShown, showYear } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { isLocked, openClassId } from '../../../data-api/open.ts';
import { NEW_EVERY_MS } from '../../../data-api/quizAnswers.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import { canLook, hasMoreToAsk, lookForQuizAnswers, lookForWork } from '../../../data-api/work.ts';
import type { Dashboard } from '../model/dashboard.ts';
import { readDashboard } from '../model/dashboard.ts';

/** What the page says, for the year so far whatever term another page left on. */
export function useDashboard(classId: ClassId): Dashboard {
  // React's compiler would leave `rest` out, because nothing below reads it, and never count again.
  'use no memo';
  const rest = useRest();
  const isWaiting = useDoor(isLocked);
  const isReachable = useDoor(canLook);
  // Before anything is drawn, so a term's figures are never seen here.
  const term = useDoor(() => readTermShown(classId));
  useLayoutEffect(() => showYear(classId), [classId]);
  // Again when the internet is back: what didn't load then comes by itself.
  useEffect(() => {
    if (!isWaiting) lookForWork(classId).catch(reportError);
  }, [classId, isWaiting, isReachable]);
  // Left open, it asks for new quiz answers as the class changes, as today's does each time it draws again. While some
  // pieces are still to be asked about, it asks by itself until there are none.
  useEffect(() => {
    if (isWaiting || !isReachable) return;
    const ask = () => void lookForQuizAnswers(classId).catch(reportError);
    ask();
    if (hasMoreToAsk(classId) || classId) return;
    const timer = setInterval(ask, NEW_EVERY_MS);
    return () => clearInterval(timer);
  }, [classId, isWaiting, isReachable, rest]);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `rest` and `term` say when to count again
  const now = useMemo(() => readDashboard(classId), [rest, term, classId]);
  // While another class is on its way this one stays as it was: the page is locked, so it would read as `coming`.
  const isLeft = useDoor(openClassId) !== classId;
  const [last, setLast] = useState(now);
  if (!isLeft && last !== now) setLast(now);
  return isLeft ? last : now;
}
