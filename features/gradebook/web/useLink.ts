import { useEffect, useEffectEvent } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Filters } from '../model/filters.ts';
import type { Link } from '../model/link.ts';
import { isFor, sectionNow, studentsNow } from '../model/link.ts';

/** An address that asks for this. */
function addressOf(link: Link): string {
  const asks = Object.entries(link).flatMap(([name, asked]: [string, string | null]) => (asked ? [[name, asked]] : []));
  return asks.length > 0 ? `?${new URLSearchParams(asks).toString()}` : '';
}

/** Puts `link` on the address in place of the one there. Not once another page is open: that address is its own. */
function setLink(link: string): void {
  if (location.search && location.search !== link && location.pathname === '/gradebook')
    history.replaceState(history.state, '', `/gradebook${link}`);
}

/** So the class opens afresh next time. */
export const dropLink = (): void => setLink('');

/** The address keeps the link, for a reload, until the teacher looks at another class or at other students or work. Its
    students and its competency go by the ids they have now. */
export function useLink(classId: ClassId, link: Link, { students, assessments }: Filters): void {
  const written = addressOf(link);
  const { students: who, section } = link;
  const now = useDoor(() =>
    addressOf({ ...link, students: who && studentsNow(who), section: section && sectionNow(section) }),
  );
  useEffect(() => {
    if (now !== written) setLink(now);
  }, [now, written]);
  const leave = useEffectEvent(() => {
    if (isFor(link, classId)) dropLink();
  });
  useEffect(() => () => leave(), [classId, students, assessments]);
}
