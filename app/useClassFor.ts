import { useEffect, useState } from 'react';
import { may } from '../data-api/access.ts';
import { firstIdOf, readClass } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId, readListState } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';

/** 'not read': the class list never came. 'another opened': a class picked since is on screen. 'archived': one the app
    never has open, and would open another in its place. */
export type NotOpen = 'not read' | 'not theirs' | 'archived' | 'another opened' | 'failed';
type Answer = { readonly classId: ClassId } | 'opening' | NotOpen;

/** The class an address names, opened, or the open one when it names none. A class made on another device is not in the
    list saved on this one, so it is looked for again when the server's list comes. */
export function useClassFor(named: string | undefined): Answer {
  const [classId, setClassId] = useState(() => {
    const open = openClassId();
    return !named || named === open ? open : null;
  });
  const [failed, setFailed] = useState<NotOpen | null>(null);
  const isListed = useDoor(() => Boolean(named && may(toClassId(named), 'view')));
  const isArchived = useDoor(() => Boolean(named && readClass(toClassId(named))?.archived));
  const list = useDoor(readListState);
  useEffect(() => {
    if (classId || !named || !isListed || isArchived) return;
    openClass(toClassId(named))
      .then(() => {
        // One made here a moment ago may have the server's id by now.
        const open = openClassId();
        if (open && (open === named || firstIdOf(open) === named)) setClassId(open);
        else setFailed('another opened');
      })
      .catch((error: unknown) => {
        setFailed('failed');
        reportError(error);
      });
  }, [classId, named, isListed, isArchived]);
  if (classId) return { classId };
  if (failed) return failed;
  if (isListed && isArchived) return 'archived';
  if (isListed || list === 'on its way') return 'opening';
  return list === 'not read' ? list : 'not theirs';
}
