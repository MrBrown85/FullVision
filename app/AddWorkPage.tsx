import { useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { onChange } from '../data-api/changes.ts';
import { textOf } from '../data-api/check.ts';
import { readEveryClass } from '../data-api/classDetails.ts';
import { toAssessmentId, toClassId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { AddWork } from '../features/add-work/web/AddWork.tsx';
import { NoClasses } from './NoClasses.tsx';
import { todayAt } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useTitle } from './useTitle.ts';

/** Add Work for the Class, in place of the page it opens from. The address says which class and assessment. */
export function AddWorkPage() {
  const asked: { readonly class?: unknown; readonly assessment?: unknown } = useSearch({ strict: false });
  const open = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  useTitle('FullVision — Add Work for the Class');
  const classAsked = textOf(asked.class);
  // Either may still go by the id it had before the server named it.
  const known = useDoor(readEveryClass).find(({ id, firstId }) => id === classAsked || firstId === classAsked);
  const named = known?.id ?? (classAsked ? toClassId(classAsked) : open);
  const [ids, setIds] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(
    () => onChange(({ moved }) => setIds(was => new Map([...was, ...moved.map(({ from, to }) => [from, to] as const)]))),
    [],
  );
  const first = textOf(asked.assessment) || 'none';
  const assessmentId = toAssessmentId(ids.get(first) ?? first);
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
          backPage="/assignments"
          todayPage={todayAt('/assignments', { course: named })}
        />
      ) : (
        <NoClasses />
      )}
    </Shell>
  );
}
