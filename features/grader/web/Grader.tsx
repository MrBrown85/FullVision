import type { RefObject } from 'react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { GraderShown } from '../model/grader.ts';
import { Bar } from './Bar.tsx';
import { Cards } from './Cards.tsx';
import { Foot } from './Foot.tsx';
import css from './Grader.module.css';
import { fadeIn, growFrom } from './motion.ts';
import type { GraderProps, Grading } from './useGrader.ts';
import { useGrader } from './useGrader.ts';
import { useKeys } from './useKeys.ts';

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
  const { told, tell, undo } = grading;
  useKeys(page, grading);
  useLayoutEffect(() => {
    if (card.current && from) growFrom(card.current, from);
  }, [from]);
  return (
    <Modal ref={card} className={css['card'] ?? ''}>
      <Dialog ref={page} className={css['page'] ?? ''}>
        <Bar grading={grading} bar={shown.bar} />
        <Work grading={grading} shown={shown} page={page} />
        <Foot shown={shown} />
        {told && (
          <UndoMessage
            key={told.at}
            words={told.words}
            lasts={told.lasts}
            onUndo={told.change ? () => told.change && undo(told.change) : undefined}
            onGone={() => tell(null)}
          />
        )}
      </Dialog>
    </Modal>
  );
}

/** What the work is graded on, under its name. The next student's starts at the top. */
function Work(props: { grading: Grading; shown: GraderShown; page: RefObject<HTMLElement | null> }) {
  const { shown, page } = props;
  const { studentId } = shown.cell;
  const work = useRef<HTMLDivElement>(null);
  const first = useRef(studentId);
  useEffect(() => {
    if (first.current === studentId || !work.current) return;
    first.current = studentId;
    work.current.scrollTop = 0;
    fadeIn(work.current);
  }, [studentId]);
  // The keyboard starts on the first criterion, so 1 to 4 grade it at once.
  useEffect(() => page.current?.querySelector<HTMLElement>('[data-keys="card"]')?.focus(), [page]);
  return (
    <div ref={work} className={css['work']}>
      <div className={css['head']}>
        <h2 className={css['heading']}>{shown.heading}</h2>
      </div>
      {shown.notHere ? <p className={css['notHere']}>{shown.notHere}</p> : <Cards {...props} />}
    </div>
  );
}
