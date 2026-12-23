import { useEffect, useMemo, useState } from 'react';
import { showYear } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { isLocked, openClassId } from '../../../data-api/open.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import { canLook, lookForWork } from '../../../data-api/work.ts';
import type { Dashboard } from '../model/dashboard.ts';
import { readDashboard } from '../model/dashboard.ts';

/** What the page says, for the year so far whatever term another page left on. */
export function useDashboard(classId: ClassId): Dashboard {
  // React's compiler would leave `rest` out, because nothing below reads it, and never count again.
  'use no memo';
  const rest = useRest();
  const isWaiting = useDoor(isLocked);
  const isReachable = useDoor(canLook);
  useEffect(() => showYear(classId), [classId]);
  // Again when the internet is back: what didn't load then comes by itself.
  useEffect(() => {
    if (!isWaiting) lookForWork(classId).catch(reportError);
  }, [classId, isWaiting, isReachable]);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `rest` says when to count again
  const now = useMemo(() => readDashboard(classId), [rest, classId]);
  // While another class is on its way this one stays as it was: every class reads as `coming` then.
  const isLeft = useDoor(openClassId) !== classId;
  const [last, setLast] = useState(now);
  if (!isLeft && last !== now) setLast(now);
  return isLeft ? last : now;
}
