import { useEffect } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { openClass } from '../../../data-api/open.ts';
import type { Filters } from '../model/filters.ts';
import type { Link } from '../model/link.ts';
import { isFor } from '../model/link.ts';

/** What the page's address asks for. */
export function readLink(): Link {
  const asks = new URLSearchParams(location.search);
  return {
    course: asks.get('course'),
    students: asks.get('students'),
    assessments: asks.get('assessments'),
    section: asks.get('section'),
  };
}

/** Takes the link off the address, so the class opens afresh next time. Not once another page is open: that address is
    its own. */
function dropLink(): void {
  if (location.search && location.pathname === '/gradebook') history.replaceState(history.state, '', '/gradebook');
}

/** Opens the class a link names. The address keeps the link, for a reload, until the teacher looks at another class or
    at other students or work. */
export function useLink(classId: ClassId, { students, assessments }: Filters): void {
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
