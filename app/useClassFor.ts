import { useEffect, useState } from 'react';
import { may } from '../data-api/access.ts';
import { classIdNow, firstIdOf, readClass } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId, readListState } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';

/** 'not read': the class list never came. 'another opened': a class picked since is on screen. 'archived': one the app
    never has open, and would open another in its place. */
export type NotOpen = 'not read' | 'not theirs' | 'archived' | 'another opened' | 'failed';
type Answer = { readonly classId: ClassId } | 'opening' | NotOpen;

const isArchivedNow = (classId: ClassId): boolean => readClass(classId)?.archived === true;

/** What came of opening the class an address names, null until it is known. */
function start(address: string | undefined): { readonly address: string | undefined; readonly outcome: Answer | null } {
  const open = openClassId();
  if (!open || (address && classIdNow(toClassId(address)) !== open)) return { address, outcome: null };
  // With every class archived, the open one is archived too.
  return { address, outcome: isArchivedNow(open) ? 'archived' : { classId: open } };
}

/** The class an address names, opened, or the open one when it names none. A class made on another device is not in the
    list saved on this one, so it is looked for again when the server's list comes. */
export function useClassFor(address: string | undefined): Answer {
  const [last, setLast] = useState(() => start(address));
  // The address can come to name another class while the page stays.
  if (last.address !== address) setLast(start(address));
  const outcome = last.address === address ? last.outcome : null;
  const named = useDoor(() => (address ? classIdNow(toClassId(address)) : undefined));
  const [isListed] = useState(() => Boolean(named && may(named, 'view')));
  const isArchived = useDoor(() => Boolean(named && isArchivedNow(named)));
  const list = useDoor(readListState);
  useEffect(() => {
    if (outcome || !named || !isListed || isArchived) return;
    const end = (what: Answer) => setLast(now => (now.address === address ? { address, outcome: what } : now));
    openClass(named)
      .then(() => {
        // One made here a moment ago may have the server's id by now.
        const open = openClassId();
        end(open && (open === named || firstIdOf(open) === named) ? { classId: open } : 'another opened');
      })
      .catch((error: unknown) => {
        end('failed');
        reportError(error);
      });
  }, [outcome, address, named, isListed, isArchived]);
  if (outcome) return outcome;
  if (isListed && isArchived) return 'archived';
  if (isListed || list === 'on its way') return 'opening';
  return list === 'not read' ? list : 'not theirs';
}
