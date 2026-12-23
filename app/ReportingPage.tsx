import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { readClass } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId, readClassState } from '../data-api/open.ts';
import { keepLastStudent, readHasCourses, readLastStudent, showReport } from '../data-api/reportComments.ts';
import { readRoster } from '../data-api/roster.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { LABELS } from '../features/reporting/model/labels.ts';
import { Reporting } from '../features/reporting/web/Reporting.tsx';
import { WriteComments } from '../features/reporting/web/WriteComments.tsx';
import { NotBuilt } from './NotBuilt.tsx';
import { REPORTING_PAGE, reportingAt, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** Reporting. The address says the class, the tab and the student, so a reload or a saved link opens the same one. */
export function ReportingPage() {
  useTitle('FullVision — Reporting');
  // Null once the teacher has gone to another page, while this one is still being put away.
  const asks = useLocation({ select: ({ pathname, searchStr }) => (pathname === REPORTING_PAGE ? searchStr : null) });
  const classId = useDoor(openClassId);
  const isOpening = useClassAsked(new URLSearchParams(asks ?? '').get('course'), classId);
  return asks !== null && classId && !isOpening && <OfClass key={classId} classId={classId} asks={asks} />;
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
  const hasCourses = useDoor(() => readHasCourses(classId));
  const state = useDoor(() => readClassState(classId));
  const students = useDoor(() => readRoster(classId));
  // Until the whole list is here, nobody else opens in place of the one asked for.
  const asked = link.get('student') ?? readLastStudent(classId);
  const student = students.find(({ id }) => id === asked) ?? (state === 'coming' ? undefined : students[0]);
  const at = reportingAt(classId, tab, tab === 'questionnaire' ? student?.id : undefined);
  const settle = useEffectEvent(() => {
    if (state !== 'here' || hasCourses) return;
    if (REPORTING_PAGE + asks !== at) go(at);
    if (student) keepLastStudent(classId, student.id);
  });
  useEffect(() => settle(), [state, asks, at]);
  // Another visit opens on now's report again.
  useEffect(() => () => showReport(classId, null), [classId]);

  if (hasCourses) return <NotBuilt path={REPORTING_PAGE} name={LABELS.severalCourses} asks={{ tab }} />;
  if (tab === 'progress')
    return (
      <Reporting tab={tab} onTab={onTab}>
        <NotBuilt path={REPORTING_PAGE} name={LABELS.printReports} asks={{ tab }} />
      </Reporting>
    );
  return (
    <WriteComments
      classId={classId}
      students={students}
      student={student}
      state={state}
      todayPage={todayAt(at)}
      dashboard={todayAt('/student', { id: student?.id ?? '', course: classId })}
      onStudent={id => go(reportingAt(classId, 'questionnaire', id))}
      onTab={onTab}
    />
  );
}
