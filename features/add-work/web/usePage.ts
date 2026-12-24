import { useEffect, useEffectEvent } from 'react';
import { lookForWorkIn } from '../../../data-api/addWork.ts';
import { dataVersion } from '../../../data-api/changes.ts';
import { isLocked } from '../../../data-api/open.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import { isOffline } from '../../../data-api/saving.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { BeingRead } from '../model/page.ts';
import { readAddWork } from '../model/page.ts';
import type { Adding } from '../model/run.ts';

/** What the page says, read again at each change to its classes. */
export function usePage(places: readonly WorkPlace[], adding: Adding, reading: BeingRead) {
  // React's compiler would leave the version out, because nothing below reads it.
  'use no memo';
  useDoor(dataVersion);
  const isWaiting = useDoor(isLocked);
  const hasNoInternet = useDoor(isOffline);
  const classes = places.map(({ classId }) => classId).join(' ');
  const look = useEffectEvent(() => {
    for (const { classId } of places) lookForWorkIn(classId).catch(reportError);
  });
  // Again when the internet is back.
  useEffect(() => {
    if (!isWaiting) look();
  }, [classes, isWaiting, hasNoInternet]);
  return readAddWork(places, adding, reading);
}
