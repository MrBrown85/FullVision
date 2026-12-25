import { useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { useContext, useEffect, useEffectEvent, useState } from 'react';
import { readClass } from '../data-api/classes.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { loadAnswers } from '../data-api/commentVoice.ts';
import { loadAttendance } from '../data-api/commentSaved.ts';
import { loadCommentEngine } from '../data-api/commentEngine.ts';
import { loadOwn } from '../data-api/ownSentences.ts';
import { readReportRoster } from '../data-api/reportRoster.ts';
import { openClassId } from '../data-api/open.ts';
import { keepLastStudent, keepLastTab, readLastTab, showReport } from '../data-api/reportComments.ts';
import type { Student } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { emptyOf, NO_STUDENTS } from '../features/reporting/model/empty.ts';
import { lookOf } from '../features/reporting/model/look.ts';
import { besideOf, studentAsked } from '../features/reporting/model/page.ts';
import { useTold } from '../features/grader/web/useTold.ts';
import type { ReportingTab } from '../features/reporting/web/Reporting.tsx';
import { useWriteComments } from '../features/reporting/web/useWriteComments.ts';
import type { Ways } from '../features/reporting/web/WriteComments.tsx';
import { NoStudent, WriteComments } from '../features/reporting/web/WriteComments.tsx';
import { EditStudent } from '../features/student/web/EditStudent.tsx';
import { Said } from '../features/student/web/Said.tsx';
import { PrintTab } from './PrintTab.tsx';
import { REPORTING_PAGE, reportingAt, settingsAt, studentAt } from './pages.ts';
import { useGrading } from './useGrading.tsx';
import { useLinkedClass } from './useLinkedClass.ts';
import { useLookFilter } from './useLookFilter.tsx';
import { ListOver } from './useRosterPanel.ts';
import { useTitle } from './useTitle.ts';

/** Reporting. The address says the class, the tab and the student, so a reload or a saved link opens the same one. */
export function ReportingPage() {
  useTitle('FullVision — Reporting');
  const link = useSearch({ from: `/frame${REPORTING_PAGE}` });
  // Not once the teacher has gone to another page, while this one is still being put away.
  const isHere = useLocation({ select: ({ pathname }) => pathname === REPORTING_PAGE });
  const classId = useDoor(openClassId);
  const isOpening = useClassAsked(link.course, classId);
  if (!isHere || !classId) return null;
  if (isOpening) return <NoStudent empty={emptyOf('coming', NO_STUDENTS)} />;
  return <OfClass key={classId} classId={classId} link={link} />;
}

/** A link to another of the teacher's classes opens it, once: a class picked after that is the one to show, and the
    address follows it. True until it is open. */
function useClassAsked(course: ClassId | undefined, open: ClassId | null): boolean {
  const [answered, setAnswered] = useState<ClassId | null>(null);
  if (course && course === open && course !== answered) setAnswered(course);
  const wanted = course && course !== open && course !== answered ? course : null;
  const opening = wanted && readClass(wanted) ? wanted : null;
  useLinkedClass(opening);
  return opening !== null;
}

interface Linked {
  readonly course?: ClassId | undefined;
  readonly tab?: 'questionnaire' | 'progress' | undefined;
  readonly student?: StudentId | undefined;
}

function OfClass({ classId, link }: { readonly classId: ClassId; readonly link: Linked }) {
  // An address with no tab is the bar's own link: back where the teacher was.
  const tab = link.tab ?? readLastTab();
  useEffect(() => keepLastTab(tab), [tab]);
  const navigate = useNavigate();
  const go = (href: string) => void navigate({ href, replace: true }).catch(reportError);
  const onTab = (next: typeof tab) => go(reportingAt(classId, next));
  const asked = studentAsked(classId, link.course ?? '', link.student ?? '');
  const page = useWriteComments(classId, asked);
  const student = page.shown?.student.id;
  const at = reportingAt(classId, tab, tab === 'questionnaire' ? student : undefined);
  const written = link.course && link.tab && reportingAt(link.course, link.tab, link.student);
  const settle = useEffectEvent(() => {
    if (!page.isSettled) return;
    if (written !== at) go(at);
    if (student) keepLastStudent(classId, student);
  });
  useEffect(() => settle(), [page.isSettled, written, at]);
  const openList = useEffectEvent(useContext(ListOver));
  useEffect(() => {
    if (page.isMissing && tab === 'questionnaire') openList();
  }, [page.isMissing, tab, asked]);
  // Another visit opens on now's report again.
  useEffect(() => () => showReport(classId, null), [classId]);

  if (tab === 'progress') {
    const onWrite = (id: StudentId) => go(reportingAt(classId, 'questionnaire', id));
    return <PrintTab classId={classId} onTab={onTab} onWrite={onWrite} />;
  }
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
  questionnaires: settingsAt(classId, 'questionnaires'),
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
