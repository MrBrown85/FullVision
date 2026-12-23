import { useEffect, useState } from 'react';
import { may } from '../data-api/access.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId, readListState } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';

type Answer = { readonly classId: ClassId } | 'opening' | 'failed' | 'not theirs';

/** The class an address names, opened, or the open one when it names none. A class made on another device is not in the
    list saved on this one, so it is looked for again when the server's list comes. */
export function useClassFor(named: string | undefined): Answer {
  const [classId, setClassId] = useState(() => {
    const open = openClassId();
    return !named || named === open ? open : null;
  });
  const [hasFailed, setHasFailed] = useState(false);
  const isListed = useDoor(() => Boolean(named && may(toClassId(named), 'view')));
  const list = useDoor(readListState);
  useEffect(() => {
    if (classId || !named || !isListed) return;
    openClass(toClassId(named))
      .then(isOpen => (isOpen ? setClassId(openClassId()) : setHasFailed(true)))
      .catch((error: unknown) => {
        setHasFailed(true);
        reportError(error);
      });
  }, [classId, named, isListed]);
  if (classId) return { classId };
  if (hasFailed) return 'failed';
  if (isListed || list === 'on its way') return 'opening';
  return list === 'not read' ? 'failed' : 'not theirs';
}
