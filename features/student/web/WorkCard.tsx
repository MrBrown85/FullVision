import { useEffect, useRef, useState } from 'react';
import { HoverCard } from '../../../ui/HoverCard.tsx';
import { LABELS } from '../model/labels.ts';
import type { WorkCard as Card } from '../model/work.ts';
import { RubricCard } from './RubricCard.tsx';
import { besideCard } from './besideCard.ts';
import { Thumb, WritingThumb } from './Thumb.tsx';
import { useWays } from './ways.ts';
import css from './WorkCard.module.css';

/** How long the pointer rests on a card before its rubric shows. */
const REST = 250;

/** A piece of work that is in. A press opens the Grader on it, and pointing at it shows how it was scored. */
export function WorkCard({ card }: { readonly card: Card }) {
  const { grade } = useWays();
  const button = useRef<HTMLButtonElement>(null);
  const { isResting, rest } = useRest();
  return (
    <div className={css['place']}>
      <button
        ref={button}
        type="button"
        className={css['card']}
        onPointerEnter={({ pointerType }) => pointerType === 'mouse' && rest(REST)}
        onPointerLeave={() => rest(null)}
        onFocus={event => event.currentTarget.matches(':focus-visible') && rest(0)}
        onBlur={() => rest(null)}
        onClick={event => {
          rest(null);
          grade(card.id, event.currentTarget);
        }}
      >
        <span className={css['picture']}>
          <First card={card} />
        </span>
        <span className={css['title']}>{card.title}</span>
        <span className={css['foot']}>
          {card.day}
          <Mark card={card} />
        </span>
      </button>
      {isResting && (
        <HoverCard
          look="card"
          className={css['rubric']}
          on={() => button.current}
          place={besideCard}
          isGoneOnScroll
          onGone={() => rest(null)}
        >
          <RubricCard id={card.id} />
        </HoverCard>
      )}
    </div>
  );
}

/** Its first page, or what stands in for one. */
function First({ card }: { readonly card: Card }) {
  const { classId, studentId } = useWays();
  const { pages, writing } = card.handIn;
  const first = pages[0];
  if (writing.length) return <WritingThumb lines={writing} label={`${card.title}, writing`} />;
  if (!first) return <span className={css['noPage']}>{card.noPage}</span>;
  return <Thumb cell={{ classId, studentId, assessmentId: card.id }} page={first} alt={card.title} />;
}

/** What was given. A grade kept back has a dashed edge, and says so. */
export const Mark = ({ card }: { readonly card: Pick<Card, 'mark' | 'level' | 'isToGrade' | 'isDraft'> }) =>
  card.mark && (
    <span
      className={css['mark']}
      data-level={card.level}
      data-to-grade={card.isToGrade || undefined}
      data-draft={card.isDraft || undefined}
      title={card.isDraft ? LABELS.draftTip : undefined}
    >
      {card.mark}
    </span>
  );

/** Whether the pointer has rested, or the keyboard is, on it. `rest(ms)` begins the wait; `rest(null)` ends it. */
function useRest() {
  const [isResting, setIsResting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const rest = (wait: number | null) => {
    clearTimeout(timer.current);
    if (wait === null) setIsResting(false);
    else timer.current = setTimeout(() => setIsResting(true), wait);
  };
  return { isResting, rest };
}
