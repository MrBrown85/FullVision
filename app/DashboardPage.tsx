import { useLocation, useNavigate } from '@tanstack/react-router';
import { use, useEffect, useEffectEvent, useLayoutEffect } from 'react';
import type { StudentQuestion } from '../data-api/asking.ts';
import { firstIdOf } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { leaveArchived, openClass, openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import type { Ways } from '../features/dashboard/web/Dashboard.tsx';
import { Dashboard } from '../features/dashboard/web/Dashboard.tsx';
import type { RowActs } from '../features/dashboard/web/MiddleRow.tsx';
import type { PicksKept } from '../features/dashboard/web/usePicks.ts';
import { usePicks } from '../features/dashboard/web/usePicks.ts';
import { useTold } from '../features/grader/web/useTold.ts';
import { handedFiles } from './handedFiles.ts';
import { Opening } from './Opening.tsx';
import { ADD_WORK_PAGE, CLASS_SETTINGS_PAGE, NEW_ASSESSMENT_PAGE, quizAt, reportingAt, studentAt } from './pages.ts';
import { ListOpen } from './useRosterPanel.ts';
import { useGrading } from './useGrading.tsx';
import { ShownClass } from './useShownClass.ts';
import { useTitle } from './useTitle.ts';

/** The Dashboard of the open class. */
export function DashboardPage() {
  const classId = use(ShownClass);
  const isAsked = useAddress();
  const kept = usePicks();
  useTitle('FullVision — Dashboard');
  useLayoutEffect(() => {
    if (!isAsked) leaveArchived();
  }, [isAsked, classId]);
  if (isAsked) return <Opening />;
  return classId && <ClassDashboard key={firstIdOf(classId)} classId={classId} {...kept} />;
}

/** Opens the class the address names, then takes it off. True until that is done. */
function useAddress(): boolean {
  // On the way to another page the address is already that page's.
  const asked = useLocation({ select: ({ pathname, searchStr }) => (pathname === '/dashboard' ? searchStr : '') });
  const course = new URLSearchParams(asked).get('course');
  const navigate = useNavigate();
  useEffect(() => {
    if (!course) return;
    const opening = course === openClassId() ? Promise.resolve(true) : openClass(toClassId(course));
    const here = location.href;
    opening
      .catch(reportError)
      // Not once another page is open: that address is its own.
      .then(() => (location.href === here ? navigate({ to: '/dashboard', search: {}, replace: true }) : undefined))
      .catch(reportError);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the class it opens is no reason to ask again
  }, [course]);
  return course !== null;
}

const waysFrom = (course: ClassId): Ways => ({
  gradebook: '/gradebook',
  narrowedTo: (students, assessments) =>
    `/gradebook?${new URLSearchParams({ course, students: students.join(), assessments: assessments.join() })}`,
  toGrade: `/assignments?${new URLSearchParams({ course, show: 'tograde' })}`,
  settingsOf: id => `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage: 'details', class: id })}`,
  settings: `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage: 'details', class: course })}`,
  addStudents: `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage: 'students', class: course })}`,
  writeComments: reportingAt(course, 'questionnaire'),
  assignments: '/assignments',
  workWall: open => `/assignments?${new URLSearchParams({ course, open, wall: '1' })}`,
  groups: open => `/assignments?${new URLSearchParams({ course, open, groups: '1' })}`,
  quiz: open => quizAt(course, open),
  assignment: open => `/assignments?${new URLSearchParams({ course, open })}`,
  onCompetency: (section, students) =>
    `/gradebook?${new URLSearchParams({ course, section, ...(students.length && { students: students.join() }) })}`,
  newAssessment: competencies => `${NEW_ASSESSMENT_PAGE}?${new URLSearchParams({ course, competencies })}`,
  bulletins: asks => `/bulletins?${new URLSearchParams({ course, ...asks })}`,
  studentPageSettings: `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage: 'student-page', class: course })}`,
  student: (id, tab) => studentAt(course, id, tab),
});

/** The question whose class is on its way: the grader opens on it once the class is here. */
let toAnswer: StudentQuestion | null = null;

/** What a press on the page opens: the Grader over it, or another page. */
function useOpens(classId: ClassId) {
  const { box, grade } = useGrading(classId, useTold());
  const navigate = useNavigate();
  const go = (href: string) => void navigate({ href }).catch(reportError);
  const onGrade: RowActs['onGrade'] = ({ assessmentId, studentId, studentIds, run }, from) => {
    const byId = new Map(readStudents(classId, 'lastName').map(student => [student.id, student]));
    const students = studentIds.flatMap(id => byId.get(id) ?? []);
    grade({
      assessmentId,
      students,
      ...(run && { run: { pieces: run, show: 'toGrade' } }),
      row: Math.max(
        0,
        students.findIndex(({ id }) => id === studentId),
      ),
      from: from.getBoundingClientRect(),
      onClosed: () => from.isConnected && from.focus({ preventScroll: true }),
    });
  };
  const answer = ({ assessmentId, studentId }: StudentQuestion, from: HTMLElement) =>
    onGrade({ assessmentId, studentId, studentIds: [studentId] }, from);
  const openAsked = useEffectEvent((question: StudentQuestion) => answer(question, document.body));
  useEffect(() => {
    const question = toAnswer;
    toAnswer = null;
    if (question?.classId === classId) openAsked(question);
  }, [classId]);
  const opens: RowActs = {
    onGrade,
    onQuiz: id => go(waysFrom(classId).quiz(id)),
    onAddWork: (assessment, files) => {
      if (files) handedFiles.hold(files);
      go(`${ADD_WORK_PAGE}?${new URLSearchParams({ class: classId, assessment }).toString()}`);
    },
    onAnswer: (question, from) => {
      if (question.classId === classId) return answer(question, from);
      toAnswer = question;
      openClass(question.classId).catch(reportError);
    },
  };
  return { box, opens };
}

/** The Dashboard, with the Grader over it. */
function ClassDashboard({ classId, picks, pick }: PicksKept & { readonly classId: ClassId }) {
  const { box, opens } = useOpens(classId);
  return (
    <>
      <Dashboard
        classId={classId}
        picks={picks}
        pick={pick}
        hasPicker={!use(ListOpen)}
        ways={waysFrom(classId)}
        {...opens}
      />
      {box}
    </>
  );
}
