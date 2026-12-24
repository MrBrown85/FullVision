import type { ReactNode } from 'react';
import { useRef } from 'react';
import type { PageId, StudentId } from '../../../data-api/ids.ts';
import { besideCard } from '../../../ui/besideCard.ts';
import { HoverCard } from '../../../ui/HoverCard.tsx';
import { useResting } from '../../../ui/useResting.ts';
import { LABELS } from '../model/labels.ts';
import type { WallCard as Card } from '../model/wall.ts';
import css from './WallCard.module.css';

/** How a page, some writing and a score are drawn: as on a student's own page. The app says. */
export interface WallShows {
  readonly picture: (
    studentId: StudentId,
    page: { readonly id: PageId; readonly hasThumb: boolean },
    alt: string,
  ) => ReactNode;
  readonly writing: (lines: readonly string[], label: string) => ReactNode;
  readonly rubric: (studentId: StudentId) => ReactNode;
}

/** One student's work. A press opens the Grader on it, and pointing at it shows how it was scored. */
export function WallCard(
  props: WallShows & {
    readonly card: Card;
    readonly onOpen: (opener: HTMLElement) => void;
  },
) {
  const { card, onOpen } = props;
  const whole = useRef<HTMLButtonElement>(null);
  const { isResting, leave, restsOn } = useResting();
  return (
    <>
      <button
        ref={whole}
        type="button"
        className={css['card']}
        {...restsOn}
        onClick={event => {
          leave();
          onOpen(event.currentTarget);
        }}
      >
        <span className={css['picture']}>
          <First {...props} />
          {card.pages && <span className={css['pages']}>{card.pages}</span>}
        </span>
        <span className={css['foot']}>
          <span className={css['name']} title={card.name}>
            {card.name}
          </span>
          <Mark card={card} />
        </span>
      </button>
      {isResting && (
        <HoverCard
          look="card"
          className={css['rubric']}
          on={() => whole.current}
          place={besideCard}
          isGoneOnScroll
          onGone={leave}
        >
          {props.rubric(card.studentId)}
        </HoverCard>
      )}
    </>
  );
}

/** Its first page, or what stands in for one. */
function First({ card, picture, writing }: Pick<Parameters<typeof WallCard>[0], 'card' | 'picture' | 'writing'>) {
  const [page] = card.handedIn?.pages ?? [];
  const lines = card.handedIn?.writing ?? [];
  if (lines.length) return writing(lines, `${card.name}’s writing`);
  if (!page) return <span className={css['noPage']}>{card.noPage}</span>;
  return picture(card.studentId, page, `${card.name}’s first page`);
}

/** What was given. A grade kept back has a dashed edge, and says so. */
const Mark = ({ card }: { readonly card: Card }) =>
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
