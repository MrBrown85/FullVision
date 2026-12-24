import { useRef, useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import type { GraderWorkSide } from '../model/studentWork.ts';
import css from './WorkChips.module.css';

const GAP = 6;
const place: Place = (chip, tip) => centredAt(chip.bottom + GAP, chip, tip);

/** What came in, and how late. The first gives its whole line to the pointer, the keyboard or a tap. With `onOpen` a press
    opens the work instead. */
export function WorkChips(props: {
  readonly work: GraderWorkSide;
  readonly onOpen: (() => void) | undefined;
  readonly goTo: (studentId: StudentId) => void;
}) {
  const { chip, late } = props.work;
  const { onOpen } = props;
  const button = useRef<HTMLButtonElement>(null);
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      {chip && (
        <button
          ref={button}
          type="button"
          className={css['chip']}
          aria-label={chip.line}
          aria-expanded={onOpen && false}
          onPointerEnter={() => setOpen(true)}
          onPointerLeave={({ pointerType }) => pointerType === 'mouse' && setOpen(false)}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onClick={() => {
            setOpen(!onOpen);
            onOpen?.();
          }}
        >
          <span className={css['words']}>{chip.words}</span>
          {onOpen && <Icon name="chevron" />}
        </button>
      )}
      {late && <span className={css['late']}>{late}</span>}
      <SamePhotos work={props.work} goTo={props.goTo} />
      {chip && isOpen && (
        <HoverCard
          look="tip"
          className={css['line']}
          on={() => button.current}
          place={place}
          onGone={() => setOpen(false)}
        >
          {chip.line}
        </HoverCard>
      )}
    </>
  );
}

const SamePhotos = ({ work, goTo }: { readonly work: GraderWorkSide; readonly goTo: (id: StudentId) => void }) =>
  work.samePhotos.map(({ studentId, words, tip }) => (
    <button key={studentId} type="button" className={css['same']} title={tip} onClick={() => goTo(studentId)}>
      {words}
    </button>
  ));
