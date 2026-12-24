import { useLocation } from '@tanstack/react-router';
import type { ClassId } from '../data-api/ids.ts';
import { readHasCourses, readReportShown } from '../data-api/reportComments.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { REPORTING_PAGE } from './pages.ts';

/** The report Reporting is on, which the class list's grades go up to. Null beside every other page, whose grades are the
    year so far. */
export function useReportBeside(classId: ClassId): number | null {
  const isHere = useLocation({ select: ({ pathname }) => pathname === REPORTING_PAGE });
  return useDoor(() => (isHere && !readHasCourses(classId) ? readReportShown(classId) : null));
}
