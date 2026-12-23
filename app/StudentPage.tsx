import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useLayoutEffect } from 'react';
import { may } from '../data-api/access.ts';
import { readObservationsState } from '../data-api/classObservations.ts';
import { readTermShown, showTerm } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Student } from '../features/student/web/Student.tsx';
import { Failed } from './Failed.tsx';
import { NotYet } from './NotBuilt.tsx';
import css from './NotBuilt.module.css';
import { studentAt, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The student the address names. A link to one in another class opens that class first. */
export function StudentPage() {
  const link = new URLSearchParams(useLocation({ select: ({ searchStr }) => searchStr }));
  const open = useDoor(openClassId);
  const course = link.get('course');
  const classId = course ? toClassId(course) : open;
  useEffect(() => {
    // Asked of a new address alone: a class picked in the list is on its way to its Dashboard.
    if (classId && classId !== openClassId()) openClass(classId).catch(reportError);
  }, [classId]);
  if (!classId || !may(classId, 'view')) return <NoStudent />;
  return classId === open && <OfClass classId={classId} link={link} />;
}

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
  if (!student && state === 'coming') return null;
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
        <NotYet what="tab" href={todayAt('/student', { ...asks, tab, ...(observation && { ob: observation }) })} />
      )}
    </Student>
  );
}

function NoStudent() {
  return (
    <section className={css['box']}>
      <h1 className={css['title']}>Student not found</h1>
      <p className={css['text']}>This student may have been removed or the link is outdated.</p>
      <a className={css['link']} href="/dashboard">
        Back to Dashboard
      </a>
    </section>
  );
}
