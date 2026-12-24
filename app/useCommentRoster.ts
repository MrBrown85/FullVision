import { useLocation } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { readComments, readHasCourses, readReportShown } from '../data-api/reportComments.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { noteOf } from '../features/reporting/model/comments.ts';
import { isLookDue, lookOf, workOutLook } from '../features/reporting/model/look.ts';
import { REPORTING_PAGE, reportingAt } from './pages.ts';
import { useLookFilter } from './useLookFilter.tsx';

/** Between one student's look and the next, so the page can answer a press. */
const REST = 30;

/** On Write Comments, the student list opens each student's comment and says where it stands, in place of the grades.
    Null on every other page. */
export function useCommentRoster(classId: ClassId) {
  const asks = useLocation({ select: ({ pathname, searchStr }) => (pathname === REPORTING_PAGE ? searchStr : null) });
  const link = new URLSearchParams(asks ?? '');
  const isHere = asks !== null && link.get('tab') !== 'progress';
  const comments = useDoor(() =>
    isHere && !readHasCourses(classId) ? readComments(classId, readReportShown(classId)) : null,
  );
  const { isNarrowed, narrow } = useLookFilter();
  const report = useDoor(() => readReportShown(classId));
  const ids = comments?.map(({ studentId }) => studentId) ?? [];
  useLooks(classId, report, ids);
  if (!comments) return null;
  const lookAt = (studentId: StudentId) => lookOf({ classId, studentId, report });
  const looks = new Set(ids.filter(lookAt));
  const shown = link.get('student');
  return {
    shown,
    notes: new Map(comments.map(comment => [comment.studentId, noteOf(comment, lookAt(comment.studentId))])),
    at: (student: StudentId) => reportingAt(classId, 'questionnaire', student),
    all: ids.length,
    looks: looks.size,
    isNarrowed,
    narrow,
    isIn: (student: StudentId) => !isNarrowed || looks.has(student) || student === shown,
  };
}

/** Works out who needs a look, a student at a time once the page is drawn. */
function useLooks(classId: ClassId, report: number, ids: readonly StudentId[]): void {
  const [, setDone] = useState(0);
  const due = useDoor(() => ids.find(studentId => isLookDue({ classId, studentId, report })) ?? null);
  useEffect(() => {
    if (!due) return undefined;
    const timer = setTimeout(() => {
      workOutLook({ classId, studentId: due, report });
      setDone(done => done + 1);
    }, REST);
    return () => clearTimeout(timer);
  });
}
