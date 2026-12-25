import { useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { classIdNow } from '../data-api/classes.ts';
import type { AssessmentId, ClassId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { Ways } from '../features/class-results/web/ClassResults.tsx';
import { useClassResults } from '../features/class-results/web/useClassResults.tsx';
import type { Link } from '../features/gradebook/model/link.ts';
import { blanksWords } from '../features/gradebook/model/titleMenu.ts';
import { Gradebook } from '../features/gradebook/web/Gradebook.tsx';
import { useGradebook } from '../features/gradebook/web/useGradebook.ts';
import { dropLink } from '../features/gradebook/web/useLink.ts';
import type { ShownWork } from '../features/grades-print/model/choices.ts';
import { PrintGrades } from '../features/grades-print/web/PrintGrades.tsx';
import { useAddObservation } from '../features/observations/web/useAddObservation.tsx';
import { useNewest } from './justMade.ts';
import { useBackFromQuiz } from './leftQuiz.ts';
import { NEW_ASSESSMENT_PAGE, STARTERS_PAGE, editAt, printAt, quizAt, settingsAt, studentAt } from './pages.ts';
import { useGrading } from './useGrading.tsx';
import { useHelp } from './useHelp.tsx';
import { useLinkedClass } from './useLinkedClass.ts';
import { useMessages } from './useMessages.ts';
import { useQuizFirst } from './useQuizFirst.ts';
import { useTitle } from './useTitle.ts';

/** The Gradebook of the open class. Another class starts it afresh: its own search, filters and order. */
export function GradebookPage() {
  const classId = useDoor(openClassId);
  useTitle('FullVision — Gradebook');
  const { course, students = null, assessments = null, section = null } = useSearch({ from: '/frame/gradebook' });
  useLinkedClass(course, () => outcome => outcome === 'not opened' && dropLink());
  const named = useDoor(() => (course ? classIdNow(course) : null));
  const link = { course: named, students, assessments, section };
  return classId && <ClassGradebook key={classId} classId={classId} link={link} />;
}

/** Where the Gradebook itself leads. */
const gridWays = (course: ClassId) => ({
  editPage: (id: AssessmentId) => editAt(course, id),
  printPage: (id: AssessmentId) => printAt(course, id),
  assessmentPage: (open: AssessmentId) => `/assignments?${new URLSearchParams({ course, open }).toString()}`,
  addStudents: settingsAt(course, 'students'),
});

/** Where Class Results leads. */
const waysFrom = (classId: ClassId): Ways => ({
  studentPage: id => studentAt(classId, id),
  editPage: edit => editAt(classId, edit),
  printPage: print => printAt(classId, print),
  observationsPage: '/observations',
  openGradebook: other => void openClass(other).catch(reportError),
  questionPage: (quiz, question) => quizAt(classId, quiz, { question }),
});

/** As the title's menu does: from the first row, and down them. */
const fromFirst = (opener: HTMLElement) => ({
  row: 0,
  from: opener.getBoundingClientRect(),
  onClosed: () => opener.focus({ preventScroll: true }),
});

/** The Gradebook, with Class Results beside it, and Add Observation and Print Grades over both. */
function ClassGradebook({ classId, link }: { readonly classId: ClassId; readonly link: Link }) {
  const { box, observe } = useAddObservation(classId, STARTERS_PAGE);
  const page = useGradebook(classId, link);
  const { offer, telling } = useMessages(classId);
  const grading = useQuizFirst(classId, useGrading(classId, telling));
  const [printing, setPrinting] = useState<{ readonly shown: ShownWork } | null>(null);
  const newest = useNewest();
  const back = useBackFromQuiz(classId);
  const help = useHelp();
  const hasSide = help.at === null;
  const { panel, ...results } = useClassResults({
    classId,
    ways: waysFrom(classId),
    observe: (students, assessment, opener) =>
      observe({ students, assessment, canChange: true }, () => opener.focus({ preventScroll: true })),
    grade: (assessmentId, opener) => grading.grade({ assessmentId, students: page.students, ...fromFirst(opener) }),
    onMarked: (count, status) => offer.tell(blanksWords(count, status)),
  });
  /** Class Results takes the side from Help. Help closed any other way leaves it as it was. */
  const open: typeof results.open = (work, opener) => {
    help.show(null);
    results.open(work, opener);
  };
  return (
    <>
      <Gradebook
        classId={classId}
        page={page}
        ways={gridWays(classId)}
        studentPage={id => studentAt(classId, id)}
        newAssessment={`${NEW_ASSESSMENT_PAGE}?course=${classId}`}
        newest={newest}
        backOn={back}
        onObserve={(student, assessment, onClosed) => observe({ students: [student], assessment }, onClosed)}
        onGrade={grading.grade}
        offer={offer}
        results={hasSide ? results : { openOn: null, open, toggle: open }}
        onPrint={shown => setPrinting({ shown })}
      />
      {hasSide && panel}
      {box}
      {grading.box}
      {printing && <PrintGrades classId={classId} shown={printing.shown} onClose={() => setPrinting(null)} />}
    </>
  );
}
