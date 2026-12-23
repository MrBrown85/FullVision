import { useEffect, useMemo } from 'react';
import { readTermShown, showTerm } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { isLocked } from '../../../data-api/open.ts';
import { isOffline } from '../../../data-api/saving.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import { lookForQuizzes } from '../../../data-api/waiting.ts';
import { lookForWork } from '../../../data-api/work.ts';
import type { Dashboard } from '../model/dashboard.ts';
import { readDashboard } from '../model/dashboard.ts';

/** What the page says, for the year so far whatever term another page left on. */
export function useDashboard(classId: ClassId): Dashboard {
  // React's compiler would leave `rest` out, because nothing below reads it, and never count again.
  'use no memo';
  const rest = useRest();
  const isWaiting = useDoor(isLocked);
  const hasNoInternet = useDoor(isOffline);
  useEffect(() => {
    if (readTermShown(classId) !== null) showTerm(classId, null);
  }, [classId]);
  // Again when the internet is back: what didn't load then comes by itself.
  useEffect(() => {
    if (isWaiting) return;
    lookForWork(classId).catch(reportError);
    lookForQuizzes(classId);
  }, [classId, isWaiting, hasNoInternet]);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `rest` says when to count again
  return useMemo(() => readDashboard(classId), [rest, classId]);
}
