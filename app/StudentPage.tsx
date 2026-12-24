import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useState } from 'react';
import { rowKeyOf } from '../data-api/changes.ts';
import { showYear } from '../data-api/classes.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { toClassId, toStudentId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { trySavingAgain } from '../data-api/saving.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { LABELS } from '../features/student/model/labels.ts';
import { readStudentPage } from '../features/student/model/page.ts';
import type { StudentPageRead, StudentPageShown } from '../features/student/model/page.ts';
import { Said } from '../features/student/web/Said.tsx';
import { Student } from '../features/student/web/Student.tsx';
import { TabPart } from '../features/student/web/TabPart.tsx';
import { WaysContext } from '../features/student/web/ways.ts';
import { LABELS as SHARED } from '../ui/labels.ts';
import { Failed } from './Failed.tsx';
import { Notice } from './NotBuilt.tsx';
import { Opening } from './Opening.tsx';
import { studentAt, todayAt } from './pages.ts';
import { useStudentWays } from './useStudentWays.tsx';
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
  const observation = props.link.get('ob') ?? '';
  const [hadWork, setHadWork] = useState(false);
  const link = { tab: props.link.get('tab') ?? '', observation, hadWork };
  const page = useDoor(() => readStudentPage(props.classNamed, props.studentId, link));
  const { classId, state, today, shown } = page;
  if (shown?.figures.work && !hadWork) setHadWork(true);
  useOpened(classId, state !== 'notFound' && state !== 'archived', shown !== null);
  useTitle(`FullVision — ${shown?.student.name ?? LABELS.student}`);
  if (state === 'notFound') return <NoStudent />;
  if (state === 'archived') {
    return <Notice text={LABELS.archived} way={LABELS.openToday} href={todayAt(today)} />;
  }
  if (state === 'failed') {
    return (
      <Failed title={SHARED.classFailed} onTryAgain={trySavingAgain}>
        {SHARED.classFailedWhy}
      </Failed>
    );
  }
  if (!shown) return <Opening />;
  return <Found page={page} shown={shown} observation={observation} />;
}

/** The page itself, and what opens over it. */
function Found(props: {
  readonly page: StudentPageRead;
  readonly shown: StudentPageShown;
  /** The one the link names, '' for none. */
  readonly observation: string;
}) {
  const { page, shown, observation } = props;
  const navigate = useNavigate();
  const { classId, notice } = page;
  const { ways, boxes } = useStudentWays(classId, shown.student, notice === null);
  const go = (href: string) => void navigate({ href }).catch(reportError);
  return (
    <WaysContext value={ways}>
      <Said>
        <Student
          page={page}
          shown={shown}
          dashboard="/dashboard"
          todayAt={todayAt}
          onStudent={next => go(studentAt(classId, next, shown.tab))}
        >
          <TabPart
            key={rowKeyOf(shown.student.id)}
            tab={shown.tab}
            sent={shown.figures.sent}
            observation={observation}
          />
        </Student>
      </Said>
      {boxes}
    </WaysContext>
  );
}

const NoStudent = () => (
  <Notice title={LABELS.notFound} text={LABELS.notFoundWhy} way={LABELS.toDashboard} href="/dashboard" />
);
