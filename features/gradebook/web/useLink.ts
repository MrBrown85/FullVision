import { useEffect, useEffectEvent } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Filters } from '../model/filters.ts';
import type { Link } from '../model/link.ts';
import { isFor } from '../model/link.ts';

/** Puts `link` on the address in place of the one there. Not once another page is open: that address is its own. */
function setLink(link: string): void {
  if (location.search && location.search !== link && location.pathname === '/gradebook')
    history.replaceState(history.state, '', `/gradebook${link}`);
}

/** So the class opens afresh next time. */
export const dropLink = (): void => setLink('');

/** The address keeps the link, for a reload, until the teacher looks at another class or at other students or work. */
export function useLink(classId: ClassId, link: Link, { students, assessments }: Filters): void {
  const leave = useEffectEvent(() => {
    if (isFor(link, classId)) dropLink();
  });
  useEffect(() => () => leave(), [classId, students, assessments]);
}
