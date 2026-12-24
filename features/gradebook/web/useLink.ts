import { useEffect } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { openClass } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Filters } from '../model/filters.ts';
import type { Link } from '../model/link.ts';
import { isFor, sectionNow, studentsNow } from '../model/link.ts';

/** The address's link, with the ids its students and its competency go by now. As it was written when none is renamed. */
function linkNow(): string {
  const asks = new URLSearchParams(location.search);
  const written = String(asks);
  const [students, section] = [asks.get('students'), asks.get('section')];
  if (students) asks.set('students', studentsNow(students));
  if (section) asks.set('section', sectionNow(section));
  return String(asks) === written ? location.search : `?${asks}`;
}

/** What the page's address asks for. */
export function readLink(): Link {
  const asks = new URLSearchParams(linkNow());
  return {
    course: asks.get('course'),
    students: asks.get('students'),
    assessments: asks.get('assessments'),
    section: asks.get('section'),
  };
}

/** Puts `link` on the address in place of the one there. Not once another page is open: that address is its own. */
function setLink(link: string): void {
  if (location.search && location.search !== link && location.pathname === '/gradebook')
    history.replaceState(history.state, '', `/gradebook${link}`);
}

/** So the class opens afresh next time. */
const dropLink = () => setLink('');

/** Opens the class a link names. The address keeps the link, for a reload, until the teacher looks at another class or
    at other students or work. */
export function useLink(classId: ClassId, { students, assessments }: Filters): void {
  const now = useDoor(linkNow);
  useEffect(() => setLink(now), [now]);
  useEffect(() => {
    const link = readLink();
    if (!link.course || isFor(link, classId)) return;
    openClass(toClassId(link.course))
      // Not one of this teacher's, or another was picked first.
      .then(isOpen => isOpen || dropLink())
      .catch(reportError);
  }, [classId]);
  useEffect(
    () => () => {
      if (isFor(readLink(), classId)) dropLink();
    },
    [classId, students, assessments],
  );
}
