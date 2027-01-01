import { Navigate, useNavigate, useSearch } from '@tanstack/react-router';
import { use, useEffect, useRef } from 'react';
import type { AssessmentId, ClassId, QuestionId, StudentId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { WorkShow } from '../features/assignments/model/asked.ts';
import type { Leads } from '../features/assignments/web/Assignments.tsx';
import { Assignments } from '../features/assignments/web/Assignments.tsx';
import { forgetMonth } from '../features/assignments/web/calendar/useCalendar.ts';
import type { OpenGrader, Ways } from '../features/assignments/web/pageContext.ts';
import { backToOpener, isLeavingForForm, keepPlace, openedFromMenu, placeKept, useFormLinks } from './formPlace.ts';
import { useClassResults } from '../features/class-results/web/useClassResults.tsx';
import { blanksWords } from '../features/gradebook/model/titleMenu.ts';
import { checkCopies } from '../features/new-assessment/web/AfterSave.tsx';
import { QuizLine } from '../features/quizzes/web/QuizLine.tsx';
import { useAddObservation } from '../features/observations/web/useAddObservation.tsx';
import { OfferedComment } from './OfferedComment.tsx';
import { useEditRubric } from './useEditRubric.tsx';
import { addWorkAt, editAt, NEW_ASSESSMENT_PAGE, printAt, quizAt, STARTERS_PAGE, studentAt } from './pages.ts';
import { useBackFromQuiz } from './leftQuiz.ts';
import type { WallShow } from '../features/work-wall/model/wall.ts';
import { useWorkGroups } from '../features/work-groups/web/useWorkGroups.tsx';
import { useFound } from './printList.ts';
import { useGrading } from './useGrading.tsx';
import { useHelp } from './useHelp.tsx';
import { useLinkedClass } from './useLinkedClass.ts';
import { useMessages } from './useMessages.ts';
import { forWork, usePrintRubrics } from './usePrintRubrics.tsx';
import { usePicking } from './usePicked.tsx';
import { ListOpen } from './useRosterPanel.ts';
import type { ShownBy } from './useQuizFirst.ts';
import { useQuizFirst } from './useQuizFirst.ts';
import { useRubricBank } from './useRubricBank.tsx';
import { useTitle } from './useTitle.ts';
import { useWorkWall } from './useWorkWall.tsx';

/** How long a changed rubric's Undo is up, in milliseconds. */
const SAVED_LASTS = 10_000;

/** Show, by the words an address has for it. */
const SHOWS = {
  tograde: 'toGrade',
  submitted: 'submitted',
  notin: 'notIn',
  toreturn: 'toReturn',
} as const satisfies Readonly<Record<string, WorkShow>>;

/** The Assignments of the open class. Another class, or another link, starts it afresh. */
export function AssignmentsPage() {
  const { course, open, show, student, print, edit, wall, groups } = useSearch({ from: '/frame/assignments' });
  const classId = useDoor(openClassId);
  useTitle('FullVision — Assignments');
  // The calendar keeps its month from class to class, until the page is left.
  useEffect(
    () => () => {
      if (!isLeavingForForm()) forgetMonth();
    },
    [],
  );
  useFormLinks();
  useLinkedClass(course);
  // A link to the work's form, as today's pages write it.
  if (edit) return <Navigate to={NEW_ASSESSMENT_PAGE} search={{ edit, course }} replace />;
  return (
    classId && (
      <ClassAssignments
        key={[classId, open, show, student, print, wall, groups].join('|')}
        classId={classId}
        open={open ?? null}
        show={show ? SHOWS[show] : null}
        student={student ?? null}
        over={wall ? 'wall' : groups ? 'groups' : null}
        wallShow={wall === 'toreturn' ? 'toReturn' : 'all'}
        print={print ?? null}
      />
    )
  );
}

function ClassAssignments(props: {
  readonly classId: ClassId;
  readonly open: AssessmentId | null;
  readonly show: WorkShow | null;
  readonly student: StudentId | null;
  /** What the link has open on the work, over the page. */
  readonly over: 'wall' | 'groups' | null;
  readonly wallShow: WallShow;
  /** The work whose print box the link opens. */
  readonly print: AssessmentId | null;
}) {
  const { classId, over } = props;
  const back = useBackFromQuiz(classId);
  const open = props.open ?? back?.assessmentId ?? null;
  const show = props.show ?? Object.values(SHOWS).find(each => each === back?.show) ?? null;
  const { student, setStudent } = useOneStudent(classId, props.student);
  const { leads, beside } = useLeads(classId, {
    print: props.print,
    wall: over === 'wall' ? open : null,
    wallShow: props.wallShow,
    groups: over === 'groups' ? open : null,
  });
  return (
    <>
      <Assignments
        classId={classId}
        asks={{ open, show }}
        student={student}
        onStudent={setStudent}
        found={useFound()}
        hasList={use(ListOpen)}
        leads={leads}
        kept={placeKept(classId)}
        onLeave={kept => keepPlace(classId, kept)}
        onBack={backToOpener}
      />
      {beside}
    </>
  );
}

/** Whose rows the Grader steps through, in the order they are named. */
const rowsOf = (classId: ClassId, ids: readonly StudentId[]) =>
  ids.flatMap(id => readStudents(classId, 'lastName').filter(student => student.id === id));

type Asked = Parameters<ReturnType<typeof useGrading>['grade']>[0];
type QuizFirst = { readonly grade: (asked: Asked & ShownBy) => void };

const graderFor =
  (classId: ClassId, grading: QuizFirst, byGroup: boolean): OpenGrader =>
  (assessmentId, students, first, opener, show, isWaiting = false) =>
    grading.grade({
      assessmentId,
      students: rowsOf(classId, students),
      row: students.indexOf(first),
      byGroup,
      show: isWaiting ? 'toGrade' : 'all',
      listed: quizShow(show),
      from: opener.getBoundingClientRect(),
      onClosed: () => opener.focus({ preventScroll: true }),
    });

/** What a quiz's page can list by: To Return keeps everyone. */
const quizShow = (show: WorkShow | undefined): string | undefined =>
  show === 'all' || show === 'toReturn' ? undefined : show;

const check: Leads['check'] = plans => checkCopies(plans, 'Add');

/** What a link has open on a piece of work. */
type Linked = Readonly<Record<'print' | 'wall' | 'groups', AssessmentId | null>> & { readonly wallShow: WallShow };

/** The groups on a piece of work, and its Work Wall. The Grader opens over the wall. */
function useWholeWork(classId: ClassId, linked: Linked, openGrader: OpenGrader, { addWorkPage }: Ways) {
  const groups = useWorkGroups(classId, linked.groups);
  const wall = useWorkWall(classId, linked.wall, linked.wallShow, { openGrader, addWorkPage });
  const boxes = (
    <>
      {groups.box}
      {wall.box}
    </>
  );
  return { boxes, showAsking: groups.showAsking, changeGroups: groups.change, openWall: wall.openWall };
}

/** Class Results, beside the page. */
function useResults(classId: ClassId, ways: Ways, openGrader: OpenGrader, tell: (words: string) => void) {
  const { box, observe } = useAddObservation(classId, STARTERS_PAGE);
  const help = useHelp();
  const { panel, open } = useClassResults({
    classId,
    ways: resultWays(classId, ways),
    observe: (students, assessment, opener) =>
      observe({ students, assessment, canChange: true }, () => opener.focus({ preventScroll: true })),
    grade: (assessmentId, opener) => {
      const everyone = readStudents(classId, 'lastName').map(({ id }) => id);
      if (everyone[0]) openGrader(assessmentId, everyone, everyone[0], opener);
    },
    onMarked: (count, status) => tell(blanksWords(count, status)),
  });
  const openResults: Leads['openResults'] = (id, opener) => {
    help.show(null); // it takes the side from Help
    open(id, opener);
  };
  const beside = (
    <>
      {help.at === null && panel}
      {box}
    </>
  );
  return { beside, openResults };
}

/** What the page opens: the Grader over it, Class Results beside it, and the other pages. */
function useLeads(classId: ClassId, linked: Linked) {
  const navigate = useNavigate();
  const { offer, telling } = useMessages(classId);
  const grading = useQuizFirst(classId, useGrading(classId, telling));
  const go = (href: string) => void navigate({ href }).catch(reportError);
  const ways = waysFrom(classId, go);
  const printing = usePrintRubrics(classId, linked.print && forWork(linked.print), words => offer.tell(words));
  // Assignments goes group by group. Class Results, beside it, keeps to the class's order.
  const openGrader = graderFor(classId, grading, true);
  const { boxes, ...whole } = useWholeWork(classId, linked, openGrader, ways);
  const results = useResults(classId, ways, graderFor(classId, grading, false), words => offer.tell(words));
  const openOther: Leads['openClass'] = (other, id) => {
    const asks = id ? `?${new URLSearchParams({ open: id }).toString()}` : '';
    openClass(other)
      .then(() => navigate({ href: `/assignments${asks}` }))
      .catch(reportError);
  };
  const bank = useRubricBank(classId, { go, openWork: id => openOther(classId, id) });
  const editing = useEditRubric(classId, ({ words, change }) => telling.tell({ words, lasts: SAVED_LASTS, change }));
  const beside = (
    <>
      {results.beside}
      {boxes}
      {grading.box}
      {printing.box}
      {bank.box}
      {editing.box}
    </>
  );
  const quizLine: Leads['quizLine'] = (id, show) => (
    <QuizLine
      classId={classId}
      assessmentId={id}
      pageOf={onlyChanged => quizAt(classId, id, { onlyChanged, show: quizShow(show) })}
    />
  );
  const commentBox: Leads['commentBox'] = asked => (
    <OfferedComment {...asked} onEditRubric={() => editing.open(asked.cell.assessmentId)} />
  );
  const print: Leads['print'] = (id, onPrinted) => printing.print(forWork(id), onPrinted);
  const { openResults } = results;
  const leads = { ways, openGrader, openResults, openClass: openOther, quizLine, commentBox, print, check, ...whole };
  return { leads: { ...leads, openRubrics: bank.open }, beside };
}

/** Where Class Results leads. */
const resultWays = (classId: ClassId, { editPage, go }: Ways) => ({
  studentPage: (id: StudentId) => studentAt(classId, id),
  editPage,
  printPage: (print: AssessmentId) => printAt(classId, print),
  observationsPage: '/observations',
  openGradebook: (course: ClassId) => go(`/gradebook?${new URLSearchParams({ course }).toString()}`),
  questionPage: (quiz: AssessmentId, question: QuestionId) => quizAt(classId, quiz, { question }),
});

function waysFrom(classId: ClassId, go: (href: string) => void): Ways {
  return {
    newPage: `${NEW_ASSESSMENT_PAGE}?${new URLSearchParams({ course: classId }).toString()}`,
    quizPage: `${NEW_ASSESSMENT_PAGE}?${new URLSearchParams({ course: classId, quiz: '1' }).toString()}`,
    editPage: edit => editAt(classId, edit),
    // Its form, at the classes to copy it to.
    copyPage: edit => `${editAt(classId, edit)}&copy=1`,
    addWorkPage: assessment => addWorkAt(classId, assessment),
    go: href => {
      openedFromMenu(href);
      if (href.startsWith('/')) go(href);
      else location.assign(href);
    },
  };
}

/** The one student picked in the class list. A press on the same name again, or a link, says who too. */
function useOneStudent(classId: ClassId, linked: StudentId | null) {
  const { picked, setPicked } = usePicking(classId);
  const last = useRef(picked);
  useEffect(() => {
    if (linked) setPicked([linked]);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, as the link opens the page
  }, []);
  useEffect(() => {
    const was = last.current;
    last.current = picked;
    // A press gives a list of its own even when it names the same student.
    if (was !== picked && was.length === 1 && picked.length === 1 && was[0] === picked[0]) setPicked([]);
  }, [picked, setPicked]);
  return {
    student: picked.at(-1) ?? null,
    setStudent: (student: StudentId | null) => setPicked(student ? [student] : []),
  };
}
