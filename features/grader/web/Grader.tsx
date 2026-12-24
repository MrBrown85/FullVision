import type { RefObject } from 'react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import type { StudentId } from '../../../data-api/ids.ts';
import type { GraderShown } from '../model/grader.ts';
import { Bar } from './Bar.tsx';
import { Foot } from './Foot.tsx';
import css from './Grader.module.css';
import { fadeIn, growFrom } from './motion.ts';
import type { GraderProps, Grading } from './useGrader.ts';
import { Said } from './Said.tsx';
import { NoWork, StudentWork } from './StudentWork.tsx';
import { useGrader } from './useGrader.ts';
import { useToldHere } from './ToldMessage.tsx';
import { useKeys } from './useKeys.ts';
import { usePictures } from './usePictures.ts';
import { useSecondPress } from './useSecondPress.ts';
import { useSide } from './useSide.ts';
import { useWidth } from './useSize.ts';
import { Work } from './Work.tsx';

/** Graded in a box or two. With no work beside them the page is only as tall as they are. */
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

function Page({ grading, shown, from }: Pick<GraderProps, 'from'> & { grading: Grading; shown: GraderShown }) {
  const card = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLElement>(null);
  const work = useRef<HTMLDivElement>(null);
  const told = useToldHere();
  const pictures = usePictures(grading.place, shown);
  const width = useWidth(work);
  const { studentId, assessmentId, classId } = shown.cell;
  const { isBeside, wasBeside, tryAgain, openWork } = useSide(classId, `${studentId} ${assessmentId}`, shown.work);
  const hasWords = shown.levelWords === 'always' || (shown.levelWords === 'whenWide' && width >= shown.levelWordsWidth);
  // Whoever is open: a piece shows work for all of the class or for nobody.
  const isShort = !wasBeside && SHORT.includes(shown.kind);
  useKeys(page, grading);
  useSecondPress();
  useLayoutEffect(() => {
    if (card.current && from) growFrom(card.current, from);
  }, [from]);
  useStep(studentId, page, work);
  return (
    <Modal
      ref={card}
      className={css['card'] ?? ''}
      data-with-work={isBeside ? '' : undefined}
      data-short={isShort || undefined}
    >
      <Dialog ref={page} className={css['page'] ?? ''}>
        <Bar grading={grading} shown={shown} hasWords={hasWords} onOpenWork={openWork} />
        <div className={css['sides']}>
          {isBeside && <WorkSide shown={shown} pictures={pictures} />}
          <div className={css['grading']}>
            <div ref={work} className={css['work']}>
              <Work grading={grading} shown={shown} width={width} hasWords={hasWords} />
            </div>
            {/* Under the cards, so it moves none of them as it comes and goes. */}
            {shown.workFailed && (
              <div className={css['failed']}>
                <Said words={shown.workFailed} onAgain={tryAgain} />
              </div>
            )}
            <div ref={told} className={css['told']} />
            <Foot grading={grading} shown={shown} isShort={isShort} />
          </div>
        </div>
        {grading.question}
      </Dialog>
    </Modal>
  );
}

const WorkSide = ({ shown, pictures }: { shown: GraderShown; pictures: ReturnType<typeof usePictures> }) =>
  shown.work ? (
    <StudentWork key={shown.workCell.studentId} cell={shown.workCell} work={shown.work} pictures={pictures} />
  ) : (
    <NoWork words={shown.noWork} />
  );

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
