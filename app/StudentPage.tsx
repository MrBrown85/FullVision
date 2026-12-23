import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useLayoutEffect } from 'react';
import { may } from '../data-api/access.ts';
import { readObservationsState } from '../data-api/classObservations.ts';
import { readClass, readTermShown, showTerm } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Student } from '../features/student/web/Student.tsx';
import { Failed } from './Failed.tsx';
import { Notice, OPEN_TODAY } from './NotBuilt.tsx';
import css from './NotBuilt.module.css';
import { STUDENT_PAGE, studentAt, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The student the address names. A link to one in another class opens that class first. */
export function StudentPage() {
  const link = new URLSearchParams(useLocation({ select: ({ searchStr }) => searchStr }));
  const open = useDoor(openClassId);
  const course = link.get('course');
  const classId = course ? toClassId(course) : open;
  const isOurs = classId !== null && may(classId, 'view');
  // An archived class is never the open one (shared/data-course-list.ts, getActiveCourse).
  const isArchived = useDoor(() => isOurs && readClass(classId)?.archived === true);
  const opens = isOurs && !isArchived ? classId : null;
  useEffect(() => {
    if (opens && opens !== openClassId()) openClass(opens).catch(reportError);
  }, [opens]);
  if (!isOurs) return <NoStudent />;
  if (isArchived) {
    const text = 'This class is archived. Archived classes aren’t in the new FullVision yet.';
    return <Notice text={text} way={OPEN_TODAY} href={todayAt(STUDENT_PAGE, Object.fromEntries(link))} />;
  }
  return classId === open ? <OfClass key={classId} classId={classId} link={link} /> : <Coming />;
}

const Coming = () => (
  <p className={css['box']} role="status">
    Opening the class…
  </p>
);

function OfClass({ classId, link }: { readonly classId: ClassId; readonly link: URLSearchParams }) {
  const navigate = useNavigate();
  const go = (href: string, replace: boolean) => void navigate({ href, replace }).catch(reportError);
  const state = useDoor(() => readObservationsState(classId));
  const id = link.get('id');
  const student = useDoor(() => readStudents(classId, 'lastName')).find(each => each.id === id);
  useTitle(`FullVision — ${student?.name ?? 'Student'}`);
  useLayoutEffect(() => {
    // Every figure here is the year so far, whatever report was in view.
    if (readTermShown(classId) !== null) showTerm(classId, null);
  }, [classId]);
  if (!student && state === 'coming') return <Coming />;
  if (!student && state === 'failed')
    return <Failed title="This Class Didn’t Load">Check your internet connection. Nothing you saved is lost.</Failed>;
  if (!student) return <NoStudent />;
  const asks = { course: classId, id: student.id };
  const observation = link.get('ob') ?? '';
  return (
    <Student
      classId={classId}
      student={student}
      link={{ tab: link.get('tab') ?? '', observation }}
      dashboard="/dashboard"
      commentsPage={todayAt('/reports', { course: classId, tab: 'questionnaire', student: student.id })}
      onTab={tab => go(studentAt(classId, student.id, tab), true)}
      onStudent={(next, tab) => go(studentAt(classId, next, tab), false)}
    >
      {tab => (
        <Notice
          text="This tab isn’t in the new FullVision yet."
          way={OPEN_TODAY}
          href={todayAt(STUDENT_PAGE, { ...asks, tab, ...(observation && { ob: observation }) })}
        />
      )}
    </Student>
  );
}

const NoStudent = () => (
  <Notice
    title="Student not found"
    text="This student may have been removed or the link is outdated."
    way="Back to Dashboard"
    href="/dashboard"
  />
);
