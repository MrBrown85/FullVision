import { useLocation } from '@tanstack/react-router';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { readComments, readHasCourses, readReportShown } from '../data-api/reportComments.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { noteOf } from '../features/reporting/model/comments.ts';
import { REPORTING_PAGE, reportingAt } from './pages.ts';

/** On Write Comments, the student list opens each student's comment and says where it stands, in place of the grades.
    Null on every other page. */
export function useCommentRoster(classId: ClassId) {
  const asks = useLocation({ select: ({ pathname, searchStr }) => (pathname === REPORTING_PAGE ? searchStr : null) });
  const link = new URLSearchParams(asks ?? '');
  const isHere = asks !== null && link.get('tab') !== 'progress';
  const comments = useDoor(() =>
    isHere && !readHasCourses(classId) ? readComments(classId, readReportShown(classId)) : null,
  );
  return (
    comments && {
      shown: link.get('student'),
      notes: new Map(comments.map(comment => [comment.studentId, noteOf(comment)])),
      at: (student: StudentId) => reportingAt(classId, 'questionnaire', student),
    }
  );
}
