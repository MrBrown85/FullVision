import { useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { onChange } from '../data-api/changes.ts';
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
  const now = useNewIds();
  const open = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  useTitle('FullVision — Add Work for the Class');
  const named = asked.class ? toClassId(now(asked.class)) : open;
  const toOpen = named === open ? null : named;
  useEffect(() => {
    if (toOpen) openClass(toOpen).catch(reportError);
  }, [toOpen]);
  return (
    <Shell isWaiting={isWaiting}>
      {named ? (
        <AddWork
          key={`${String(asked.class)}|${String(asked.assessment)}`}
          classId={named}
          assessmentId={toAssessmentId(now(asked.assessment))}
          backPage="/assignments"
          todayPage={todayAt('/assignments', { course: named })}
        />
      ) : (
        <NoClasses />
      )}
    </Shell>
  );
}

/** What the address calls a class or assessment just made, by the id the server gave it since. */
function useNewIds(): (id: unknown) => string {
  const [ids, setIds] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(
    () =>
      onChange(({ moved }) => {
        if (moved.length) setIds(was => new Map([...was, ...moved.map(({ from, to }) => [from, to] as const)]));
      }),
    [],
  );
  return id => (typeof id === 'string' ? (ids.get(id) ?? id) : 'none');
}
