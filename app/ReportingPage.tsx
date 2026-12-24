import { useLocation, useNavigate } from '@tanstack/react-router';
import { useContext, useEffect, useEffectEvent, useState } from 'react';
import { readClass } from '../data-api/classes.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { loadAnswers } from '../data-api/commentVoice.ts';
import { loadAttendance } from '../data-api/commentSaved.ts';
import { loadCommentEngine } from '../data-api/commentEngine.ts';
import { loadOwn } from '../data-api/ownSentences.ts';
import { readReportRoster } from '../data-api/reportRoster.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { keepLastStudent, showReport } from '../data-api/reportComments.ts';
import type { Student } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { emptyOf, NO_STUDENTS } from '../features/reporting/model/empty.ts';
import { LABELS } from '../features/reporting/model/labels.ts';
import { lookOf } from '../features/reporting/model/look.ts';
import { besideOf, studentAsked } from '../features/reporting/model/page.ts';
import { useTold } from '../features/grader/web/useTold.ts';
import type { ReportingTab } from '../features/reporting/web/Reporting.tsx';
import { Reporting } from '../features/reporting/web/Reporting.tsx';
import { useWriteComments } from '../features/reporting/web/useWriteComments.ts';
import type { Ways } from '../features/reporting/web/WriteComments.tsx';
import { NoStudent, WriteComments } from '../features/reporting/web/WriteComments.tsx';
import { EditStudent } from '../features/student/web/EditStudent.tsx';
import { Said } from '../features/student/web/Said.tsx';
import { NotBuilt } from './NotBuilt.tsx';
import { CLASS_SETTINGS_PAGE, REPORTING_PAGE, reportingAt, studentAt } from './pages.ts';
import { useGrading } from './useGrading.tsx';
import { useLookFilter } from './useLookFilter.tsx';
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
  const student = page.shown?.student.id;
  const at = reportingAt(classId, tab, tab === 'questionnaire' ? student : undefined);
  const settle = useEffectEvent(() => {
    if (!page.isSettled || page.hasCourses) return;
    if (REPORTING_PAGE + asks !== at) go(at);
    if (student) keepLastStudent(classId, student);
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
  return <Comments classId={classId} page={page} go={go} onTab={onTab} />;
}

/** Write Comments, with the Grader over it. */
function Comments(props: {
  readonly classId: ClassId;
  readonly page: ReturnType<typeof useWriteComments>;
  readonly go: (href: string) => void;
  readonly onTab: (tab: ReportingTab) => void;
}) {
  const { classId, page } = props;
  const student = page.shown?.student;
  useLoaded(classId);
  const telling = useTold();
  const { box, grade } = useGrading(classId, telling);
  const { isNarrowed } = useLookFilter();
  const [isEditing, setIsEditing] = useState(false);
  const openStudent = (id: StudentId) => props.go(reportingAt(classId, 'questionnaire', id));
  /** The next in the list as it is now, with nobody it hides. */
  const beside = (isDown: boolean) => {
    const students = readReportRoster(classId, page.report);
    const at = students.findIndex(({ id }) => id === student?.id);
    const isIn = (studentId: StudentId) => !isNarrowed || lookOf({ classId, studentId, report: page.report }) !== '';
    return besideOf(students, at, isIn)[isDown ? 'below' : 'above'];
  };
  return (
    <>
      <WriteComments
        classId={classId}
        page={page}
        ways={{ ...waysFor(classId, student?.id), editStudent: () => setIsEditing(true) }}
        onStudent={openStudent}
        beside={beside}
        onTab={props.onTab}
        openGrader={(assessmentId, opener) =>
          student &&
          grade({
            assessmentId,
            students: [student],
            row: 0,
            from: opener.getBoundingClientRect(),
            onClosed: () => opener.focus({ preventScroll: true }),
          })
        }
      />
      {box}
      {student && <Editing classId={classId} student={student} isOpen={isEditing} onOpen={setIsEditing} />}
    </>
  );
}

/** The Student page's box, over this one. A change shows in the list and the comment at once. */
const Editing = (props: {
  readonly classId: ClassId;
  readonly student: Student;
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
}) => (
  <Said key={props.student.id}>
    <EditStudent
      {...props}
      studentId={props.student.id}
      name={props.student.name}
      shortName={props.student.shortName}
    />
  </Said>
);

const waysFor = (classId: ClassId, student: StudentId | undefined): Omit<Ways, 'editStudent'> => ({
  dashboard: student ? studentAt(classId, student) : '',
  questionnaires: `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage: 'questionnaires', class: classId }).toString()}`,
});

/** What only this page needs, asked for as it opens: the sentences, the students' answers, their attendance and the
    teacher's own bank. The page is drawn again as each comes in. */
function useLoaded(classId: ClassId): void {
  useEffect(() => {
    for (const asked of [loadCommentEngine(), loadOwn(), loadAnswers(classId), loadAttendance(classId)]) {
      asked.catch(reportError);
    }
  }, [classId]);
}
