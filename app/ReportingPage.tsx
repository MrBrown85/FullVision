import { useLocation, useNavigate } from '@tanstack/react-router';
import { useContext, useEffect, useEffectEvent, useState } from 'react';
import { readClass } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { keepLastStudent, showReport } from '../data-api/reportComments.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { emptyOf, NO_STUDENTS } from '../features/reporting/model/empty.ts';
import { LABELS } from '../features/reporting/model/labels.ts';
import { studentAsked } from '../features/reporting/model/page.ts';
import { Reporting } from '../features/reporting/web/Reporting.tsx';
import { useWriteComments } from '../features/reporting/web/useWriteComments.ts';
import { NoStudent, WriteComments } from '../features/reporting/web/WriteComments.tsx';
import { NotBuilt } from './NotBuilt.tsx';
import { REPORTING_PAGE, reportingAt, todayAt } from './pages.ts';
import { ListOver } from './useRosterPanel.ts';
import { useTitle } from './useTitle.ts';

/** Reporting. The address says the class, the tab and the student, so a reload or a saved link opens the same one. */
export function ReportingPage() {
  useTitle('FullVision — Reporting');
  // Null once the teacher has gone to another page, while this one is still being put away.
  const asks = useLocation({ select: ({ pathname, searchStr }) => (pathname === REPORTING_PAGE ? searchStr : null) });
  const classId = useDoor(openClassId);
  const isOpening = useClassAsked(new URLSearchParams(asks ?? '').get('course'), classId);
  if (asks === null || !classId) return null;
  if (isOpening) return <NoStudent empty={emptyOf('coming', NO_STUDENTS)} />;
  return <OfClass key={classId} classId={classId} asks={asks} />;
}

/** A link to another of the teacher's classes opens it, once: a class picked after that is the one to show, and the
    address follows it. True until it is open. */
function useClassAsked(course: string | null, open: ClassId | null): boolean {
  const [answered, setAnswered] = useState<string | null>(null);
  if (course && course === open && course !== answered) setAnswered(course);
  const wanted = course && course !== open && course !== answered ? toClassId(course) : null;
  const opening = wanted && readClass(wanted) ? wanted : null;
  useEffect(() => {
    if (opening) openClass(opening).catch(reportError);
  }, [opening]);
  return opening !== null;
}

function OfClass({ classId, asks }: { readonly classId: ClassId; readonly asks: string }) {
  const link = new URLSearchParams(asks);
  const tab = link.get('tab') === 'progress' ? 'progress' : 'questionnaire';
  const navigate = useNavigate();
  const go = (href: string) => void navigate({ href, replace: true }).catch(reportError);
  const onTab = (next: typeof tab) => go(reportingAt(classId, next));
  const asked = studentAsked(classId, link.get('course') ?? '', link.get('student') ?? '');
  const page = useWriteComments(classId, asked);
  const student = page.shown?.student;
  const at = reportingAt(classId, tab, tab === 'questionnaire' ? student?.id : undefined);
  const settle = useEffectEvent(() => {
    if (!page.isSettled || page.hasCourses) return;
    if (REPORTING_PAGE + asks !== at) go(at);
    if (student) keepLastStudent(classId, student.id);
  });
  useEffect(() => settle(), [page.isSettled, asks, at]);
  const openList = useEffectEvent(useContext(ListOver));
  useEffect(() => {
    if (page.isMissing && !page.hasCourses && tab === 'questionnaire') openList();
  }, [page.isMissing, page.hasCourses, tab, asked]);
  // Another visit opens on now's report again.
  useEffect(() => () => showReport(classId, null), [classId]);

  if (page.hasCourses) return <NotBuilt path={REPORTING_PAGE} name={LABELS.severalCourses} asks={{ tab }} />;
  if (tab === 'progress')
    return (
      <Reporting tab={tab} onTab={onTab}>
        <NotBuilt path={REPORTING_PAGE} name={LABELS.printReports} asks={{ tab }} />
      </Reporting>
    );
  return (
    <WriteComments
      classId={classId}
      page={page}
      todayPage={todayAt(at)}
      dashboard={todayAt('/student', { id: student?.id ?? '', course: classId })}
      onStudent={id => go(reportingAt(classId, 'questionnaire', id))}
      onTab={onTab}
    />
  );
}
