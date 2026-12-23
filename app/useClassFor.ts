import { useEffect, useState } from 'react';
import { may } from '../data-api/access.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId, readListState } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';

/** 'not read': the class list never came. 'another opened': a class picked since is on screen. */
export type NotOpen = 'not read' | 'not theirs' | 'another opened' | 'failed';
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
  const list = useDoor(readListState);
  useEffect(() => {
    if (classId || !named || !isListed) return;
    openClass(toClassId(named))
      .then(isOpen => (isOpen ? setClassId(openClassId()) : setFailed('another opened')))
      .catch((error: unknown) => {
        setFailed('failed');
        reportError(error);
      });
  }, [classId, named, isListed]);
  if (classId) return { classId };
  if (failed) return failed;
  if (isListed || list === 'on its way') return 'opening';
  return list === 'not read' ? list : 'not theirs';
}
