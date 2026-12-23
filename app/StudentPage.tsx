import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useState } from 'react';
import { showYear } from '../data-api/classes.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { toClassId, toStudentId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { LABELS } from '../features/student/model/labels.ts';
import { readStudentPage } from '../features/student/model/page.ts';
import { Student } from '../features/student/web/Student.tsx';
import { Failed } from './Failed.tsx';
import { Notice } from './NotBuilt.tsx';
import { Opening } from './Opening.tsx';
import { STUDENT_PAGE, studentAt, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The student the address names. A link to one in another class opens that class first. */
export function StudentPage() {
  const link = new URLSearchParams(useLocation({ select: ({ searchStr }) => searchStr }));
  const open = useDoor(openClassId);
  const [course, id] = [link.get('course'), link.get('id')];
  const classId = course ? toClassId(course) : open;
  if (!classId || !id) return <NoStudent />;
  return <OfClass key={classId} classNamed={classId} studentId={toStudentId(id)} link={link} />;
}

/** Opens the class, once: another picked while this page is up is on its way to its own page. Then it is the year so far,
 * before it is drawn, so no term's figures show first. */
function useOpened(classId: ClassId, mayOpen: boolean, isShown: boolean) {
  useEffect(() => {
    if (mayOpen && classId !== openClassId()) openClass(classId).catch(reportError);
  }, [mayOpen, classId]);
  useLayoutEffect(() => {
    if (isShown) showYear(classId);
  }, [isShown, classId]);
}

function OfClass(props: {
  readonly classNamed: ClassId;
  readonly studentId: StudentId;
  readonly link: URLSearchParams;
}) {
  const navigate = useNavigate();
  const go = (href: string, replace: boolean) => void navigate({ href, replace }).catch(reportError);
  const observation = props.link.get('ob') ?? '';
  const [hadWork, setHadWork] = useState(false);
  const link = { tab: props.link.get('tab') ?? '', observation, hadWork };
  const { classId, state, shown } = useDoor(() => readStudentPage(props.classNamed, props.studentId, link));
  if (shown?.figures.work && !hadWork) setHadWork(true);
  useOpened(classId, state !== 'notFound' && state !== 'archived', shown !== null);
  useTitle(`FullVision — ${shown?.student.name ?? LABELS.student}`);
  if (state === 'notFound') return <NoStudent />;
  if (state === 'archived') {
    return (
      <Notice
        text={LABELS.archived}
        way={LABELS.openToday}
        href={todayAt(STUDENT_PAGE, Object.fromEntries(props.link))}
      />
    );
  }
  if (state === 'failed') return <Failed title={LABELS.failed}>{LABELS.failedWhy}</Failed>;
  if (!shown) return <Opening />;
  const { id } = shown.student;
  const asks = { course: classId, id };
  return (
    <Student
      classId={classId}
      shown={shown}
      dashboard="/dashboard"
      commentsPage={todayAt('/reports', { course: classId, tab: 'questionnaire', student: id })}
      todayPage={todayAt(STUDENT_PAGE, asks)}
      onTab={tab => go(studentAt(classId, id, tab), true)}
      onStudent={next => go(studentAt(classId, next, shown.tab), false)}
    >
      <Notice
        text={LABELS.notBuilt}
        way={LABELS.openToday}
        href={todayAt(STUDENT_PAGE, { ...asks, tab: shown.tab, ...(observation && { ob: observation }) })}
      />
    </Student>
  );
}

const NoStudent = () => (
  <Notice title={LABELS.notFound} text={LABELS.notFoundWhy} way={LABELS.toDashboard} href="/dashboard" />
);
