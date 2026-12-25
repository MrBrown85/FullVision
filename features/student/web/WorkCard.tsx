import { useRef } from 'react';
import { besideCard } from '../../../ui/besideCard.ts';
import { HoverCard } from '../../../ui/HoverCard.tsx';
import { useResting } from '../../../ui/useResting.ts';
import { LABELS } from '../model/labels.ts';
import type { HandInCard as Card } from '../model/work.ts';
import { RubricCard } from './RubricCard.tsx';
import { Thumb, WritingThumb } from './Thumb.tsx';
import { useWays } from './ways.ts';
import css from './WorkCard.module.css';

/** A piece of work that is in. A press opens the Grader on it, and pointing at it shows how it was scored. */
export function WorkCard({ card }: { readonly card: Card }) {
  const { classId, studentId, grade } = useWays();
  const button = useRef<HTMLButtonElement>(null);
  const { isResting, leave, restsOn } = useResting();
  return (
    <div className={css['place']}>
      <button
        ref={button}
        type="button"
        className={css['card']}
        {...restsOn}
        onClick={event => {
          leave();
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
          onGone={leave}
        >
          <RubricCard classId={classId} studentId={studentId} assessmentId={card.id} />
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
const Mark = ({ card }: { readonly card: Pick<Card, 'mark' | 'level' | 'isToGrade' | 'isDraft'> }) =>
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
