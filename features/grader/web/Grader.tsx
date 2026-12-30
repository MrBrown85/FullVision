import type { RefObject } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import type { StudentId } from '../../../data-api/ids.ts';
import type { GraderShown } from '../model/grader.ts';
import { isWithWork } from '../model/studentWork.ts';
import { Bar } from './Bar.tsx';
import { Foot } from './Foot.tsx';
import css from './Grader.module.css';
import { fadeIn, growFrom } from './motion.ts';
import type { GraderProps, Grading } from './useGrader.ts';
import { ReviseBox } from './ReviseBox.tsx';
import { Said } from './Said.tsx';
import { RecordingBeside, RecordingPane } from './audio/RecordingPane.tsx';
import { CaughtUpBox } from './CaughtUpBox.tsx';
import { EdgeHandle } from './pane/EdgeHandle.tsx';
import { NoWork, StudentWork } from './pane/StudentWork.tsx';
import { useEdge } from './pane/useEdge.ts';
import type { Look } from './pane/useLook.ts';
import { useLook } from './pane/useLook.ts';
import type { Tools } from './pane/useTools.ts';
import { useTools } from './pane/useTools.ts';
import { useGrader } from './useGrader.ts';
import { useToldHere } from './ToldMessage.tsx';
import { useKeys } from './useKeys.ts';
import { usePictures } from './usePictures.ts';
import { useSecondPress } from './useSecondPress.ts';
import { useSide } from './useSide.ts';
import { useWidth } from './useSize.ts';
import { Work } from './Work.tsx';

/** Graded in a box or two. With no work beside them the page is only as tall as they are, which is the same for everyone
    until some are in groups. */
const SHORT: readonly GraderShown['kind'][] = ['points', 'complete', 'dibels'];

/** The Grader, over the page: one student's grade on one piece of work, then the next student's. */
export function Grader(props: GraderProps) {
  const grading = useGrader(props);
  const { shown, close } = grading;
  if (!shown) return null;
  return (
    <ModalOverlay
      className={css['behind'] ?? ''}
      isOpen
      isDismissable
      // Escape leaves a box first (model/keys.ts).
      isKeyboardDismissDisabled
      onOpenChange={close}
    >
      <Page grading={grading} shown={shown} from={props.from} />
    </ModalOverlay>
  );
}

/** Narrower than this, the work is over the rubric and there is no edge between them. */
const STACKED = 900;
/** The rubric over the work stands off the page's edge. */
const OFF_EDGE = 8;
const MARGIN = 24;

/** The two halves of the page: whether the work has its own, and where the edge between them is. */
function useHalves(shown: GraderShown, total: number) {
  const { studentId, assessmentId, classId } = shown.cell;
  const side = useSide(classId, `${studentId} ${assessmentId}`, shown.work);
  const look = useLook();
  const tools = useTools();
  const hasPages = Boolean(shown.work?.markUp);
  const [piece, setPiece] = useState(assessmentId);
  // Another piece of a run opens with Mark Up away, and its work as it first shows.
  if (piece !== assessmentId) {
    setPiece(assessmentId);
    tools.close();
    look.startOver();
  }
  const { isDown, close } = tools;
  // With no pages to mark they go away, and the next student with some opens without them.
  useEffect(() => {
    if (isDown && !hasPages) close();
  }, [isDown, hasPages, close]);
  const edge = useEdge(look, total);
  const hasEdge = side.isBeside && total + MARGIN > STACKED;
  const isOver = hasEdge && edge.at.place === 'over';
  return {
    ...side,
    look,
    tools,
    edge: hasEdge ? edge : null,
    over: hasEdge ? { isOn: isOver, onToggle: edge.toggleOver } : null,
    room: { width: hasEdge && !isOver ? total - edge.width : total, covered: isOver ? edge.width + OFF_EDGE : 0 },
  };
}

function Page({ grading, shown, from }: Pick<GraderProps, 'from'> & { grading: Grading; shown: GraderShown }) {
  const card = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLElement>(null);
  const work = useRef<HTMLDivElement>(null);
  const width = useWidth(work);
  const { isBeside, wasBeside, tryAgain, openWork, look, tools, edge, over, room } = useHalves(shown, useWidth(card));
  const hasWords = shown.levelWords === 'always' || (shown.levelWords === 'whenWide' && width >= shown.levelWordsWidth);
  // Whoever is open: a piece shows work for all of the class or for nobody.
  const isShort = !wasBeside && !shown.hasGroups && SHORT.includes(shown.kind);
  useKeys(page, grading);
  useSecondPress();
  useLayoutEffect(() => {
    if (card.current && from) growFrom(card.current, from);
  }, [from]);
  useStep(shown.cell.studentId, page, work);
  return (
    <Modal
      ref={card}
      className={css['card'] ?? ''}
      data-with-work={isBeside ? '' : undefined}
      data-short={isShort || undefined}
      data-over={over?.isOn || undefined}
      data-dragging={edge?.isDragging || undefined}
      data-glides={edge?.glides || undefined}
      style={edge && !edge.isLarge ? { '--rubric': `${edge.width}px` } : {}}
    >
      <Dialog ref={page} className={css['page'] ?? ''}>
        <Bar grading={grading} shown={shown} hasWords={hasWords} onOpenWork={openWork} over={over} />
        <div className={css['sides']}>
          {isBeside && <WorkSide grading={grading} shown={shown} look={look} tools={tools} {...room} />}
          <div className={css['grading']}>
            {edge && <EdgeHandle edge={edge} view={look.view} />}
            <GradingSide {...{ grading, shown, work, width, hasWords, isShort, tryAgain }} />
          </div>
        </div>
        {grading.question}
        {grading.isFinished && <CaughtUpBox grading={grading} />}
        {grading.revising && <ReviseBox {...grading.revising} onClose={grading.stopRevising} />}
      </Dialog>
    </Modal>
  );
}

function GradingSide(props: {
  readonly grading: Grading;
  readonly shown: GraderShown;
  readonly work: RefObject<HTMLDivElement | null>;
  readonly width: number;
  readonly hasWords: boolean;
  readonly isShort: boolean;
  readonly tryAgain: () => void;
}) {
  const { grading, shown, work, width, hasWords } = props;
  const told = useToldHere();
  return (
    <>
      <div ref={work} className={css['work']}>
        <Work grading={grading} shown={shown} width={width} hasWords={hasWords} />
      </div>
      {/* Under the cards, so it moves none of them as it comes and goes. */}
      {shown.workFailed && (
        <div className={css['failed']}>
          <Said words={shown.workFailed} onAgain={props.tryAgain} />
        </div>
      )}
      <div ref={told} className={css['told']} />
      <Foot grading={grading} shown={shown} isShort={props.isShort} />
    </>
  );
}

function WorkSide(props: {
  readonly grading: Grading;
  readonly shown: GraderShown;
  readonly look: Look;
  readonly tools: Tools;
  readonly width: number;
  readonly covered: number;
}) {
  const { grading, shown, ...room } = props;
  const pictures = usePictures(grading.place, shown);
  if (!shown.work) return <NoWork words={shown.noWork} />;
  const { workCell, work } = shown;
  const { listening } = grading;
  const heard = work.recording && listening ? { session: listening, work } : null;
  const listens = {
    rows: shown.kind === 'competencies' ? [] : shown.cards,
    showFirst: grading.showFirst,
    onRevise: shown.mayRevise ? grading.revise : null,
  };
  if (work.recording && !isWithWork(work))
    return heard ? (
      <RecordingPane key={workCell.studentId} {...heard} {...listens} width={room.width} covered={room.covered} />
    ) : null;
  return (
    <StudentWork
      key={workCell.studentId}
      cell={workCell}
      work={work}
      pictures={pictures}
      sound={heard && <RecordingBeside {...heard} {...listens} />}
      tell={grading.tell}
      alsoLeave={grading.typed.alsoLeave}
      pickWhose={grading.showWork}
      showFirst={grading.showFirst}
      {...room}
    />
  );
}

/** The next student opens at the top of the page. A criterion keeps the keyboard, and a Score box takes it (Score.tsx). */
function useStep(studentId: StudentId, page: RefObject<HTMLElement | null>, work: RefObject<HTMLElement | null>): void {
  const last = useRef(studentId);
  // The keyboard starts on the first criterion, so 1 to 4 grade it at once, or in the first box.
  useEffect(() => {
    const first = work.current?.querySelector<HTMLElement>('[data-keys]:not(:disabled)');
    (first ?? page.current)?.focus();
  }, [page, work]);
  useEffect(() => {
    if (last.current === studentId || !work.current) return;
    last.current = studentId;
    work.current.scrollTo(0, 0);
    fadeIn(work.current);
    // What had it is gone, as a box is.
    if (!page.current?.contains(document.activeElement)) page.current?.focus();
  }, [studentId, page, work]);
}
