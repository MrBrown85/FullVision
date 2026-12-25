import { useState } from 'react';
import { may } from '../data-api/access.ts';
import { classIdNow, firstIdOf, readClass } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { openClassId, readListState } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { useLinkedClass } from './useLinkedClass.ts';

/** 'not read': the class list never came. 'another opened': a class picked since is on screen. 'archived': one the app
    never has open, and would open another in its place. */
export type NotOpen = 'not read' | 'not theirs' | 'archived' | 'another opened' | 'failed';
type Answer = { readonly classId: ClassId } | 'opening' | NotOpen;

const isArchivedNow = (classId: ClassId): boolean => readClass(classId)?.archived === true;

/** What came of opening the class an address names, null until it is known. */
function start(address: ClassId | undefined): {
  readonly address: ClassId | undefined;
  readonly outcome: Answer | null;
} {
  const open = openClassId();
  if (!open || (address && classIdNow(address) !== open)) return { address, outcome: null };
  // With every class archived, the open one is archived too.
  return { address, outcome: isArchivedNow(open) ? 'archived' : { classId: open } };
}

/** The class an address names, opened, or the open one when it names none. A class made on another device is not in the
    list saved on this one, so it is looked for again when the server's list comes. */
export function useClassFor(address: ClassId | undefined): Answer {
  const [last, setLast] = useState(() => start(address));
  // The address can come to name another class while the page stays.
  if (last.address !== address) setLast(start(address));
  const outcome = last.address === address ? last.outcome : null;
  const named = useDoor(() => (address ? classIdNow(address) : undefined));
  const isListed = useDoor(() => Boolean(named && may(named, 'view')));
  const isArchived = useDoor(() => Boolean(named && isArchivedNow(named)));
  const list = useDoor(readListState);
  useLinkedClass(outcome || !named || !isListed || isArchived ? null : named, () => ended => {
    // One made here a moment ago may have the server's id by now.
    const now = openClassId();
    const isOpen = now && (now === named || firstIdOf(now) === named);
    const what: Answer = ended === 'failed' ? ended : isOpen ? { classId: now } : 'another opened';
    setLast(kept => (kept.address === address ? { address, outcome: what } : kept));
  });
  if (outcome) return outcome;
  if (isListed && isArchived) return 'archived';
  if (isListed || list === 'on its way') return 'opening';
  return list === 'not read' ? list : 'not theirs';
}
