import { useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { textOf } from '../data-api/check.ts';
import { readEveryClass } from '../data-api/classDetails.ts';
import { assessmentIdNow, toAssessmentId, toClassId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { AddWork } from '../features/add-work/web/AddWork.tsx';
import { takeHeld } from './heldFiles.ts';
import { NoClasses } from './NoClasses.tsx';
import { todayAt } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useTitle } from './useTitle.ts';

/** Add Work for the Class, in place of the page it opens from. The address says which class and assessment. */
export function AddWorkPage() {
  const asked: { readonly class?: unknown; readonly assessment?: unknown } = useSearch({ strict: false });
  const open = useDoor(openClassId);
  const [held] = useState(takeHeld);
  const isWaiting = useDoor(isLocked);
  useTitle('FullVision — Add Work for the Class');
  const classAsked = textOf(asked.class);
  // Either may still go by the id it had before the server named it.
  const known = useDoor(readEveryClass).find(({ id, firstId }) => id === classAsked || firstId === classAsked);
  const named = known?.id ?? (classAsked ? toClassId(classAsked) : open);
  const assessmentId = useDoor(() => assessmentIdNow(toAssessmentId(textOf(asked.assessment) || 'none')));
  const toOpen = named === open ? null : named;
  useEffect(() => {
    if (toOpen) openClass(toOpen).catch(reportError);
  }, [toOpen]);
  return (
    <Shell isWaiting={isWaiting}>
      {named ? (
        <AddWork
          key={`${classAsked}|${textOf(asked.assessment)}`}
          classId={named}
          assessmentId={assessmentId}
          backPage={held.page}
          dropped={held.files}
          todayPage={todayAt('/assignments', { course: named })}
        />
      ) : (
        <NoClasses />
      )}
    </Shell>
  );
}
