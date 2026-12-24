import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { readAssignView, setAssignView } from '../../../data-api/assignView.ts';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { WorkShow } from '../model/asked.ts';
import type { QuizCopied } from '../../../data-api/classCopies.ts';
import type { BringAsked, CheckPlans } from '../model/bringIn.ts';
import { bringIn } from '../model/bringIn.ts';
import { LABELS } from '../model/labels.ts';
import type { Told } from '../model/told.ts';
import { done, refused } from '../model/told.ts';
import css from './Assignments.module.css';
import { BringIn } from './BringIn.tsx';
import { BulkEdit } from './bulk/BulkEdit.tsx';
import { Calendar } from './calendar/Calendar.tsx';
import { Cards } from './Cards.tsx';
import { ClassSheet } from './ClassSheet.tsx';
import { DeletedBox } from './DeletedBox.tsx';
import type { PageShared } from './pageContext.ts';
import { PageContext } from './pageContext.ts';
import { Toolbar } from './Toolbar.tsx';
import type { Asks } from './useAssignments.ts';
import { useAssignments } from './useAssignments.ts';
import { useDeleting } from './useDeleting.ts';
import { useSteps } from './useSteps.ts';
import { useTold } from './useTold.ts';

/** What stands over the page. */
type Over = { readonly what: 'deleted' | 'bringIn' } | { readonly what: 'sheet'; readonly id: AssessmentId };

/** Where the page leads, and what opens over it. The app says. */
export type Leads = Pick<
  PageShared,
  'ways' | 'openGrader' | 'openResults' | 'openClass' | 'quizLine' | 'showAsking' | 'changeGroups' | 'openWall'
> & {
  /** Opens the print box. The page says what it did. */
  readonly print: (id: AssessmentId, onPrinted: (words: string, change: ChangeId) => void) => void;
  readonly openRubrics: (tell: (said: Pick<Told, 'words' | 'change'>) => void) => void;
  /** Check Before Adding. */
  readonly check: CheckPlans;
  /** What did not come across with copied quizzes. '' for nothing. */
  readonly quizWords: (quizzes: readonly QuizCopied[]) => string;
};

/** The class's assessments: the cards to grade in, the calendar, and Bulk Edit. */
export function Assignments(props: Props) {
  const { classId, asks, student, onStudent, leads } = props;
  const page = useAssignments(classId, asks, student);
  const told = useTold();
  const { box, ask } = useQuestion();
  const [over, setOver] = useState<Over | null>(null);
  const deleteWork = useDeleting(classId, ask, told.tell);
  useSteps(classId, student, onStudent);
  const { asked, change, list } = page;
  const shared: PageShared = {
    ...leads,
    classId,
    asked,
    change,
    ask,
    isNarrowed: list.isNarrowed,
    tell: told.tell,
    deleteWork,
    openPrint: id => {
      const isBenchmark = readAssignments(classId).some(work => work.id === id && work.scoring === 'dibels');
      if (isBenchmark) setOver({ what: 'sheet', id });
      else leads.print(id, (words, change) => told.tell(done(words, change)));
    },
  };
  const rubrics = () =>
    leads.openRubrics(({ words, change }) => told.tell(change ? done(words, change) : refused(words)));
  return (
    <PageContext value={shared}>
      <Views {...props} page={page} onOver={setOver} onRubrics={rubrics} />
      {over?.what === 'deleted' && <DeletedBox onClose={() => setOver(null)} />}
      {over?.what === 'bringIn' && (
        <BringIn
          classId={classId}
          onAdd={picked => {
            setOver(null);
            addBrought(classId, picked, leads, words => told.tell(refused(words)));
          }}
          onClose={() => setOver(null)}
        />
      )}
      {over?.what === 'sheet' && <ClassSheet classId={classId} assessmentId={over.id} onClose={() => setOver(null)} />}
      {box}
      <Message told={told} />
    </PageContext>
  );
}

/** Says what was added, then what of their quizzes did not come across. */
function addBrought(classId: ClassId, picked: BringAsked, leads: Leads, tell: (words: string) => void): void {
  const hear = (quizzes: readonly QuizCopied[]) => {
    const lost = leads.quizWords(quizzes);
    if (lost) tell(lost);
  };
  bringIn(classId, picked, leads.check, hear).then(tell).catch(reportError);
}

interface Props {
  readonly classId: ClassId;
  readonly asks: Asks;
  /** The student picked in the class list, and the way to pick another. */
  readonly student: StudentId | null;
  readonly onStudent: (student: StudentId | null) => void;
  /** The student list is beside the page. */
  readonly hasList: boolean;
  readonly leads: Leads;
}

/** The toolbar over the view it chooses. */
function Views(
  props: Props & {
    readonly page: ReturnType<typeof useAssignments>;
    readonly onOver: (over: Over) => void;
    readonly onRubrics: () => void;
  },
) {
  const { classId, asks, student, onOver, page } = props;
  const { list } = page;
  const view = useView(asks);
  const scroller = useShowScroll(page.asked.show, view);
  const [preview, setPreview] = useState<WorkShow | null>(null);
  return (
    <div className={css['page']}>
      <h1 className={css['heard']}>{LABELS.assignments}</h1>
      <Toolbar
        list={list}
        view={view}
        onView={setAssignView}
        hasPicker={!props.hasList || view !== 'assess'}
        onPreview={setPreview}
        onStudent={props.onStudent}
        onRubrics={props.onRubrics}
        onDeleted={() => onOver({ what: 'deleted' })}
        onAddFrom={() => onOver({ what: 'bringIn' })}
      />
      {student && <Grading classId={classId} student={student} />}
      <div ref={scroller} className={css['scroll']} data-scrolls>
        {view === 'bulk' && <BulkEdit />}
        {view === 'calendar' && <Calendar />}
        {view === 'assess' && <Cards list={list} preview={preview} linked={asks.open} onFolder={page.onFolder} />}
      </div>
    </div>
  );
}

/** A choice of Show's starts at the top of the list. All puts back the place it was left at. */
function useShowScroll(show: WorkShow, view: string) {
  const scroller = useRef<HTMLDivElement>(null);
  const last = useRef<WorkShow>(show);
  const place = useRef(0);
  useLayoutEffect(() => {
    const [box, was] = [scroller.current, last.current];
    if (!box || was === show || view !== 'assess') return;
    last.current = show;
    if (was === 'all') place.current = box.scrollTop;
    box.scrollTop = show === 'all' ? place.current : 0;
  }, [show, view]);
  return scroller;
}

/** The view this device was left on. A link to a card, or to one of Show's choices, opens the cards, whichever that was. */
function useView({ open, show }: Asks) {
  const kept = useDoor(readAssignView);
  useEffect(() => {
    if (open || show) setAssignView('assess');
  }, [open, show]);
  return kept;
}

const Message = ({ told: { last, undo, drop } }: { readonly told: ReturnType<typeof useTold> }) =>
  last && (
    <UndoMessage
      key={last.key}
      words={last.told.words}
      lasts={last.told.lasts}
      onUndo={last.told.change ? undo : undefined}
      onGone={drop}
    />
  );

/** "Grading: Hannah Lee", while every card is for one student. */
function Grading({ classId, student }: { readonly classId: ClassId; readonly student: StudentId }) {
  const name = useDoor(() => readStudents(classId, 'lastName').find(({ id }) => id === student)?.name ?? '');
  return (
    <p className={css['grading']}>
      {LABELS.grading} <b>{name}</b>
    </p>
  );
}
