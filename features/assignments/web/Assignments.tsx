import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { readAssignView, setAssignView } from '../../../data-api/assignView.ts';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { WorkShow } from '../model/asked.ts';
import { quizCopiedWords } from '../../../data-api/quizCopied.ts';
import type { BringAsked, CheckPlans } from '../model/bringIn.ts';
import { NOTHING_BULK } from '../model/bulk.ts';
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
import { PageContext, usePage } from './pageContext.ts';
import type { PageKept } from './pageKept.ts';
import { ListenBar } from './recording/ListenBar.tsx';
import { DeckContext, useNewDeck } from './recording/useDeck.ts';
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
  | 'ways'
  | 'openGrader'
  | 'openResults'
  | 'openClass'
  | 'quizLine'
  | 'commentBox'
  | 'showAsking'
  | 'changeGroups'
  | 'openWall'
> & {
  /** Opens the print box. The page says what it did. */
  readonly print: (id: AssessmentId, onPrinted: (words: string, change: ChangeId) => void) => void;
  readonly openRubrics: (tell: (said: Pick<Told, 'words' | 'change'>) => void) => void;
  /** Check Before Adding. */
  readonly check: CheckPlans;
  /** What did not come across with copied quizzes. '' for nothing. */
};

/** The class's assessments: the cards to grade in, the calendar, and Bulk Edit. */
export function Assignments(props: Props) {
  const { classId, asks, student, onStudent, leads } = props;
  const [kept] = useState(props.kept);
  const page = useAssignments(classId, asks, student, kept?.asked ?? null);
  const told = useTold();
  const { box, ask } = useQuestion();
  const [over, setOver] = useState<Over | null>(null);
  const deleteWork = useDeleting(classId, ask, told.tell);
  useSteps(classId, student, props.found, onStudent);
  const { asked, change, list } = page;
  const deck = useNewDeck(classId);
  const shared: PageShared = {
    ...leads,
    // The Grader plays them itself.
    openGrader: (...work) => {
      deck.close();
      leads.openGrader(...work);
    },
    classId,
    asked,
    change,
    ask,
    ...useViewsKept(kept),
    undoLast: told.undoLast,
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
      <DeckContext value={deck}>
        <Views {...props} kept={kept} page={page} onOver={setOver} onRubrics={rubrics} />
        <ListenBar />
      </DeckContext>
      <OverPage classId={classId} over={over} check={leads.check} tell={told.tell} onClose={() => setOver(null)} />
      {box}
      <Message told={told} />
    </PageContext>
  );
}

/** The box over the page, one at a time. */
function OverPage(props: Parameters<typeof Bring>[0] & { readonly over: Over | null }) {
  const { over, ...bring } = props;
  const { classId, onClose } = bring;
  if (over?.what === 'deleted') return <DeletedBox onClose={onClose} />;
  if (over?.what === 'bringIn') return <Bring {...bring} />;
  if (over?.what === 'sheet') return <ClassSheet classId={classId} assessmentId={over.id} onClose={onClose} />;
  return null;
}

/** Says what was added, then what of their quizzes did not come across too. */
async function addBrought(classId: ClassId, picked: BringAsked, check: CheckPlans, tell: (words: string) => void) {
  let [added, lost] = ['', ''];
  const say = () => added && tell([added, lost].filter(Boolean).join(' '));
  added = await bringIn(classId, picked, check, copied => {
    lost = quizCopiedWords(copied);
    if (lost) say();
  });
  say();
}

/** Add From Another Class. */
function Bring(props: {
  readonly classId: ClassId;
  readonly check: CheckPlans;
  readonly tell: PageShared['tell'];
  readonly onClose: () => void;
}) {
  const { classId, check, tell, onClose } = props;
  return (
    <BringIn
      classId={classId}
      onAdd={picked => {
        onClose();
        addBrought(classId, picked, check, words => tell(refused(words))).catch(reportError);
      }}
      onClose={onClose}
    />
  );
}

/** Let go when the class changes or the page is left, not when another view shows. */
function useViewsKept(kept: PageKept | null) {
  const [bar, selectBar] = useState(kept?.selected ?? null);
  const [bulk, setBulk] = useState(kept?.bulk ?? NOTHING_BULK);
  return { bulk, setBulk, bar, selectBar };
}

interface Props {
  readonly classId: ClassId;
  readonly asks: Asks;
  /** The student picked in the class list, and the way to pick another. */
  readonly student: StudentId | null;
  readonly onStudent: (student: StudentId | null) => void;
  /** Those the class list's search has found. Null for everyone. */
  readonly found: readonly StudentId[] | null;
  /** How the page stood when it was left for an assessment's form. Null when it was not. */
  readonly kept: PageKept | null;
  /** Heard as the page is left. */
  readonly onLeave: (kept: PageKept) => void;
  /** Heard once it is drawn again as `kept` has it. */
  readonly onBack: () => void;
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
  usePlace(props, scroller);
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
        {view === 'assess' && (
          <Cards list={list} preview={preview} linked={props.kept ? null : asks.open} onFolder={page.onFolder} />
        )}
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

/** Says how the page stood as it is left, and puts it back where it was. */
function usePlace(
  { kept, onLeave, onBack }: Pick<Props, 'kept' | 'onLeave' | 'onBack'>,
  scroller: RefObject<HTMLDivElement | null>,
): void {
  const { asked, bulk, bar } = usePage();
  const back = useEffectEvent((box: HTMLElement) => {
    if (!kept) return;
    box.scrollTop = kept.scroll;
    onBack();
  });
  const leave = useEffectEvent((box: HTMLElement) => onLeave({ asked, bulk, selected: bar, scroll: box.scrollTop }));
  // Before the page is taken away, while it still has its scroll.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return undefined;
    back(box);
    return () => leave(box);
  }, [scroller]);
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
